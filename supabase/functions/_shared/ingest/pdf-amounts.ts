// 공고문 PDF 글자에서 공급 금액표를 읽는다 (청년안심주택·GH·지방공사 공고문 공통). 읽은 글자는 저장하지 않는다.
//
// 두 가지 표 모양을 읽는다 (2026-12-21 실측: 청년안심주택 6건, GH 2건, 지방공사 2건).
// 1) 뒤쪽 금액표 (청년안심주택): "(단위 : 만 원)" → 몇 줄 안에 "… 보증금 임대료"로 끝나는 머리줄 → "합 계"까지.
//    각 줄 끝의 숫자 쌍을 보증금·임대료로 본다. 보증금 비율별로 "보증금 임대료"가 여러 번 나오면 쌍마다 한 줄.
//    입주지정기간 같은 날짜 칸은 지우고 센다.
// 2) 앞쪽 금액표 (GH·지방공사 "임대조건"): "임대조건" 제목 → 몇 줄 안에 "임대보증금(원)"처럼 단위가 붙은 머리줄.
//    각 줄의 첫 큰 숫자(계)를 보증금, 머리에 월임대료 칸이 있으면 마지막 숫자를 월세로 본다(계약금·잔금은 건너뜀).
// 0) 계약금·잔금이 나뉜 표 (행복주택·통합공공임대): "계 계약금 잔금 월임대료"는 계 = 계약금 + 잔금이라 머리가 여러 줄로 깨져도 숫자만으로 알아본다.
//    기본 임대조건만 읽고, 뒤의 최대 전환 칸(+·-)은 읽지 않는다. 찾으면 1)·2)는 보지 않는다.
// 면적(㎡)·호실(호)·층·타입((23A), 59(B)형) 숫자는 금액으로 세지 않는다. 상식 범위 밖 숫자는 버린다.

export interface PdfAmountRow {
  /** 주택형 이름 ("23A", "59B", "26A/B"), 없으면 null */
  name: string | null;
  /** 전용면적 ㎡ */
  area: number | null;
  /** 보증금 (원) */
  deposit: number;
  /** 월 임대료 (원), 보증금만 있는 표면 null */
  rent: number | null;
  /** 이 줄의 공급 호수 */
  households: number | null;
}

