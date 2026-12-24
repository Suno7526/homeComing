import { chanceTag, estimateChance, userKinds, type ChanceRow } from './chance';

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

describe('카드의 지난 회차 경쟁률', () => {
  it('사용자 공급유형: 신혼(7년 이내·예비) · 청년(19~39 미혼) · 고령자(65+)', () => {
    expect(userKinds({ birth_year: 1998, marital_status: 'single', marriage_years: null }, now)).toEqual(['청년']);
    expect(userKinds({ birth_year: 1994, marital_status: 'married', marriage_years: 2 }, now)).toEqual(['신혼부부']);
    expect(userKinds({ birth_year: 1994, marital_status: 'engaged', marriage_years: null }, now)).toEqual(['신혼부부', '청년']);
    expect(userKinds({ birth_year: 1958, marital_status: null, marriage_years: null }, now)).toEqual(['고령자']);
    expect(userKinds(null, now)).toEqual([]);
  });

  it('청년이면 청년 공급 경쟁률, 조건을 모르면 일반공급', () => {
    const rows = [row('일반', { median_rate: 25, supply: 50 }), row('청년', { median_rate: 6.4, supply: 300 }), row('신혼부부', { median_rate: 2, supply: 40 })];
    const youth = estimateChance(rows, { birth_year: 1999, marital_status: 'single', marriage_years: null }, now);
    expect(youth).toEqual({ kind: '청년', personal: true, rate: 6.4, basis: 'sigungu' });
    expect(estimateChance(rows, null, now)).toMatchObject({ kind: '일반', personal: false, rate: 25 });
    // 둘 다 넣을 수 있으면 유리한 쪽
    expect(estimateChance(rows, { birth_year: 1995, marital_status: 'engaged', marriage_years: null }, now)).toMatchObject({ kind: '신혼부부', rate: 2 });
  });

  it('이 공고의 실제 결과는 접수 건수 ÷ 세대 수', () => {
    const r = estimateChance([row('일반', { basis: 'self', notices: 1, supply: 40, requests: 18, median_rate: 0.45 })], null, now);
    expect(r).toMatchObject({ basis: 'self', rate: 0.45 });
  });

  it('카드 문구: 지난 회차인지 이 공고 결과인지 밝히고, 미달만 강조한다', () => {
    const tag = (o: Partial<ChanceRow>) => chanceTag(estimateChance([row('일반', o)], null, now)!);
    expect(tag({ median_rate: 0.33 })).toEqual({ label: '지난 회차 미달', kind: 'status' });
    expect(tag({ median_rate: 114.98 })).toEqual({ label: '지난 경쟁률 115:1', kind: 'fit' });
    expect(tag({ basis: 'self', supply: 10, requests: 90 })).toEqual({ label: '경쟁률 9:1', kind: 'fit' });
  });

  it('쓸 수 있는 줄이 없으면 null', () => {
    expect(estimateChance([row('일반', { supply: 0 })], null, now)).toBeNull();
    expect(estimateChance([], null, now)).toBeNull();
  });
});
