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
