// SH 공고문 금액표를 칸별로 읽은 글자 → 단지·공급 대상별 보증금·월세·면적.
// 칸 나누기와 OCR은 scripts/elyes-ocr/table.mjs가 한다. 이 파일은 칸마다 여러 번 읽은 글자만 받는 순수 함수다.
import type { PdfAmountRow } from './pdf-amounts.ts';
import { SEOUL_GU } from './soco.ts';

/** 한 칸을 여러 번 읽은 글자 */
export type CellReads = readonly string[];

export interface TableRow {
  gu: string | null;
  /** 단지 이름 칸을 읽은 글자들. 표마다 한 묶음 (글자가 또렷한 별표가 뒤) */
  names: string[][];
  /** 공급 유형 숫자(24형의 24) 또는 주택형(1A) */
  type: string | null;
  target: string | null;
  /** 전용면적 */
  area: number | null;
  /** 원 */
  deposit: number | null;
  /** 전환 금액 식으로 검산된 월세. 여러 번 같게 읽은 것만으로는 믿지 않는다 (5를 9로 똑같이 잘못 읽는다) */
  rent: number | null;
}

const TARGETS: ReadonlyArray<readonly [RegExp, string]> = [
  [/소득.?있/, '청년(소득 있음)'],
  [/소득.?없/, '청년(소득 없음)'],
  [/신혼/, '신혼부부'],
  [/고령/, '고령자'],
  [/대학/, '대학생'],
  [/급여/, '주거급여수급자'],
];
/** 월세 → 보증금, 보증금 → 월세로 바꿀 때의 연 이율 (SH 행복주택 공고문) */
const UP_RATE = 0.06;
const DOWN_RATE = 0.025;
const between = (n: number, lo: number, hi: number) => n >= lo && n <= hi;
const flat = (s: string) => s.replace(/\s+/g, '');
const num = (s: string) => (/^[\d.,\s'"|:;_-]+$/.test(s) && /\d/.test(s) ? Number(s.replace(/\D/g, '')) : NaN);
const nums = (c: CellReads | undefined) => (c ?? []).map(num).filter((n) => !Number.isNaN(n));

/** 가장 많이 나온 값. 2등과 같으면 null */
function mode<T>(list: readonly T[], min = 1): T | null {
  const count = new Map<T, number>();
  for (const x of list) count.set(x, (count.get(x) ?? 0) + 1);
  const [a, b] = [...count].sort((x, y) => y[1] - x[1]);
  return a && a[1] >= min && (!b || a[1] > b[1]) ? a[0] : null;
}

/** 계 = 계약금 20% + 잔금 80%. 세 칸 중 둘이 같은 금액을 가리키는 값(천 원) */
function splitDeposit(a: CellReads | undefined, b: CellReads | undefined, c: CellReads | undefined): number | null {
  const [totals, downs, rests] = [nums(a), nums(b), nums(c)];
  const votes: number[] = [];
  for (const t of totals) for (const d of downs) if (d * 5 === t) votes.push(t);
  for (const t of totals) for (const r of rests) if (r * 5 === t * 4) votes.push(t);
  for (const d of downs) for (const r of rests) if (d * 4 === r) votes.push(d + r);
  const best = mode(votes);
  return best !== null && between(best, 5_000, 500_000) ? best : null;
}

/** 전용면적(㎡): 전용 + 공용 + 기타 = 합계가 맞거나, 공급 유형 숫자와 맞는 값 */
function areaOf(cells: readonly CellReads[], type: string | null): number | null {
  const [own, shared, etc, sum] = [0, 1, 2, 3].map((i) => nums(cells[i]));
  for (const o of new Set(own)) for (const s of shared!) for (const e of etc!) if (sum!.includes(o + s + e) && between(o, 1_200, 17_000)) return o / 100;
  const same = own!.filter((o) => type !== null && Math.floor(o / 100) === Number.parseInt(type, 10));
  const best = mode(same, 2);
  return best === null ? null : best / 100;
}

const isRent = (n: number) => between(n, 30_000, 3_000_000) && n % 100 === 0;

/** 5와 9는 작은 글자에서 서로 바뀌어 읽힌다 → 바꿔 본 값까지. 아래 식이 맞을 때만 쓰므로 후보가 많아도 된다 */
function variants(list: readonly number[]): number[] {
  const out = new Set(list);
  for (const n of list) {
    const s = String(n);
    const at = [...s].flatMap((c, i) => (c === '5' || c === '9' ? [i] : []));
    if (at.length > 4) continue;
    for (let mask = 1; mask < 1 << at.length; mask++) out.add(Number([...s].map((c, i) => { const k = at.indexOf(i); return k >= 0 && mask & (1 << k) ? (c === '5' ? '9' : '5') : c; }).join('')));
  }
  return [...out];
}

/** 전환 금액과 계산이 맞는 월세. cells: [늘린 보증금, 줄어든 월세, 줄인 보증금, 늘어난 월세] (보증금은 천 원) */
function checkedRent(deposit: number, rents: readonly number[], cells: readonly CellReads[]): number | null {
  const [upDeposit, upRent, downDeposit, downRent] = [0, 1, 2, 3].map((i) => variants(nums(cells[i])));
  const up = (r: number) => upRent!.some((u) => u < r && upDeposit!.some((d) => d > deposit && Math.abs(r - u - ((d - deposit) * 1_000 * UP_RATE) / 12) <= 100));
  const down = (r: number) => downRent!.some((u) => u > r && downDeposit!.some((d) => d < deposit && Math.abs(u - r - ((deposit - d) * 1_000 * DOWN_RATE) / 12) <= 100));
  const all = variants(rents).filter(isRent);
  // 월세와 줄어든 월세의 같은 자리가 함께 바뀌면(339·169 → 335·165) 한쪽 식은 그대로 맞는다. 두 식이 다 맞는 값을 먼저 본다
  const both = all.filter((r) => up(r) && down(r));
  if (both.length > 0) return both.length === 1 ? both[0]! : null;
  const read = [...new Set(rents)].filter((r) => up(r) || down(r));
  return read.length === 1 ? read[0]! : null;
}

/** 행복주택 표의 한 줄: [자치구] 단지명 공급유형 [청년] 공급구분 … 계 계약금 잔금 월임대료 (면적 넷 | 전환 넷) */
function splitRow(cells: readonly CellReads[], gu: string | null): TableRow | null {
  for (let i = 2; i + 3 < cells.length; i += 1) {
    const deposit = splitDeposit(cells[i], cells[i + 1], cells[i + 2]);
    const rents = nums(cells[i + 3]).filter(isRent);
    if (deposit === null || rents.length === 0) continue;
    const head = cells.slice(0, i);
    // 공급 유형 숫자는 잘못 읽히기도 하므로(21 → 이) 공급구분 칸의 왼쪽 칸으로 찾는다
    const typeAt = head.findIndex((c, k) => k > 1 && c.some((t) => /^청년?$/.test(flat(t)) || TARGETS.some(([re]) => re.test(flat(t))))) - 1;
    if (typeAt < 1) return null;
    const type = mode(head[typeAt]!.map(flat).filter((t) => /^\d{2}[A-Z\d]?$/.test(t)).map((t) => t.slice(0, 2)));
    const targets = head.slice(typeAt + 1).flatMap((c) => c.flatMap((t) => TARGETS.filter(([re]) => re.test(flat(t))).map(([, name]) => name)));
    return { gu, names: [head[typeAt - 1]!.map(flat)], type, target: mode(targets), area: areaOf(cells.slice(i + 4), type), deposit: deposit * 1_000, rent: checkedRent(deposit, rents, cells.slice(i + 4)) };
  }
  return null;
}

/** 매입임대 미리내집 표의 한 줄: 자치구 단지 주택형 면적 방 호수 | 보증금 임대료 | 보증금 임대료 (소득 구간 둘) */
function tierRows(cells: readonly CellReads[], tiers: readonly [string, string]): TableRow[] {
  const at = cells.findIndex((c) => c.some((t) => /^\d[A-Z]$/.test(flat(t))));
  if (at < 1 || cells.length < at + 6) return [];
  const money = cells.slice(-4).map(nums);
  for (const d1 of new Set(money[0])) for (const r1 of new Set(money[1])) for (const d2 of new Set(money[2])) for (const r2 of new Set(money[3])) {
    if (!isRent(r1) || !isRent(r2) || d2 <= d1 || Math.abs(d2 / d1 - r2 / r1) > 0.001) continue;
    const gu = SEOUL_GU.find((g) => cells.slice(0, at - 1).some((c) => c.some((t) => flat(t).startsWith(g)))) ?? null;
    const areas = cells[at + 1]!.flatMap((t) => [...t.matchAll(/\d{2,3}\.\d{2}/g)].map((m) => Number(m[0])));
    const base = { gu, names: [cells[at - 1]!.map(flat)], type: mode(cells[at]!.map(flat).filter((t) => /^\d[A-Z]$/.test(t))), area: areas.length > 0 ? Math.min(...areas) : null };
    return [
      { ...base, target: tiers[0], deposit: d1 * 1_000, rent: r1 },
      { ...base, target: tiers[1], deposit: d2 * 1_000, rent: r2 },
    ];
  }
  return [];
}

/** 한 쪽의 줄들. text: 이 쪽 전체를 읽은 글자 (표 머리의 소득 구간을 여기서 얻는다) */
export function tableRows(lines: ReadonlyArray<{ gu: string | null; cells: readonly CellReads[] }>, text: string): TableRow[] {
  // 표 머리 한 줄에 두 구간이 나란히 있다. 작은 글자라 "소독80%"처럼 읽히기도 한다
  const tiers = text.split('\n').map((l) => [...l.matchAll(/소[득독등]\s*(\d{2,3})\s*%\s*이[내하]/g)].map((m) => m[1]!)).find((t) => t.length === 2 && Number(t[0]) < Number(t[1])) ?? [];
  return lines.flatMap(({ gu, cells }) => {
    const row = splitRow(cells, gu);
    if (row) return [row];
    return tiers.length === 2 ? tierRows(cells, [`소득 ${tiers[0]}% 이하`, `소득 ${tiers[1]}% 이하`]) : [];
  });
}

/**
 * 앞쪽 공급표와 뒤쪽 별표는 같은 줄을 같은 순서로 적는다. 보증금이 같은 줄끼리 순서대로 맞춰 합친다.
 * 맞는 줄이 90%가 안 되면 다른 표로 보고 앞쪽 표만 쓴다.
 */
export function mergeTables(front: readonly TableRow[], back: readonly TableRow[]): TableRow[] {
  const [n, m] = [front.length, back.length];
  const same = (i: number, j: number) => front[i]!.deposit !== null && front[i]!.deposit === back[j]!.deposit && (front[i]!.target === back[j]!.target || !front[i]!.target || !back[j]!.target);
  const len = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) len[i]![j] = same(i, j) ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  if (len[0]![0]! < Math.max(n, m) * 0.9) return [...front];
  const out: TableRow[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const f = front[i]!;
    while (j < m && !same(i, j) && len[i]![j + 1] === len[i]![j]) j++;
    const b = j < m && same(i, j) ? back[j++]! : null;
    out.push(!b ? f : {
      gu: f.gu ?? b.gu,
      names: [...f.names, ...b.names],
      type: f.type === b.type || b.type === null ? f.type : f.type === null ? b.type : null,
      target: f.target ?? b.target,
      area: f.area ?? b.area,
      deposit: f.deposit,
      rent: f.rent ?? b.rent,
    });
  }
  return out;
}

/** 글자가 작아 늘 헷갈리는 이름. 다른 뜻으로 읽힐 수 없는 것만 적는다 */
const FIXES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^[초조][행형][지시][붕봉]-?/, '초행지붕-'],
  [/^[6eE0]편한세상/, 'e편한세상'],
  [/^[풍품][납남]동(?=\d)/, '풍납동 '],
];

