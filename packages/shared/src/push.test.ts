import { DEFAULT_PUSH_OFFSETS, normalizeOffsets, offsetSummary } from './push';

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
