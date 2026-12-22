// SH 공고문(미리보기 쪽 그림)의 OCR 글자 → 전세금·보증금·월세, 단지 자치구, 소득 기준.
// OCR은 Edge Function 밖(scripts/elyes-ocr/run-sh.mjs, GitHub Actions)에서 돈다. 이 파일은 쪽별 글자만 받는 순수 함수다.
// OCR 글자는 저장하지 않는다. 숫자·자치구 이름만 저장한다.
import { SEOUL_GU } from './soco.ts';
import type { PdfAmountRow } from './pdf-amounts.ts';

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
    if (total === null || !between(total, 50_000, 3_000_000)) continue;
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
  return rentRows(page).length > 0;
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
  return out;
}

/** 월세형 한 줄: 면적 뒤에 "보증금 월임대료" 쌍 (소득 구간마다 한 쌍) */
export function rentRows(page: string): PdfAmountRow[] {
  if (!/보증금/.test(page) || !/임대료/.test(page)) return [];
  const out: PdfAmountRow[] = [];
  for (const line of page.split('\n')) {
    const area = /(?<![\d.,])(\d{2,3}\.\d{2})(?!\d)/.exec(line);
    const nums = [...line.matchAll(/(?<![\d,.])\d{1,3}(?:,\d{3})+(?!\d)/g)].map((m) => digits(m[0]));
    for (let i = 0; i + 1 < nums.length; i += 2) {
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
  return rents.slice(0, 60);
}

/** 전세금 표가 있는 쪽과 위치 안내 표에 나온 자치구. 많이 나온 순. 접수처·예시에 나온 구는 세지 않는다 */
export function shOcrAreas(pages: readonly string[]): string[] {
  const count = new Map<string, number>();
  for (const page of pages) {
    const lines = page.split('\n');
    if (!isLocationPage(page) && lines.filter((l) => jeonseOf(l)).length < 2) continue;
    for (const gu of SEOUL_GU) {
      const n = lines.filter((l) => new RegExp(`(?<![가-힣])${gu}(?![가-힣])`).test(l)).length;
      if (n > 0) count.set(gu, (count.get(gu) ?? 0) + n);
    }
  }
  return [...count].sort((x, y) => y[1] - x[1]).map(([gu]) => gu);
}

/** 위치 안내 표(주소가 3줄 이상)가 있는 쪽인가. 뒤쪽 쪽을 어디까지 읽을지 정할 때 쓴다 */
export function isLocationPage(page: string): boolean {
  return /소재지|위치\s*안내/.test(page) && page.split('\n').filter((l) => SEOUL_GU.some((gu) => new RegExp(`${gu}\\s+[가-힣]+\\d*[가-힣]*(로|길)`).test(l))).length >= 3;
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
