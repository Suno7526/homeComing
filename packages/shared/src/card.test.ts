import { closingDays, compactWon, noticeArt, periodText, periodWeeks, priceColumn, priceText } from './card';

describe('compactWon', () => {
  it.each([
    [126_190, '12.6만'],
    [100_000, '10만'],
    [33_650_000, '3,365만'],
    [201_430_000, '2억 143만'],
    [300_000_000, '3억'],
    [999_999_000, '10억'],
    [8_000, '8,000'],
  ])('%i → %s', (won, s) => expect(compactWon(won)).toBe(s));
});

describe('priceText', () => {
  it('월세가 있으면 월세 먼저', () => {
    expect(priceText({ deposit: 33_650_000, depositMax: 50_000_000, rent: 126_190, rentMax: 126_190 })).toEqual({ main: '월 12.6만원', sub: '보증금 3,365만원~', unknown: false });
  });
  it('월세 0원이면 전세, 월세를 모르면 보증금만', () => {
    expect(priceText({ deposit: 201_430_000, rent: 0 })).toMatchObject({ main: '전세 2억 143만원', sub: '월세 없음' });
    expect(priceText({ deposit: 201_430_000, rent: null })).toMatchObject({ main: '보증금 2억 143만원', sub: null });
  });
  it('좁은 칸에서는 금액만 크게', () => {
    expect(priceColumn({ deposit: 201_430_000, rent: 0 })).toMatchObject({ main: '2억 143만원', sub: '전세금' });
    expect(priceColumn({ deposit: 201_430_000, rent: null })).toMatchObject({ main: '2억 143만원', sub: '보증금' });
    expect(priceColumn({ deposit: 1_000_000, rent: 100_000 }).main).toBe('월 10만원');
  });
  it('분양가, 월세만, 모름', () => {
    expect(priceText({ deposit: null, rent: null, sale: 450_000_000 }).main).toBe('분양가 4억 5,000만원');
    expect(priceText({ deposit: null, rent: 90_000 }).sub).toBe('보증금은 공고문 확인');
    expect(priceText({ deposit: null, rent: null }).unknown).toBe(true);
  });
});

describe('달력', () => {
  const now = new Date('2026-12-23T10:00:00+09:00');
  it('closingDays: 오늘부터 7일, 지난 마감은 빼고 KST 날짜로 센다', () => {
    const d = closingDays(['2026-12-23T17:00:00+09:00', '2026-12-23T09:00:00+09:00', '2026-12-24T00:30:00+09:00', '2027-01-30T00:00:00+09:00', null], now);
    expect(d).toHaveLength(7);
    expect(d[0]).toMatchObject({ month: 12, date: 23, weekday: '수', count: 1 });
    expect(d[1]?.count).toBe(1);
    expect(d.reduce((s, x) => s + x.count, 0)).toBe(2);
  });
  it('periodWeeks: 일요일부터, 두 줄까지만', () => {
    const w = periodWeeks('2027-01-03T10:00:00+09:00', '2027-01-06T17:00:00+09:00');
    expect(w).toHaveLength(1);
    expect(w?.[0]?.map((x) => x.on)).toEqual([true, true, true, true, false, false, false]);
    expect(w?.[0]?.[3]).toMatchObject({ date: 6, last: true, first: false });
    expect(periodWeeks('2026-12-23T10:00:00+09:00', '2027-01-20T17:00:00+09:00')).toBeNull();
    expect(periodWeeks(null, '2027-01-20T17:00:00+09:00')).toBeNull();
  });
  it('periodText', () => {
    expect(periodText('2027-01-03T10:00:00+09:00', '2027-01-06T17:00:00+09:00')).toBe('1월 3일부터 6일까지 받아요');
    expect(periodText('2026-12-30T10:00:00+09:00', '2027-01-06T17:00:00+09:00')).toBe('12월 30일부터 1월 6일까지 받아요');
    expect(periodText('2026-12-30T10:00:00+09:00', '2026-12-30T17:00:00+09:00')).toBe('12월 30일 하루만 받아요');
  });
});

describe('noticeArt', () => {
  it('같은 공고는 늘 같은 그림, 모양은 유형을 따른다', () => {
    expect(noticeArt('abc', '행복주택', '공릉')).toEqual(noticeArt('abc', '행복주택', '공릉'));
    expect(noticeArt('a', '행복주택(신혼희망)', '양원').kind).toBe('village');
    expect(noticeArt('a', '장기전세', '청학').kind).toBe('slab');
    expect(noticeArt('a', '국민임대', '충주').kind).toBe('court');
    expect(noticeArt('a', '분양주택', '수원').kind).toBe('tower');
  });
});
