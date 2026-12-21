// 공고문 PDF 글자에서 공급 금액표를 읽는다 (청년안심주택·GH·지방공사 공고문 공통). 읽은 글자는 저장하지 않는다.
//
// 두 가지 표 모양을 읽는다 (2026-12-21 실측: 청년안심주택 6건, GH 2건, 지방공사 2건).
// 1) 뒤쪽 금액표 (청년안심주택): "(단위 : 만 원)" → 몇 줄 안에 "… 보증금 임대료"로 끝나는 머리줄 → "합 계"까지.
//    각 줄 끝의 숫자 쌍을 보증금·임대료로 본다. 보증금 비율별로 "보증금 임대료"가 여러 번 나오면 쌍마다 한 줄.
//    입주지정기간 같은 날짜 칸은 지우고 센다.
// 2) 앞쪽 금액표 (GH·지방공사 "임대조건"): "임대조건" 제목 → 몇 줄 안에 "임대보증금(원)"처럼 단위가 붙은 머리줄.
//    각 줄의 첫 큰 숫자(계)를 보증금, 머리에 월임대료 칸이 있으면 마지막 숫자를 월세로 본다(계약금·잔금은 건너뜀).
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
const TABLE_END = /^(합\s*계|총\s*계|소\s*계|※|■|•|·|\[|-\s*\(|-\s*상기|\d+\.\s*[가-힣])/;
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

/** 뒤쪽 금액표 머리줄: "보증금 임대료"(쌍 여러 개 가능) 또는 "보증금"으로 끝난다. 끝에 다른 칸이 있으면 null */
function tailHeader(line: string): { pairs: number; rent: boolean } | null {
  const s = line.replace(/\s+/g, '');
  if (!/보증금/.test(s)) return null;
  if (/보증금[^보임월\d]{0,8}(월?임대료|월세)(\([^)]*\))?$/.test(s)) {
    return { pairs: Math.max(1, (s.match(/보증금/g) ?? []).length), rent: true };
  }
  if (/보증금(\([^)]*\))?$/.test(s) && !/(임대료|월세)/.test(s)) return { pairs: 1, rent: false };
  return null;
}

function push(rows: PdfAmountRow[], seen: Set<string>, row: PdfAmountRow) {
  const key = `${row.name}|${row.area}|${row.deposit}|${row.rent}`;
  if (seen.has(key) || rows.length >= MAX_ROWS) return;
  seen.add(key);
  rows.push(row);
}

function readTail(lines: string[], h: number, mult: number, head: { pairs: number; rent: boolean }, rows: PdfAmountRow[], seen: Set<string>) {
  let area: number | null = null;
  let name: string | null = null;
  const width = head.rent ? 2 : 1;
  for (let k = h + 1; k < Math.min(lines.length, h + 1 + MAX_TABLE_LINES); k += 1) {
    const line = at(lines, k, '');
    if (TABLE_END.test(line) || UNIT.test(line)) break;
    const a = /(\d+(?:\.\d+)?)\s*㎡/.exec(line);
    if (a) area = Number(a[1]);
    name = nameOf(line) ?? name;
    const nums = amountTokens(line);
    if (nums.length < width) continue;
    const pairs = Math.min(head.pairs, Math.floor(nums.length / width));
    const start = nums.length - pairs * width;
    const households = start > 0 ? at(nums, start - 1, 0) : null;
    for (let p = 0; p < pairs; p += 1) {
      const deposit = at(nums, start + p * width, 0) * mult;
      const rent = head.rent ? at(nums, start + p * width + 1, 0) * mult : null;
      if (!inRange(deposit, DEPOSIT_RANGE)) continue;
      if (rent !== null && (!inRange(rent, RENT_RANGE) || rent >= deposit)) continue;
      push(rows, seen, { name, area, deposit, rent, households: households !== null && households > 0 && households < 10_000 ? households : null });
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
  for (let i = 0; i < lines.length && rows.length < MAX_ROWS; i += 1) {
    const unit = UNIT.exec(at(lines, i, ''));
    if (unit) {
      const mult = multiplierOf(unit[1] ?? '');
      for (let k = i; k < Math.min(lines.length, i + HEADER_LOOKAHEAD); k += 1) {
        if (k > i && UNIT.test(at(lines, k, ''))) break;
        const head = tailHeader(at(lines, k, ''));
        if (head) {
          readTail(lines, k, mult, head, rows, seen);
          break;
        }
      }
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
