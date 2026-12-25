// SH 공고문(미리보기 쪽 그림)의 OCR 글자 → 전세금·보증금·월세, 단지 자치구, 소득 기준.
// OCR은 Edge Function 밖(scripts/elyes-ocr/run-sh.mjs, GitHub Actions)에서 돈다. 이 파일은 쪽별 글자만 받는 순수 함수다.
// OCR 글자는 저장하지 않는다. 숫자·자치구 이름만 저장한다.
import { SEOUL_GU } from './soco.ts';
import type { PdfAmountRow } from './pdf-amounts.ts';

/** 이름·면적을 모르는 월세 줄이 이보다 많으면 양 끝만 남긴다 */
const MAX_NAMELESS_ROWS = 4;
/** 면적을 알아도 이름이 없으면 이만큼까지만 늘어놓는다 */
const MAX_ROWS = 12;
const digits = (s: string) => Number(s.replace(/\D/g, ''));
const between = (n: number, lo: number, hi: number) => n >= lo && n <= hi;

/**
 * 장기전세 한 줄: 유형 면적 … 계(천원) 계약금(10%) 잔금(90%) 전용면적 …
 * OCR이 쉼표를 빠뜨리거나 숫자 하나를 틀리므로, 셋 중 둘 이상이 같은 전세금을 가리킬 때만 쓴다.
 */
function jeonseOf(line: string): { deposit: number; area: number | null } | null {
  const words = [...line.matchAll(/\d(?:[\d,.]*\d)?/g)].map((m) => m[0]);
  for (let i = 0; i + 2 < words.length; i += 1) {
    const [a, b, c] = [digits(words[i]!), digits(words[i + 1]!), digits(words[i + 2]!)];
    if (!between(b, 5_000, 300_000)) continue;
    const near = (x: number, y: number) => Math.abs(x - y) <= 10;
    let total: number | null = null;
    // 계와 계약금은 숫자가 같아 함께 잘못 읽힌다(458,640·45,864 → 468,640·46,864). 잔금과 100만원 넘게 어긋나면 버린다
    const clash = Math.abs(b * 9 - c) > 1_000 && between(c, b * 7, b * 11);
    if (near(b + c, a) || (near(b * 10, a) && !clash)) total = a;
    else if (near(b * 9, c)) total = b + c;
    // 계약금이 20%면 행복주택 월세표다 (계 = 계약금 + 잔금이라 위 식에도 걸린다)
    if (total === null || !between(total, 50_000, 3_000_000) || !between(b / total, 0.08, 0.12)) continue;
    const next = words[i + 3];
    const read = !next ? NaN : /^\d{2,3}[.,]\d{1,2}$/.test(next) ? Number(next.replace(",", ".")) : /^\d{4,5}$/.test(next) ? Number(next) / 100 : NaN;
    const types = words.slice(0, i).map(Number).filter((n) => Number.isInteger(n) && between(n, 14, 170));
    // 유형 면적(59)과 전용면적(59.97)이 맞을 때만 면적을 믿는다 (세대수도 정수라 하나라도 맞으면 된다)
    const area = between(read, 14, 170) && (types.length === 0 || types.some((t) => Math.abs(read - t) < 1.5)) ? read : null;
    return { deposit: total * 1_000, area };
  }
  return null;
}

/** 단지가 수십 곳이라 면적대마다 가장 낮은·높은 전세금만 남긴다 */
function summarize(found: Array<{ deposit: number; area: number }>): PdfAmountRow[] {
  const by = new Map<number, Array<{ deposit: number; area: number }>>();
  for (const f of found) by.set(Math.floor(f.area), [...(by.get(Math.floor(f.area)) ?? []), f]);
  const out: PdfAmountRow[] = [];
  for (const [, list] of [...by].sort((a, b) => a[0] - b[0])) {
    const low = list.reduce((a, b) => (b.deposit < a.deposit ? b : a));
    const high = list.reduce((a, b) => (b.deposit > a.deposit ? b : a));
    const row = (x: { deposit: number; area: number }, name: string): PdfAmountRow => ({ name, area: x.area, deposit: x.deposit, rent: null, households: null });
    if (low.deposit === high.deposit) out.push(row(low, '전세금'));
    else out.push(row(low, '가장 낮은 단지'), row(high, '가장 높은 단지'));
  }
  return out;
}

