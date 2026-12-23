import { DEFAULT_PUSH_OFFSETS, normalizeOffsets, offsetSummary, remainingOffsets } from './push';

describe('알림 시점', () => {
  it('기본값은 서버와 같다 (전날·당일·마감 전날)', () => {
    expect(offsetSummary(DEFAULT_PUSH_OFFSETS)).toBe('전날 · 당일 · 마감 전날');
  });
  it('순서를 맞추고 모르는 값·중복은 버린다', () => {
    expect(normalizeOffsets(['close_d1', 'd3', 'd3', 'x'])).toEqual(['d3', 'close_d1']);
  });
  it('하나도 없으면 알림 없음', () => {
    expect(offsetSummary([])).toBe('알림 없음');
  });
});

describe('remainingOffsets (서버 recompute_pushes와 같은 규칙)', () => {
  const now = new Date('2026-12-23T19:00:00+09:00');
  const left = (s: string | null, e: string | null) => remainingOffsets(['d3', 'd1', 'd0', 'close_d1'], s, e, now);
  it('오늘 마감하는 공고는 남은 알림이 없다', () => {
    expect(left('2026-12-21T00:00:00+09:00', '2026-12-23T23:59:59+09:00')).toEqual([]);
  });
  it('접수 중이면 마감 전날만, 내일 마감이면 이미 지났다', () => {
    expect(left('2026-12-21T10:00:00+09:00', '2026-12-28T17:00:00+09:00')).toEqual(['close_d1']);
    expect(left('2026-12-21T10:00:00+09:00', '2026-12-24T17:00:00+09:00')).toEqual([]);
  });
  it('접수 전이면 남은 시점 모두. 하루짜리 접수에는 마감 전날이 없다', () => {
    expect(left('2027-01-04T10:00:00+09:00', '2027-01-08T17:00:00+09:00')).toEqual(['d3', 'd1', 'd0', 'close_d1']);
    expect(left('2026-12-25T10:00:00+09:00', '2026-12-25T17:00:00+09:00')).toEqual(['d1', 'd0']);
  });
  it('일정을 모르면 없다', () => expect(left(null, null)).toEqual([]));
});
