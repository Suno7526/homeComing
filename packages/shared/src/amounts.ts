// 상세 화면 금액: 주택형을 골랐을 때 무엇을 보여 줄지 정한다.
// 기관이 주택형 금액을 "공고문 참조"로만 주면 공고문에서 읽은 금액 → 단지·공고 최저 금액 순서로 찾는다.

export interface AmountRange {
  min: number;
  max: number | null;
}

export interface TypeAmount {
  house_type_name: string;
  exclusive_area: number | null;
  deposit: number | null;
  monthly_rent: number | null;
  sale_price: number | null;
}

export interface PdfAmount {
  house_type_name: string | null;
  exclusive_area: number | null;
  deposit: number;
  monthly_rent: number | null;
}

/** 공고·단지 단위 금액. max가 null이면 최저 금액만 안다 */
export interface OverallAmount {
  deposit: AmountRange | null;
  rent: AmountRange | null;
  sale: AmountRange | null;
}

export interface PriceLine extends AmountRange {
  label: string;
}

export interface PriceView {
  lines: PriceLine[];
  /** type: 고른 주택형의 금액, overall: 공고(단지) 전체 금액, none: 모름 */
  basis: 'type' | 'overall' | 'none';
}

export function amountRange(values: readonly (number | null)[]): AmountRange | null {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null;
}

/** "59형" · "59 A" · "59a" → "59", "59A", "59A" */
const typeKey = (s: string) => s.replace(/\s/g, '').replace(/(형|타입|㎡)$/, '').toUpperCase();

/** 공고문 금액표에서 이 주택형의 줄. 이름이 같은 줄을 먼저 찾고, 없으면 전용면적이 같은 줄 */
export function pdfRowsFor<R extends PdfAmount>(type: Pick<TypeAmount, 'house_type_name' | 'exclusive_area'>, rows: readonly R[]): R[] {
  const key = typeKey(type.house_type_name);
  const byName = rows.filter((r) => r.house_type_name !== null && typeKey(r.house_type_name) === key);
  if (byName.length) return byName;
  const area = type.exclusive_area;
  return area === null ? [] : rows.filter((r) => r.exclusive_area !== null && Math.abs(r.exclusive_area - area) < 0.05);
}

function lines(a: OverallAmount): PriceLine[] {
  const line = (label: string, r: AmountRange | null): PriceLine[] => (r ? [{ label: r.max === null ? `최저 ${label}` : label, ...r }] : []);
  return [...line('보증금', a.deposit), ...line('월세', a.rent), ...line('분양가', a.sale)];
}

export function priceView(type: TypeAmount | null, pdf: readonly PdfAmount[], overall: OverallAmount): PriceView {
  if (type) {
    const own = lines({ deposit: amountRange([type.deposit]), rent: amountRange([type.monthly_rent]), sale: amountRange([type.sale_price]) });
    if (own.length) return { lines: own, basis: 'type' };
    const rows = pdfRowsFor(type, pdf);
    if (rows.length) {
      return {
        lines: lines({ deposit: amountRange(rows.map((r) => r.deposit)), rent: amountRange(rows.map((r) => r.monthly_rent)), sale: null }),
        basis: 'type',
      };
    }
  }
  const all = lines(overall);
  return { lines: all, basis: all.length ? 'overall' : 'none' };
}

/** 마이홈포털 상세 화면에서 읽은 주택형 금액 (notice_web_amounts) */
export interface WebAmount {
  house_sn: number;
  complex_name: string | null;
  house_type_name: string | null;
  exclusive_area: number | null;
  households: number | null;
  deposit: number | null;
  monthly_rent: number | null;
  sale_price: number | null;
}