/** 월세표가 있을 만한 쪽인가 (여러 번 다시 읽을지 정할 때 쓴다) */
export function hasRentTable(page: string): boolean {
  return rentRows(page).length > 0 || thousandRentLines(page).length > 1;
}

/** 월세를 보증금으로 바꿀 때의 연 이율 (SH 행복주택 공고문) */
const SWAP_RATE = 0.06;

interface CheckedRent {
  deposit: number;
  rent: number;
  /** 전용면적. "전용 + 주거공용 + 기타공용 = 합계"가 맞을 때만 */
  area: number | null;
  /** 한 줄 안의 다른 칸과 검산이 맞았다. 아니면 여러 번 읽어 같을 때만 쓴다 */
  sure: boolean;
}

/** 보증금 : 월세가 공공임대에서 나올 만한 비율인가 */
const plausible = (deposit: number, rent: number) => between(deposit, 5_000_000, 500_000_000) && between(rent, 30_000, 3_000_000) && between(deposit / rent, 20, 400);

/**
 * 보증금은 천 원, 월세는 원으로 적은 표의 줄 (2026-12 실측 두 가지).
 * 1) 행복주택 별표: "계 계약금(20%) 잔금(80%) 월임대료 | 최대전환 보증금 월임대료 …" — 계·계약금·잔금 중 둘 이상이 같은 금액을 가리키는 줄만.
 *    최대전환 보증금 = 기준 + 줄어든 월세 × 12 ÷ 6%가 맞으면 월세까지 검산된 것이다 (위아래 줄이 섞여 읽힌 것도 걸러진다).
 * 2) 매입임대 미리내집: "보증금 임대료"가 소득 구간마다 한 쌍 — 두 쌍의 보증금 비율과 월세 비율이 같으면 검산된 것이다.
 */
/** 월세 뒤의 "전용 주거공용 기타공용 합계"(㎡, 소수 둘째 자리) */
function areaAfter(nums: readonly number[], i: number): number | null {
  const [own, shared, etc, sum] = [nums[i] ?? 0, nums[i + 1] ?? 0, nums[i + 2] ?? 0, nums[i + 3] ?? 0];
  return between(own, 1_200, 17_000) && Math.abs(own + shared + etc - sum) <= 1 ? own / 100 : null;
}

export function thousandRentLines(page: string): CheckedRent[] {
  const out: CheckedRent[] = [];
  const pairs: CheckedRent[] = [];
  for (const line of page.split('\n')) {
    const nums = [...line.matchAll(/\d(?:[\d,.]*\d)?/g)].map((m) => digits(m[0]));
    let split = false;
    for (let i = 0; i + 3 < nums.length && !split; i += 1) {
      const [a, down, rest, rent] = [nums[i]!, nums[i + 1]!, nums[i + 2]!, nums[i + 3]!];
      // 세 칸 중 둘이 같은 금액을 가리키면 한 칸은 잘못 읽어도 된다
      const total = [a, down * 5].find((t) => [a, down * 5, rest * 1.25].filter((x) => Math.abs(x - t) <= 5).length >= 2);
      if (total === undefined || !between(rest, down * 3, down * 5) || !plausible(total * 1_000, rent) || rent % 100 !== 0) continue;
      split = true;
      const [upDeposit, upRent] = [nums[i + 4] ?? 0, nums[i + 5] ?? 0];
      const area = areaAfter(nums, i + 4);
      out.push({ deposit: total * 1_000, rent, area, sure: upRent > 0 && upRent < rent && Math.abs(total + ((rent - upRent) * 12) / SWAP_RATE / 1_000 - upDeposit) <= 20 });
    }
    // "계 계약금 잔금" 줄인데 숫자가 틀려 검산이 안 맞으면 아래 규칙으로 넘기지 않는다
    if (split || nums.filter((n) => n >= 5_000).length > 5) continue;
    for (let i = 0; i + 1 < nums.length; i += 1) {
      const [d1, r1, d2, r2] = [nums[i]!, nums[i + 1]!, nums[i + 2] ?? 0, nums[i + 3] ?? 0];
      if (d1 >= r1 || r1 % 100 !== 0 || !plausible(d1 * 1_000, r1)) continue;
      const second = d2 > d1 && r2 % 100 === 0 && plausible(d2 * 1_000, r2);
      const sure = second && Math.abs(d2 / d1 - r2 / r1) < 0.001;
      pairs.push({ deposit: d1 * 1_000, rent: r1, area: null, sure });
      if (second) pairs.push({ deposit: d2 * 1_000, rent: r2, area: null, sure });
      break;
    }
  }
  // 계약금·잔금 표가 있는 쪽의 짝은 전환 칸이라 기본 조건이 아니다
  return out.length > 0 ? out : pairs;
}

