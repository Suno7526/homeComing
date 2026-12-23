import { contrastRatio } from './color';
import { colors, type ColorScheme } from './theme';

const schemes: ColorScheme[] = ['light', 'dark'];

describe('contrastRatio', () => {
  it('흑백 대비는 21:1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });
  it('같은 색은 1:1', () => {
    expect(contrastRatio('#5B4BFF', '#5B4BFF')).toBeCloseTo(1, 5);
  });
  it('순서와 무관', () => {
    expect(contrastRatio('#111113', '#F7F6F3')).toBeCloseTo(contrastRatio('#F7F6F3', '#111113'), 5);
  });
});

describe.each(schemes)('%s 테마 대비 (WCAG AA)', (scheme) => {
  const c = colors[scheme];

  it.each([
    ['text', 'bg'],
    ['text', 'surface'],
    ['textSecondary', 'bg'],
    ['textSecondary', 'surface'],
    ['accentText', 'bg'],
    ['accentText', 'surface'],
    ['textTertiary', 'surface'],
    ['urgent', 'surface'],
    ['accentText', 'accentSoft'],
    ['onInk', 'ink'],
    ['onAccent', 'accent'],
  ] as const)('%s on %s ≥ 4.5', (fg, bg) => {
    expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
  });

  // 상태 색은 D-day 큰 숫자·점에만 쓴다 (큰 글씨 기준 3:1)
  it.each(['urgent', 'open', 'upcoming'] as const)('%s on surface ≥ 3 (큰 글씨)', (fg) => {
    expect(contrastRatio(c[fg], c.surface)).toBeGreaterThanOrEqual(3);
  });
});