const UNIT = /단위\s*[:：]?\s*(만\s*원|천\s*원|백만\s*원|원)/;
/** 금액 머리에 붙은 단위: 임대보증금(원), 표준임대조건(천원) */
const HEAD_UNIT = /(보증금|임대조건|공급금액|분양가)[^()\n]{0,6}\(\s*(만\s*원|천\s*원|원)\s*\)/;
const SECTION = /임대조건|공급금액|공급\s*현황|공급\s*내역/;
const TABLE_END = /^(합\s*계|총\s*계|※|■|•|·|\[|-\s*\(|-\s*상기|\d+\.\s*[가-힣])/;
const HEADER_LOOKAHEAD = 15;
const MAX_TABLE_LINES = 80;
const MAX_ROWS = 40;
const DATE = /\d{4}\s*[.\-/]\s*\d{1,2}\s*[.\-/]\s*\d{1,2}\.?/g;

const multiplierOf = (unit: string): number => (/백만/.test(unit) ? 1_000_000 : /만/.test(unit) ? 10_000 : /천/.test(unit) ? 1_000 : 1);

/** 금액 칸 후보 숫자: 면적·호실·층·타입·소수·날짜가 아닌 것 */
function amountTokens(raw: string): number[] {
  const line = raw.replace(DATE, ' ');
  const out: number[] = [];
  const re = /(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?/g;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m[2]) continue; // 23.95 같은 소수(면적)
    const before = line[m.index - 1] ?? ' ';
    const afterRaw = line[m.index + m[0].length] ?? ' ';
    const after = line.slice(m.index + m[0].length).trimStart()[0] ?? ' ';
    if (/[A-Za-z(/]/.test(before) || /[A-Za-z(/]/.test(afterRaw)) continue; // (23A), 26A/B, 59(B)
    if (/[㎡호층동%)~형]/.test(after)) continue; // 23㎡, 1107호, 3층, 59형
    out.push(Number((m[1] ?? '').replace(/,/g, '')));
  }
  return out;
}

const NAME = [/\((\d{2,3}[A-Z]?)(?:TYPE|타입|형)?\)/i, /(?:^|\s)(\d{2,3}(?:[A-Z](?:\/[A-Z])?|\([A-Z]\))형?|\d{2,3}형)(?=\s|$)/];
function nameOf(line: string): string | null {
  for (const re of NAME) {
    const m = re.exec(line);
    if (m) return (m[1] ?? '').replace(/[()형]/g, '');
  }
  return null;
}

const DEPOSIT_RANGE = [1_000_000, 2_000_000_000] as const;
const RENT_RANGE = [10_000, 5_000_000] as const;
/** noUncheckedIndexedAccess 안전 읽기 */
const at = <T,>(arr: readonly T[], i: number, fallback: T): T => arr[i] ?? fallback;
const inRange = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;

/** 뒤쪽 금액표 머리줄: "보증금 임대료"(쌍 여러 개 가능, 괄호·입주일 칸 허용) 또는 "보증금"으로 끝난다. 끝에 다른 칸이 있으면 null */
function tailHeader(line: string): { pairs: number; rent: boolean } | null {
  const s = line.replace(/[\s()]+/g, '').replace(/(입주일|입주지정기간|비고)$/, '');
  if (!/보증금/.test(s)) return null;
  if (/보증금[^보임월\d]{0,8}(월?임대료|월세)$/.test(s)) {
    return { pairs: Math.max(1, (s.match(/보증금/g) ?? []).length), rent: true };
  }
  if (/보증금(기준)?$/.test(s) && !/(임대료|월세)/.test(s)) return { pairs: 1, rent: false };
  return null;
}

/** 칸 이름이 "보증금 임대료"뿐인 줄. 단위 표시가 멀리 떨어져 있어도 금액표 머리로 본다 */
const PURE_HEADER = /^(\(?보증금\)?\s*\(?월?\s*임대료\)?\s*)+$/;

const AREA = /(\d+(?:\.\d+)?)\s*(?:㎡|m2|m²)/i;

/**
 * 뒤쪽 금액표 한 줄의 숫자. 월세는 "39.9"(만 원)처럼 소수일 수 있어 소수도 센다. 면적·호실·타입·날짜는 지운다.
 * 소수 둘째 자리("79.95")는 ㎡ 없는 면적일 수도 있어, 월세 칸이 있고 바로 앞이 보증금만 한 정수일 때만 센다.
 */
function tailNumbers(line: string, hasRent: boolean): number[] {
  const s = line
    .replace(new RegExp(AREA.source, 'gi'), ' ')
    .replace(DATE, ' ')
    .replace(/\d{2,4}\s*년\s*\d{1,2}\s*월\S*/g, ' ')
    .replace(/(^|\s)\d{2}\.\s?\d{1,2}\.\s?\d{1,2}\.?(?=\s|$)/g, ' ')
    .replace(/[\\₩~]/g, ' ')
    .replace(/(\d)원/g, '$1');
  const out: number[] = [];
  let prev = '';
  for (const w of s.split(/\s+/)) {
    const cents = hasRent && /^\d{1,3}\.\d{2}$/.test(w) && /^(\d{1,3}(,\d{3})+|\d{3,})$/.test(prev);
    if (cents || /^(\d{1,3}(,\d{3})+|\d+)(\.\d)?$/.test(w)) out.push(Number(w.replace(/,/g, '')));
    prev = w;
  }
  return out;
}

function push(rows: PdfAmountRow[], seen: Set<string>, row: PdfAmountRow) {
  const key = `${row.name}|${row.area}|${row.deposit}|${row.rent}`;
  if (seen.has(key) || rows.length >= MAX_ROWS) return;
  seen.add(key);
  rows.push(row);
}

/** mult가 null이면(단위 표시 없음) 크기로 정한다: 보증금 8,900·월세 40이면 만 원, 89,000,000이면 원 */
function readTail(lines: string[], h: number, mult: number | null, head: { pairs: number; rent: boolean }, rows: PdfAmountRow[], seen: Set<string>) {
  let area: number | null = null;
  let name: string | null = null;
  const width = head.rent ? 2 : 1;
  // "표준임대조건 | 최대 전환 | 최소 전환" 표는 첫 쌍(표준)만
  const onlyFirst = /표준\s*임대조건/.test(lines.slice(Math.max(0, h - 2), h).join(' '));
  for (let k = h + 1; k < Math.min(lines.length, h + 1 + MAX_TABLE_LINES); k += 1) {
    const line = at(lines, k, '');
    if (TABLE_END.test(line) || UNIT.test(line)) break;
    const a = AREA.exec(line);
    if (a) area = Number(a[1]);
    name = nameOf(line) ?? name;
    const nums = tailNumbers(line, head.rent);
    if (nums.length < width) continue;
    const pairs = Math.min(head.pairs, Math.floor(nums.length / width));
    const start = nums.length - pairs * width;
    const before = start > 0 ? at(nums, start - 1, 0) : Number(/(\d+)\s*세대/.exec(line)?.[1] ?? 0);
    const households = Number.isInteger(before) && before > 0 && before < 10_000 ? before : null;
    for (let p = 0; p < (onlyFirst ? 1 : pairs); p += 1) {
      const rawDeposit = at(nums, start + p * width, 0);
      const rawRent = head.rent ? at(nums, start + p * width + 1, 0) : null;
      // "(단위 : 만원)"인데 85,000,000원으로 적은 표도 있다
      const m = rawDeposit >= DEPOSIT_RANGE[0] ? 1 : (mult ?? (rawRent !== null && rawRent < 1_000 ? 10_000 : 1));
      const deposit = Math.round(rawDeposit * m);
      const rent = rawRent === null ? null : Math.round(rawRent * m);
      if (!inRange(deposit, DEPOSIT_RANGE)) continue;
      if (rent !== null && (!inRange(rent, RENT_RANGE) || rent >= deposit)) continue;
      push(rows, seen, { name, area, deposit, rent, households });
    }
  }
}

/** 자릿수 쉼표가 있는 숫자. 앞에 +·-가 붙은 전환 금액은 뺀다 */
const COMMA_NUMBER = /(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d.])/g;
/** "【29형】", "[36A형]" 표 제목 */
const TYPE_TITLE = /[【[]\s*(\d{2,3}[A-Z]?)\s*형\s*[】\]]/;

/** 면적 칸 "19.9732 11.0384 17.834 48.8456": 소수 3개 이상이고 마지막이 앞의 합이면 첫 칸이 전용면적 */
function areaOfSum(line: string): number | null {
  const v = [...line.matchAll(/(?<![\d,.])\d{1,3}\.\d+/g)].map((m) => Number(m[0]));
  if (v.length < 3) return null;
  const last = at(v, v.length - 1, 0);
  const sum = v.slice(0, -1).reduce((x, y) => x + y, 0);
  const first = at(v, 0, 0);
  return Math.abs(sum - last) < 0.05 && first >= 10 && first <= 200 ? first : null;
}

/** 0) 계 = 계약금 + 잔금인 줄. 다음 숫자가 월세 범위면 월세 */
function readSplit(lines: string[], rows: PdfAmountRow[], seen: Set<string>) {
  const thousand = /천\s*원/.test(lines.join('\n'));
  let area: number | null = null;
  let name: string | null = null;
  for (const line of lines) {
    const title = TYPE_TITLE.exec(line);
    if (title) [name, area] = [title[1] ?? null, null];
    area = areaOfSum(line) ?? area;
    const nums = [...line.matchAll(COMMA_NUMBER)].map((m) => ({ v: Number(m[0].replace(/,/g, '')), at: m.index }));
    for (let i = 0; i + 2 < nums.length; i += 1) {
      const total = nums[i]!.v;
      const down = nums[i + 1]!.v;
      const rest = nums[i + 2]!.v;
      if (down + rest !== total || down / total < 0.04 || down / total > 0.35) continue;
      const mult = total < DEPOSIT_RANGE[0] ? (thousand ? 1_000 : 0) : 1;
      const deposit = total * mult;
      if (!inRange(deposit, DEPOSIT_RANGE)) continue;
      const next = nums[i + 3];
      const signed = next ? /[+(-]\s*\)?\s*$/.test(line.slice(0, next.at)) : true;
      const rent = next && !signed && inRange(next.v, RENT_RANGE) && next.v < deposit ? next.v : null;
      const own = nameOf(line);
      // 앞 표에서 이어진 면적은 줄에 적힌 타입(26A)과 맞을 때만
      const fits = own === null || (area !== null && own.startsWith(String(Math.floor(area))));
      push(rows, seen, { name: own ?? name, area: fits ? area : null, deposit, rent, households: null });
      break;
    }
  }
}

/**
 * header: 제목부터 머리 끝까지 이은 글자. 계약금·잔금 칸이 있으면 "첫 큰 숫자 = 보증금, 마지막 = 월세".
 * 아니면 "보증금 월 임대료"가 쌍으로 되풀이되는 표로 보고 끝에서부터 쌍을 읽는다(끝의 1만 미만 숫자는 모집 호수).
 */
function readLead(lines: string[], h: number, mult: number, header: string, rows: PdfAmountRow[], seen: Set<string>) {
  const hasRent = /월\s*임대료|월세|임대료\s*\(/.test(header);
  const split = /계약금|잔금/.test(header);
  const pairs = hasRent && !split ? Math.max(1, (header.match(/보증금/g) ?? []).length) : 0;
  let area: number | null = null;
  let name: string | null = null;
  for (let k = h + 1; k < Math.min(lines.length, h + 1 + MAX_TABLE_LINES); k += 1) {
    const line = at(lines, k, '');
    if (TABLE_END.test(line)) break;
    const a = /(\d+(?:\.\d+)?)\s*㎡/.exec(line);
    if (a) area = Number(a[1]);
    name = nameOf(line) ?? name;
    const nums = amountTokens(line).map((n) => n * mult);
    if (pairs > 0) {
      let end = nums.length;
      let households: number | null = null;
      if (end > 0 && at(nums, end - 1, 0) < RENT_RANGE[0]) households = at(nums, --end, 0) / mult;
      let found = 0;
      for (let p = end - 2; p >= 0 && found < pairs; p -= 2, found += 1) {
        const deposit = at(nums, p, 0);
        const rent = at(nums, p + 1, 0);
        if (!inRange(deposit, DEPOSIT_RANGE) || !inRange(rent, RENT_RANGE) || rent >= deposit) break;
        push(rows, seen, { name, area, deposit, rent, households: households !== null && households > 0 && households < 10_000 ? households : null });
      }
      continue;
    }
    const first = nums.findIndex((n) => inRange(n, DEPOSIT_RANGE));
    if (first < 0) continue;
    const deposit = at(nums, first, 0);
    const last = at(nums, nums.length - 1, 0);
    const rent = hasRent && nums.length - 1 > first && inRange(last, RENT_RANGE) && last < deposit ? last : null;
    push(rows, seen, { name, area, deposit, rent, households: null });
  }
}

export function parsePdfAmounts(text: string): PdfAmountRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const rows: PdfAmountRow[] = [];
  const seen = new Set<string>();
  readSplit(lines, rows, seen);
  if (rows.length > 0) return rows;
  for (let i = 0; i < lines.length && rows.length < MAX_ROWS; i += 1) {
    const unit = UNIT.exec(at(lines, i, ''));
    if (unit) {
      const mult = multiplierOf(unit[1] ?? '');
      for (let k = i; k < Math.min(lines.length, i + HEADER_LOOKAHEAD); k += 1) {
        if (k > i && UNIT.test(at(lines, k, ''))) break;
        const head = tailHeader(at(lines, k, ''));
        if (!head) continue;
        // "보증금" 줄 아래에 "보증금 임대료" 줄이 또 있으면 아래 줄이 진짜 머리
        const below = head.rent ? null : tailHeader(at(lines, k + 1, ''));
        if (below?.rent) readTail(lines, k + 1, mult, below, rows, seen);
        else readTail(lines, k, mult, head, rows, seen);
        break;
      }
      continue;
    }
    if (PURE_HEADER.test(at(lines, i, ''))) {
      const head = tailHeader(at(lines, i, ''));
      if (head) readTail(lines, i, null, head, rows, seen);
      continue;
    }
    if (!SECTION.test(at(lines, i, ''))) continue;
    // 앞쪽 금액표: 제목 다음 몇 줄 안에 단위가 붙은 머리줄, 그 아래 첫 숫자 줄까지가 머리
    for (let k = i; k < Math.min(lines.length, i + 6); k += 1) {
      const hu = HEAD_UNIT.exec(at(lines, k, ''));
      if (!hu) continue;
      // 머리: 숫자가 없거나 머리말(보증금·임대료)만 있는 줄까지
      const mult = multiplierOf(hu[2] ?? '');
      const isHeader = (l: string) =>
        amountTokens(l).length === 0 || (/보증금|임대료|월세/.test(l) && !amountTokens(l).some((n) => inRange(n * mult, DEPOSIT_RANGE)));
      let end = k;
      while (end + 1 < lines.length && end < k + 4 && isHeader(at(lines, end + 1, ''))) end += 1;
      // 표 제목 줄 앞부분(예: "■ 임대조건(※ … 4.5% 인상)")은 칸이 아니라서 단위 줄부터 센다
      readLead(lines, end, mult, lines.slice(k, end + 1).join(' '), rows, seen);
      break;
    }
  }
  return rows;
}

/**
 * 주택목록 엑셀 → 가장 싼 조건과 가장 비싼 조건 (건물마다 수십 줄이라 모두 늘어놓지 않는다).
 * 머리에 "임대보증금"과 "월임대료" 칸이 있는 표만. 칸 하나에 "1,000,000원 ~ 2,000,000원"처럼 범위가 들기도 하고,
 * 월임대료가 "141000 | ～ | 181890"처럼 세 칸으로 나뉘기도 한다. 보증금 끝값과 월세 끝값은 같은 순위끼리 짝이다.
 */
export function parseListAmounts(rows: readonly (readonly string[])[]): PdfAmountRow[] {
  const h = rows.findIndex((r) => r.some((c) => /보증금/.test(c)) && r.some((c) => /임대료/.test(c)));
  const header = rows[h];
  if (!header) return [];
  const depositAt = header.findIndex((c) => /보증금/.test(c));
  const rentAt = header.findIndex((c) => /임대료/.test(c));
  // 월임대료 칸은 다음 이름 있는 칸 앞까지 (병합 칸)
  let rentEnd = rentAt + 1;
  while (rentEnd < rentAt + 3 && rentEnd !== depositAt && !(header[rentEnd] ?? '').trim()) rentEnd += 1;
  const numbers = (s: string) => [...s.matchAll(/\d{1,3}(?:,\d{3})+|\d{4,}/g)].map((m) => Number(m[0].replace(/,/g, '')));
  const low: Array<[number, number]> = [];
  const high: Array<[number, number]> = [];
  for (const r of rows.slice(h + 1)) {
    const deposits = numbers(r[depositAt] ?? '').filter((n) => inRange(n, DEPOSIT_RANGE));
    const rents = numbers(r.slice(rentAt, rentEnd).join(' ')).filter((n) => inRange(n, RENT_RANGE));
    if (deposits.length === 0 || rents.length === 0) continue;
    low.push([Math.min(...deposits), Math.min(...rents)]);
    high.push([Math.max(...deposits), Math.max(...rents)]);
  }
  if (low.length === 0) return [];
  const cheapest = low.reduce((a, b) => (b[1] < a[1] ? b : a));
  const dearest = high.reduce((a, b) => (b[1] > a[1] ? b : a));
  const row = ([deposit, rent]: [number, number], name: string): PdfAmountRow => ({ name, area: null, deposit, rent, households: null });
  const out = [row(cheapest, '가장 낮은 조건')];
  if (dearest[0] !== cheapest[0] || dearest[1] !== cheapest[1]) out.push(row(dearest, '가장 높은 조건'));
  return out;
}