/** 같은 쪽을 다르게 읽은 글자들 → 검산이 맞았거나 세 번 이상 같게 읽은 금액 */
function agreedThousandRows(reads: readonly string[]): PdfAmountRow[] {
  const votes = new Map<string, CheckedRent & { n: number }>();
  for (const read of reads) {
    const seen = new Set<string>();
    for (const r of thousandRentLines(read)) {
      const key = `${r.deposit}|${r.rent}`;
      const v = votes.get(key) ?? { deposit: r.deposit, rent: r.rent, area: null, n: 0, sure: false };
      if (!seen.has(key)) v.n += 1; // 한 번 읽을 때 한 표
      seen.add(key);
      v.sure ||= r.sure;
      v.area ??= r.area;
      votes.set(key, v);
    }
  }
  const all = [...votes.values()];
  // 검산이 안 된 월세는 세 번 이상 같고, 같은 보증금에 다르게 읽은 월세가 없을 때만 (339,000을 두 번이나 330,000으로 읽은 적이 있다)
  return all.filter((v) => v.sure || (v.n >= 3 && !all.some((o) => o !== v && o.deposit === v.deposit))).map((v) => ({ name: null, area: v.area, deposit: v.deposit, rent: v.rent, households: null }));
}

/**
 * 월세표는 검산할 식이 없어 숫자 하나가 틀려도 모른다("20,250,000" → "20,230,000").
 * 같은 쪽을 다르게 읽은 글자 여럿 중 둘 이상에 똑같이 나온 보증금·월세만 쓴다.
 */
export function agreedRentRows(reads: readonly string[]): PdfAmountRow[] {
  const numbers = reads.map((t) => new Set([...t.matchAll(/\d[\d,.]*\d/g)].map((m) => digits(m[0]))));
  const agreed = (n: number) => numbers.filter((s) => s.has(n)).length >= 2;
  const out: PdfAmountRow[] = [];
  for (const r of reads.flatMap((t) => rentRows(`보증금 임대료\n${t}`))) {
    if (!agreed(r.deposit) || !agreed(r.rent!)) continue;
    const same = out.find((o) => o.deposit === r.deposit && o.rent === r.rent && (o.area === r.area || o.area === null || r.area === null) && (o.name === r.name || o.name === null || r.name === null));
    if (!same) out.push({ ...r });
    else {
      same.area ??= r.area;
      same.name ??= r.name;
    }
  }
  // 원 단위 표가 아니면 천 원·원이 섞인 표로 본다
  return out.length > 0 ? out : agreedThousandRows(reads);
}

