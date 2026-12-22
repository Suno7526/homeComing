import { chanceLevel, chanceTag, estimateChance, userKinds, type ChanceRow } from './chance';

const now = new Date('2026-12-21T00:00:00+09:00');
const row = (kind: string, o: Partial<ChanceRow> = {}): ChanceRow => ({
  basis: 'sigungu',
  area_label: '강서구',
  kind,
  notices: 4,
  supply: 100,
  requests: 900,
  median_rate: 9,
  min_rate: 2,
  max_rate: 30,
  from_date: '2025-03-01',
  to_date: '2026-11-20',
  ...o,
});

describe('당첨 가능성', () => {
  it('단계: 1.5:1 미만 높음 · 4:1까지 보통 · 10:1까지 낮음 · 그 위 매우 낮음', () => {
    expect([0.4, 1.2, 1.5, 4, 4.1, 10, 25].map(chanceLevel)).toEqual(['high', 'high', 'medium', 'medium', 'low', 'low', 'very_low']);
  });

  it('사용자 공급유형: 신혼(7년 이내) → 청년(19~39) → 고령자(65+)', () => {
    expect(userKinds({ birth_year: 1998, marital_status: 'single', marriage_years: null }, now)).toEqual(['청년']);
    expect(userKinds({ birth_year: 1994, marital_status: 'married', marriage_years: 2 }, now)).toEqual(['신혼부부', '청년']);
    expect(userKinds({ birth_year: 1958, marital_status: null, marriage_years: null }, now)).toEqual(['고령자']);
    expect(userKinds(null, now)).toEqual([]);
  });

  it('청년이면 청년 공급 경쟁률, 조건을 모르면 일반공급', () => {
    const rows = [row('일반', { median_rate: 25, supply: 50 }), row('청년', { median_rate: 6.4, supply: 300 }), row('신혼부부', { median_rate: 2, supply: 40 })];
    const youth = estimateChance(rows, { birth_year: 1999, marital_status: 'single', marriage_years: null }, now);
    expect(youth).toMatchObject({ kind: '청년', personal: true, rate: 6.4, oneIn: 6, level: 'low', basis: 'sigungu', notices: 4 });
    expect(youth?.others.map((o) => o.kind)).toEqual(['일반', '신혼부부']);
    expect(estimateChance(rows, null, now)).toMatchObject({ kind: '일반', personal: false, rate: 25, level: 'very_low' });
  });

  it('이 공고의 실제 결과는 접수 건수 ÷ 세대 수, 미달이면 n명 중 1명이 없다', () => {
    const r = estimateChance([row('일반', { basis: 'self', notices: 1, supply: 40, requests: 18, median_rate: 0.45 })], null, now);
    expect(r).toMatchObject({ basis: 'self', rate: 0.45, oneIn: null, level: 'high', minRate: null });
  });

  it('카드 문구: 높을 때만 강조하고, 지난 공고로 어림했으면 밝힌다', () => {
    const tag = (o: Partial<ChanceRow>) => chanceTag(estimateChance([row('일반', o)], null, now)!);
    expect(tag({ median_rate: 0.33 })).toEqual({ label: '당첨 가능성 높아요', kind: 'status' });
    expect(tag({ median_rate: 114.98 })).toEqual({ label: '지난 공고 약 115명 중 1명 당첨', kind: 'fit' });
    expect(tag({ basis: 'self', supply: 10, requests: 90 })).toEqual({ label: '약 9명 중 1명 당첨', kind: 'fit' });
  });

  it('쓸 수 있는 줄이 없으면 null', () => {
    expect(estimateChance([row('일반', { supply: 0 })], null, now)).toBeNull();
    expect(estimateChance([], null, now)).toBeNull();
  });
});
