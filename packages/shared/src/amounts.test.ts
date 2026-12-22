import { pdfRowsFor, priceView, type OverallAmount, type TypeAmount } from './amounts';

const type = (o: Partial<TypeAmount> = {}): TypeAmount => ({ house_type_name: '46A', exclusive_area: 46.79, deposit: null, monthly_rent: null, sale_price: null, ...o });
const overall: OverallAmount = { deposit: { min: 199_600_000, max: null }, rent: { min: 798_400, max: null }, sale: null };

describe('priceView', () => {
  it('주택형 금액이 없어도 공고 최저 금액을 지우지 않는다 (과천주암 C2)', () => {
    expect(priceView(type(), [], overall)).toEqual({
      basis: 'overall',
      lines: [
        { label: '최저 보증금', min: 199_600_000, max: null },
        { label: '최저 월세', min: 798_400, max: null },
      ],
    });
  });

  it('주택형 금액이 있으면 그 금액', () => {
    const v = priceView(type({ deposit: 10, monthly_rent: 2 }), [], overall);
    expect(v.basis).toBe('type');
    expect(v.lines).toEqual([
      { label: '보증금', min: 10, max: 10 },
      { label: '월세', min: 2, max: 2 },
    ]);
  });

  it('공고문에서 읽은 같은 주택형 금액을 쓴다 ("34형" = "34")', () => {
    const pdf = [
      { house_type_name: '34', exclusive_area: null, deposit: 170_000_000, monthly_rent: null },
      { house_type_name: '59', exclusive_area: null, deposit: 220_000_000, monthly_rent: null },
    ];
    expect(priceView(type({ house_type_name: '34형', exclusive_area: 34.99 }), pdf, overall)).toEqual({
      basis: 'type',
      lines: [{ label: '보증금', min: 170_000_000, max: 170_000_000 }],
    });
  });

  it('이름이 없으면 전용면적으로, 다른 주택형 금액은 쓰지 않는다', () => {
    const pdf = [{ house_type_name: null, exclusive_area: 46.79, deposit: 5, monthly_rent: 1 }];
    expect(pdfRowsFor(type(), pdf)).toHaveLength(1);
    expect(pdfRowsFor(type({ exclusive_area: 55.98 }), pdf)).toHaveLength(0);
    expect(pdfRowsFor(type({ house_type_name: '59B' }), [{ house_type_name: '59A', exclusive_area: null, deposit: 5, monthly_rent: null }])).toHaveLength(0);
  });

  it('아무 금액도 없으면 none', () => {
    expect(priceView(null, [], { deposit: null, rent: null, sale: null })).toEqual({ lines: [], basis: 'none' });
  });
});