/** 월세형 한 줄: 면적 뒤에 "보증금 월임대료" 쌍 (소득 구간마다 한 쌍) */
export function rentRows(page: string): PdfAmountRow[] {
  if (!/보증금/.test(page) || !/임대료/.test(page)) return [];
  const out: PdfAmountRow[] = [];
  for (const line of page.split('\n')) {
    const area = /(?<![\d.,])(\d{2,3}\.\d{2})(?!\d)/.exec(line);
    const found = [...line.matchAll(/(?<![\d,.])\d{1,3}(?:,\d{3})+(?!\d)/g)];
    const nums = found.map((m) => digits(m[0]));
    for (let i = 0; i + 1 < nums.length; i += 2) {
      // 사이에 잘못 읽은 숫자("740,00")가 있으면 옆 칸이 아니다
      if (/\d/.test(line.slice(found[i]!.index + found[i]![0].length, found[i + 1]!.index))) break;
      const [deposit, rent] = [nums[i]!, nums[i + 1]!];
      if (!between(deposit, 1_000_000, 500_000_000) || !between(rent, 30_000, 3_000_000) || deposit < rent * 5) break;
      const type = /(?<![\d.])(\d{2,3}\s?[A-Z]?)\s*타입/.exec(line)?.[1]?.replace(/\s/g, '') ?? null;
      const a = area && between(Number(area[1]), 10, 170) ? Number(area[1]) : null;
      if (!out.some((r) => r.area === a && r.name === type && r.deposit === deposit && r.rent === rent)) out.push({ name: type, area: a, deposit, rent, households: null });
    }
  }
  return out;
}

/** rents: 쪽마다 agreedRentRows로 확인한 월세 줄 */
export function shOcrAmounts(pages: readonly string[], rents: readonly PdfAmountRow[] = []): PdfAmountRow[] {
  const all = pages.join('\n');
  if (/천\s*원/.test(all) && /전세금|전세보증금/.test(all)) {
    const found = all.split('\n').flatMap((l) => {
      const j = jeonseOf(l);
      return j && j.area !== null ? [{ deposit: j.deposit, area: j.area }] : [];
    });
    if (found.length > 0) return summarize(found);
  }
  // 어느 단지인지 모르는 금액은 다 늘어놓지 않고 가장 싼 조건과 비싼 조건만 (GH 주택목록과 같은 이름)
  const unique: PdfAmountRow[] = [];
  for (const r of rents) {
    // 앞쪽 공급표와 뒤쪽 별표에 같은 금액이 두 번 나온다
    const same = unique.find((o) => o.name === null && r.name === null && o.deposit === r.deposit && o.rent === r.rent && (o.area === null || r.area === null));
    if (same) same.area ??= r.area;
    else unique.push({ ...r });
  }
  const nameless = unique.every((r) => r.rent !== null && r.name === null);
  if (nameless && (unique.length > MAX_ROWS || unique.filter((r) => r.area === null).length > MAX_NAMELESS_ROWS)) {
    const sorted = unique.sort((a, b) => a.rent! - b.rent! || a.deposit - b.deposit);
    const [low, high] = [sorted[0]!, sorted.at(-1)!];
    // 한쪽 면적만 알면 공고 전체가 그 면적인 것처럼 보인다
    const known = low.area !== null && high.area !== null;
    return [{ ...low, area: known ? low.area : null, name: '가장 낮은 조건' }, { ...high, area: known ? high.area : null, name: '가장 높은 조건' }];
  }
  return unique.slice(0, 60);
}

/** 전세금 표가 있는 쪽과 위치 안내 표에 나온 자치구. 많이 나온 순. 접수처·예시에 나온 구는 세지 않는다 */
export function shOcrAreas(pages: readonly string[]): string[] {
  const count = new Map<string, number>();
  for (const page of pages) {
    const lines = page.split('\n');
    if (!isLocationPage(page) && !isListPage(page) && lines.filter((l) => jeonseOf(l)).length < 2) continue;
    for (const gu of SEOUL_GU) {
      const n = lines.filter((l) => new RegExp(`(?<![가-힣])${gu}(?![가-힣])`).test(l)).length;
      if (n > 0) count.set(gu, (count.get(gu) ?? 0) + n);
    }
  }
  return [...count].sort((x, y) => y[1] - x[1]).map(([gu]) => gu);
}

