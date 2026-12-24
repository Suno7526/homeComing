// 데이터 진위 점검의 비교 규칙 (순수 함수). 수집기 파서를 쓰지 않는다: 같은 코드로 다시 읽으면 같은 실수를 못 찾는다.
export type Verdict = 'match' | 'mismatch' | 'absent';

export interface Finding {
  field: string;
  verdict: Verdict;
  ours: string;
  source: string;
}

/** 화면 글자만. 주석은 사람에게 보이지 않으므로 뺀다 */
export function pageText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

/** 표 값을 입력 칸(value="…")에 담는 화면은 속성 값까지 글자로 본다 */
export const attributeText = (html: string) => html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/[<>"'=]/g, ' ').replace(/\s+/g, ' ');

/** ISO 시각 → 한국 날짜 */
export const kstDay = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3_600_000).toISOString().slice(0, 10);

// 네 자리 연도, 또는 따옴표가 붙은 두 자리 연도 ('26.12.29)
const DATE = /(?:(20\d{2})|['’‘](\d{2}))\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/g;
export function datesIn(text: string): string[] {
  return [...text.matchAll(DATE)].map((m) => `${m[1] ?? `20${m[2]}`}-${m[3]!.padStart(2, '0')}-${m[4]!.padStart(2, '0')}`);
}

/** "접수기간 : 2027.01.05 ~ 2027.01.08" 꼴. "서류접수기간"·"운영기간"은 청약 접수가 아니다 */
export function receptionPeriods(text: string): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = [];
  const re = /(?<!서류\s?)(?:청약\s?|인터넷\s?|신청\s?)?(?:접수|신청)\s?(?:기간|일정|일자|일시)\s*:?\s*([^가-힣]{0,8}20\d{2}[^~]{4,24}~)(?=([^~]{0,30}))/g;
  for (const m of text.matchAll(re)) {
    const [start, end] = datesIn(m[1]! + m[2]!);
    if (start) out.push({ start, end: end ?? start });
  }
  return out;
}

export function compareDates(text: string, startsAt: string | null, endsAt: string | null): Finding[] {
  const periods = receptionPeriods(text);
  // "2027. 1. 11.(월) 10:00 ~ 1. 13.(수)": 끝 날짜에 연도를 생략한다
  const short = [...text.matchAll(/(20\d{2})\s*\.\s*\d{1,2}\s*\.\s*\d{1,2}[^~]{0,24}~\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*[.(]/g)].map((m) => `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}`);
  const all = new Set([...datesIn(text), ...short]);
  // 기간 칸에는 한 단지만 적고 안내 글에 단지별 접수일을 따로 적는 공고가 있다
  const nearby = new Set([...text.matchAll(/(?:신청|접수)\s?접?수?일(?!자별)[^]{0,200}/g)].flatMap((m) => datesIn(m[0])));
  const one = (field: string, iso: string | null, pick: 'start' | 'end'): Finding | null => {
    if (!iso) return null;
    const ours = kstDay(iso);
    if (periods.length) {
      const list = [...new Set(periods.map((p) => p[pick]))].sort();
      // 단지별 기간이 여럿이면 우리 값은 가장 이른 시작·가장 늦은 끝이다
      const want = pick === 'start' ? list[0]! : list[list.length - 1]!;
      return { field, verdict: want === ours || nearby.has(ours) ? 'match' : 'mismatch', ours, source: want };
    }
    return { field, verdict: all.has(ours) ? 'match' : 'absent', ours, source: all.has(ours) ? ours : '원문 화면에 없음' };
  };
  return [one('접수 시작', startsAt, 'start'), one('접수 마감', endsAt, 'end')].filter((x): x is Finding => !!x);
}

/** 수가 화면에 그대로 있는지 ("13,260,000"·"13260000"). 앞뒤에 다른 숫자가 붙으면 다른 수다 */
export function hasNumber(text: string, n: number): boolean {
  const forms = new Set([String(n), n.toLocaleString('en-US'), n.toFixed(1), n.toFixed(2)]);
  return [...forms].some((f) => new RegExp(`(?<![\\d,.])${f.replace(/\./g, '\\.')}(?![\\d]|,\\d|\\.\\d*[1-9])`).test(text));
}

/** 같은 항목의 수가 여럿일 때: 모두 있으면 일치, 하나도 없으면 원문에 없음(공고문에만 있는 값), 섞이면 불일치 */
export function compareNumbers(field: string, text: string, values: readonly (number | null)[]): Finding | null {
  const list = [...new Set(values.filter((v): v is number => v !== null && v > 0))];
  if (!list.length) return null;
  const miss = list.filter((v) => !hasNumber(text, v));
  const verdict: Verdict = !miss.length ? 'match' : miss.length === list.length ? 'absent' : 'mismatch';
  return { field, verdict, ours: (miss.length ? miss : list).slice(0, 4).join(', '), source: miss.length ? `${list.length}개 중 ${miss.length}개가 원문 화면에 없음` : '모두 있음' };
}

export interface SanityInput {
  announce_date: string | null;
  subscription_starts_at: string | null;
  subscription_ends_at: string | null;
  deposit_min: number | null;
  deposit_max: number | null;
  rent_min: number | null;
  rent_max: number | null;
  sale_min: number | null;
  area_min: number | null;
  area_max: number | null;
  supply_count_total: number | null;
  region_sido: string | null;
}

/** 원문을 보지 않아도 틀린 것을 아는 값 (자릿수 실수, 뒤집힌 기간 등) */
export function sanity(c: SanityInput): string[] {
  const out: string[] = [];
  const s = c.subscription_starts_at ? new Date(c.subscription_starts_at).getTime() : null;
  const e = c.subscription_ends_at ? new Date(c.subscription_ends_at).getTime() : null;
  if (s !== null && e !== null && s > e) out.push('접수 시작이 마감보다 늦다');
  if (c.announce_date && s !== null && kstDay(c.subscription_starts_at!) < c.announce_date) out.push(`접수 시작(${kstDay(c.subscription_starts_at!)})이 공고일(${c.announce_date})보다 이르다`);
  const range = (label: string, v: number | null, lo: number, hi: number) => {
    if (v !== null && (v < lo || v > hi)) out.push(`${label} ${v.toLocaleString('ko-KR')}은 범위 밖`);
  };
  range('보증금(원)', c.deposit_min, 100_000, 1_500_000_000);
  range('보증금 최대(원)', c.deposit_max, 100_000, 1_500_000_000);
  range('월세(원)', c.rent_min, 5_000, 5_000_000);
  range('월세 최대(원)', c.rent_max, 5_000, 5_000_000);
  range('분양가(원)', c.sale_min, 30_000_000, 3_000_000_000);
  range('전용면적(㎡)', c.area_min, 9, 200);
  range('전용면적 최대(㎡)', c.area_max, 9, 300);
  if (c.supply_count_total !== null && (c.supply_count_total <= 0 || c.supply_count_total > 10_000)) out.push(`모집 수 ${c.supply_count_total}은 범위 밖`);
  if (!c.region_sido) out.push('시도가 없다');
  return out;
}
