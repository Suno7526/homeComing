import { blanks, fixablePrice, type FillCard } from './fill-check';

const NOW = new Date('2026-12-25T03:00:00Z');
const card = (p: Partial<FillCard> = {}): FillCard => ({
  source: 'sh', title: '행복주택', category: 'rent', first_seen_at: '2026-12-21T00:00:00Z', announce_date: '2026-12-21',
  deposit_min: null, rent_min: null, sale_min: null, area_min: null, region_sido: '서울특별시', subscription_ends_at: '2027-01-13T08:00:00Z', ...p,
});

describe('빈 값 검사', () => {
  test('빈 항목만 센다', () => {
    expect(blanks(card())).toEqual(['금액', '면적']);
    expect(blanks(card({ rent_min: 200_000, area_min: 29, subscription_ends_at: null }))).toEqual(['접수 마감']);
    expect(blanks(card({ sale_min: 300_000_000, area_min: 59 }))).toEqual([]);
  });

  test('그림 공고문은 글자 인식을, 나머지는 공고문 읽기를 보라고 한다', () => {
    expect(fixablePrice(card(), NOW)).toMatch(/글자 인식/);
    expect(fixablePrice(card({ source: 'elyes' }), NOW)).toMatch(/글자 인식/);
    expect(fixablePrice(card({ source: 'seoul_youth' }), NOW)).toMatch(/ingest-pdf/);
  });

  test('금액이 있거나, LH거나, 막 올라온 공고는 문제로 세지 않는다', () => {
    expect(fixablePrice(card({ deposit_min: 1 }), NOW)).toBeNull();
    expect(fixablePrice(card({ source: 'lh' }), NOW)).toBeNull();
    expect(fixablePrice(card({ first_seen_at: '2026-12-24T10:00:00Z' }), NOW)).toBeNull();
    expect(fixablePrice(card({ source: 'gh', announce_date: '2025-03-28' }), NOW)).toBeNull();
  });
});