/** 한 글자쯤 잘못 읽은 자치구 이름 → 이름. 비슷한 이름이 둘이면(강서·강동) null */
export function matchGu(text: string): string | null {
  const near = SEOUL_GU.filter((gu) => gu.length === text.length && [...gu].filter((c, i) => c !== text[i]).length <= 1);
  return near.find((gu) => gu === text) ?? (near.length === 1 && text.length >= 3 ? near[0]! : null);
}

export interface PageDistricts {
  found: string[];
  /** 세로 칸을 하나도 빠짐없이 알아봤는가 */
  complete: boolean;
}

/**
 * 쪽마다 세로 칸에서 읽은 자치구 → 공고의 자치구. 일부만 저장하면 나머지 구에 사는 사람이 공고를 놓치므로,
 * 표가 한 덩어리로 이어지고 그 안과 바로 앞뒤 쪽에 못 읽은 칸이 없을 때만 돌려준다.
 */
export function districtsFromPages(pages: readonly PageDistricts[]): string[] {
  const at = pages.flatMap((p, i) => (p.found.length > 0 ? [i] : []));
  if (at.length === 0) return [];
  const [first, last] = [at[0]!, at.at(-1)!];
  if (last - first + 1 !== at.length) return [];
  if (pages.slice(Math.max(0, first - 1), last + 2).some((p) => !p.complete)) return [];
  return [...new Set(pages.flatMap((p) => p.found))];
}

const guOf = (line: string) => SEOUL_GU.find((gu) => new RegExp(`(?<![가-힣])${gu}(?![가-힣])`).test(line));

/** 호별 주택목록(자치구·단지·주택형·호·금액)이 있는 쪽인가 */
export function isListPage(page: string): boolean {
  return page.split('\n').filter((l) => guOf(l) && (l.match(/\d{1,3}(?:[,.]\d{3})+/g) ?? []).length >= 2).length >= 3;
}

/** 위치 안내 표(주소가 3줄 이상)가 있는 쪽인가. 뒤쪽 쪽을 어디까지 읽을지 정할 때 쓴다 */
export function isLocationPage(page: string): boolean {
  return /소재지|위치\s*안내/.test(page) && page.split('\n').filter((l) => SEOUL_GU.some((gu) => new RegExp(`${gu}\\s+[가-힣]+\\d*[가-힣]*(로|길)`).test(l))).length >= 3;
}

/** 금액이 "[별표1] 임대금액 상세 안내"처럼 뒤쪽에 있다고 하는 공고문인가 */
export function pricesInAppendix(pages: readonly string[]): boolean {
  return pages.some((p) => /별표\s*1/.test(p) && /임대/.test(p));
}

/** 소득 기준이 처음 나오는 쪽에서 가장 넓은 "N% 이하" (맞벌이 가산은 뺀다). 도시근로자 월평균소득 대비 */
export function shOcrIncome(pages: readonly string[]): number | null {
  for (const page of pages) {
    if (!/월평균\s*소득|소득\s*기준/.test(page)) continue;
    const found: number[] = [];
    for (const m of page.matchAll(/(\d{2,3})\s*%\s*이\s*[하ㅎ]/g)) {
      const before = page.slice(Math.max(0, m.index - 24), m.index);
      // 입주 뒤 재계약할 때의 기준은 신청 자격이 아니다
      if (/재계약|연장\s*계약|갱신/.test(page.slice(Math.max(0, m.index - 120), m.index))) continue;
      if (/맞벌이[^\n]*$/.test(before)) continue;
      const pct = Number(m[1]);
      if (between(pct, 50, 150)) found.push(pct);
    }
    if (found.length > 0) return Math.max(...found);
  }
  return null;
}
