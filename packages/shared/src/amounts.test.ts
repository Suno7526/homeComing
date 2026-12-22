import { pdfRowsFor, priceView, webAmountFor, webRowsForUnit, type OverallAmount, type TypeAmount, type WebAmount } from './amounts';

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

describe('webAmountFor', () => {
  const web = (house_sn: number, complex_name: string, house_type_name: string, exclusive_area: number, households: number, deposit: number): WebAmount => ({
    house_sn, complex_name, house_type_name, exclusive_area, households, deposit, monthly_rent: 1, sale_price: null,
  });
  const t = (house_type_name: string, exclusive_area: number | null, supply_households: number | null = null) => ({ house_type_name, exclusive_area, supply_households });

  it('면적이 같은 주택형은 세대수로 가른다 (부천상동 36형 청년/신혼부부)', () => {
    const rows = [web(6, '부천상동', '36', 36.96, 35, 91), web(6, '부천상동', '36(신혼부부·한부모가족)', 36.96, 20, 101)];
    expect(webAmountFor(t('36A 청년', 36.96, 35), rows)?.deposit).toBe(91);
    expect(webAmountFor(t('36A 신혼부부·한부모가족', 36.96, 20), rows)?.deposit).toBe(101);
    expect(webAmountFor(t('36A', 36.96), rows)).toBeNull();
  });

  it('면적이 같아도 이름이 다르면 이름으로 (과천주암 55A·55AS)', () => {
    const rows = [web(1, 'C2', '55A', 55.98, 209, 5), web(1, 'C2', '55AS(주거약자)', 55.96, 28, 6)];
    expect(webAmountFor(t('55AS', 55.96), rows)?.deposit).toBe(6);
  });

  it('이름·면적·세대수가 같아도 계층으로 가른다 (양산사송 A-8BL)', () => {
    const rows = [web(1, 'A8', '29A(대학생/청년)', 29.94, 3, 1), web(1, 'A8', '29A(신혼부부·한부모가족)', 29.94, 3, 2)];
    expect(webAmountFor(t('29A(신혼부부)', 29.94, 3), rows)?.deposit).toBe(2);
    expect(webAmountFor(t('29A(대학생, 청년)', 29.94, 3), rows)?.deposit).toBe(1);
  });

  it('면적 표기가 조금 다르면 세대수까지 같을 때만 (원주태장8 21.12/21.6)', () => {
    const rows = [web(1, '원주태장8', '21', 21.6, 90, 7)];
    expect(webAmountFor(t('21(청년)', 21.12, 90), rows)?.deposit).toBe(7);
    expect(webAmountFor(t('21(청년)', 21.12, 80), rows)).toBeNull();
  });

  it('단지를 먼저 고른다: 면적이 다른 단지와 같아도 섞지 않는다 (포항 일반매각)', () => {
    const rows = [web(1, '포항 우현금호어울림', '84', 84.951, 14, 175), web(2, '포항 세잔베르체', '84', 84.8103, 12, 143)];
    const type = t('084.0000', 84.81, 14);
    expect(webAmountFor(type, webRowsForUnit('포항금호어울림', [type], rows))?.deposit).toBe(175);
    expect(webRowsForUnit(null, [], rows)).toEqual([]);
    expect(webRowsForUnit(null, [], rows.slice(0, 1))).toHaveLength(1);
  });

  it('면적이 다르면 이름이 같아도 쓰지 않는다', () => {
    expect(webAmountFor(t('26', 27.6), [web(1, 'A', '26', 26.5, 1, 1)])).toBeNull();
  });
});