/** 괄호 설명·계층 이름을 뗀 주택형: "55AS(주거약자)" → "55AS", "36A 청년" → "36A" */
const webKey = (s: string) => typeKey(s.replace(/\(.*$/, '').trim().split(/\s+/)[0] ?? '');
/** 같은 주택형을 계층으로 나눈 공고를 가른다 */
const GROUP_WORDS = ['청년', '대학생', '신혼', '한부모', '고령', '주거급여', '주거약자', '창업'];
const groupWords = (s: string) => GROUP_WORDS.filter((w) => s.includes(w));

type WebType = Pick<TypeAmount, 'house_type_name' | 'exclusive_area'> & { supply_households: number | null };

/** 조건에 맞는 줄이 있을 때만 좁힌다 */
function narrow<R>(rows: readonly R[], keep: (r: R) => boolean): readonly R[] {
  const hit = rows.filter(keep);
  return hit.length ? hit : rows;
}

const areaNear = (a: number | null, b: number | null, limit: number) => a !== null && b !== null && Math.abs(a - b) < limit;

/** 두 글자씩 잘라 겹치는 비율 (0~1). 기관마다 단지 이름이 조금씩 다르다: "양산사송 A-2BL" / "양산사송 A-2블록(…)" */
function nameScore(a: string, b: string): number {
  const grams = (s: string) => {
    const t = s.replace(/[\s()·,-]/g, '');
    return new Set(Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2)));
  };
  const x = grams(a);
  const y = grams(b);
  return x.size + y.size === 0 ? 0 : (2 * [...x].filter((g) => y.has(g)).length) / (x.size + y.size);
}

/**
 * 여러 단지 공고에서 이 단지의 줄만. 면적·세대수가 함께 맞는 주택형 비율 + 이름이 닮은 정도로 고르고, 가릴 수 없으면 빈 배열.
 */
export function webRowsForUnit(complexName: string | null, types: readonly WebType[], rows: readonly WebAmount[]): readonly WebAmount[] {
  const sns = [...new Set(rows.map((r) => r.house_sn))];
  if (sns.length <= 1) return rows;
  const scored = sns
    .map((sn) => {
      const own = rows.filter((r) => r.house_sn === sn);
      const matched = types.filter((t) => own.some((r) => areaNear(r.exclusive_area, t.exclusive_area, 0.05) && r.households === t.supply_households)).length;
      return { own, score: (types.length ? matched / types.length : 0) + nameScore(complexName ?? '', own[0]?.complex_name ?? '') };
    })
    .sort((a, b) => b.score - a.score);
  const [best, next] = scored;
  return best && next && best.score > 0.2 && best.score - next.score > 0.1 ? best.own : [];
}

/**
 * 이 주택형의 마이홈 금액 (rows는 webRowsForUnit으로 단지를 고른 줄). 전용면적이 맞는 줄에서 이름 → 계층 → 세대수 순서로 좁힌다.
 * 그래도 금액이 여럿이면 틀린 금액을 보이지 않도록 null.
 */
export function webAmountFor(type: WebType, rows: readonly WebAmount[]): WebAmount | null {
  const area = type.exclusive_area;
  const key = webKey(type.house_type_name);
  const byName = (r: WebAmount) => r.house_type_name !== null && webKey(r.house_type_name) === key;
  let hit: readonly WebAmount[] = area === null ? rows.filter(byName) : rows.filter((r) => areaNear(r.exclusive_area, area, 0.05));
  // 기관끼리 면적을 조금 다르게 적은 주택형 (21.12 / 21.6): 세대수까지 같을 때만
  if (!hit.length && type.supply_households !== null) hit = rows.filter((r) => areaNear(r.exclusive_area, area, 0.5) && r.households === type.supply_households);
  hit = narrow(hit, byName);
  const words = groupWords(type.house_type_name);
  const shared = (r: WebAmount) => groupWords(r.house_type_name ?? '').filter((w) => words.includes(w)).length;
  const most = Math.max(0, ...hit.map(shared));
  if (most > 0) hit = hit.filter((r) => shared(r) === most);
  hit = narrow(hit, (r) => r.households === type.supply_households);
  const [first] = hit;
  const same = (r: WebAmount) => r.deposit === first?.deposit && r.monthly_rent === first?.monthly_rent && r.sale_price === first?.sale_price;
  return first && hit.every(same) ? first : null;
}