/** 한 묶음에서 가장 많이 나온 이름과 그 비율. 깨진 글자는 세지 않는다 */
function vote(reads: readonly string[]): { name: string; share: number } | null {
  const names = reads
    .map((t) => t.replace(/^[^가-힣A-Za-z]+(?=[가-힣])(?!편한)/, '').replace(/[({[].*$/, '').replace(/_?서[울올]리츠.*$/, '').replace(/[_.,"'〉|-]+$/, ''))
    .map((t) => FIXES.reduce((s, [re, to]) => s.replace(re, to), t))
    .filter((t) => /^(e편한세상|[가-힣]|[A-Z]{2,}\d?[가-힣])[가-힣\d -]*$/.test(t) && (t.match(/[가-힣]/g) ?? []).length >= 2);
  const name = mode(names, 3);
  return name === null ? null : { name, share: names.filter((n) => n === name).length / names.length };
}

const JIEUT = 0xac00 + 12 * 588;
const CHIEUT = 0xac00 + 14 * 588;

/** 작은 글자는 ㅊ의 점이 사라져 ㅈ으로 읽힌다(천왕 → 전왕). 없던 점이 생기지는 않으므로 두 번 이상 ㅊ으로 읽힌 글자는 ㅊ이다 */
function restoreDots(name: string, reads: readonly string[]): string {
  return [...name].map((c, i) => {
    const code = c.charCodeAt(0);
    if (code < JIEUT || code >= JIEUT + 588) return c;
    const dotted = String.fromCharCode(code - JIEUT + CHIEUT);
    return reads.filter((t) => t[i] === dotted && (i === 0 || t[i - 1] === name[i - 1])).length >= 2 ? dotted : c;
  }).join('');
}

/**
 * 여러 번 읽은 단지 이름 → 괄호·서울리츠를 뗀 이름. 틀린 이름보다 없는 편이 낫다.
 * 글자가 또렷한 표(마지막 묶음)에서 여섯 번 중 다섯 번 넘게 같을 때만 (넷이면 "서조선포레", "파크사인"이 통과했다).
 */
export function complexName(groups: ReadonlyArray<readonly string[]>): string | null {
  const last = groups.length > 0 ? vote(groups.at(-1)!) : null;
  return last && last.share > 0.8 ? restoreDots(last.name, groups.flat()) : null;
}

export interface PageTable {
  page: number;
  rows: TableRow[];
}

/**
 * 쪽마다 읽은 표 → 공고의 줄. 이어진 쪽 한 덩어리가 공급표, 그다음 덩어리가 별표다.
 * 공급표 바로 앞뒤에 금액은 있는데 줄을 못 읽은 쪽이 있으면 일부가 빠진 것이라 빈 배열.
 */
export function noticeTable(tables: readonly PageTable[], rentPages: readonly number[]): TableRow[] {
  const blocks: PageTable[][] = [];
  for (const t of tables.filter((x) => x.rows.length > 0)) {
    if (blocks.at(-1)?.at(-1)?.page === t.page - 1) blocks.at(-1)!.push(t);
    else blocks.push([t]);
  }
  const [front, back] = blocks;
  if (!front) return [];
  if ([front[0]!.page - 1, front.at(-1)!.page + 1].some((p) => rentPages.includes(p))) return [];
  return mergeTables(front.flatMap((t) => t.rows), (back ?? []).flatMap((t) => t.rows));
}

/**
 * 줄 → 저장할 금액 줄. 이름을 확신하지 못하면 자치구와 유형만 적는다.
 * 금액을 못 정한 줄이 하나라도 있으면 null — 몇 단지가 빠진 목록은 그 단지가 없는 것처럼 보인다.
 */
export function tableAmounts(rows: readonly TableRow[]): PdfAmountRow[] | null {
  if (rows.length === 0) return null;
  const out: PdfAmountRow[] = [];
  for (const r of rows) {
    if (r.deposit === null || r.rent === null || r.target === null) return null;
    const type = r.type === null ? null : /^\d+$/.test(r.type) ? `${r.type}형` : r.type;
    const complex = complexName(r.names);
    const place = [r.gu, complex, complex === null || /[A-Z]$/.test(type ?? '') ? type : null].filter(Boolean).join(' ');
    if (!place) return null;
    out.push({ name: `${place} · ${r.target}`, area: r.area, deposit: r.deposit, rent: r.rent, households: null });
  }
  return out;
}
