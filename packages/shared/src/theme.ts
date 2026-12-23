/**
 * 디자인 토큰. 기준 문서: /DESIGN.md (3절)
 * UI 코드는 여기 값만 쓴다. 색·간격·글자 크기를 하드코딩하지 않는다.
 */

export type ColorScheme = 'light' | 'dark';

const light = {
  bg: '#F4F4F2',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  text: '#15171C',
  textSecondary: '#5F646F',
  textTertiary: '#70757F',
  separator: 'rgba(21,23,28,0.09)',
  accent: '#1647F0',
  accentText: '#1647F0',
  onAccent: '#FFFFFF',
  accentSoft: '#E8EDFF',
  ink: '#15171C',
  onInk: '#FFFFFF',
  urgent: '#DB2F17',
  open: '#0E8F4F',
  upcoming: '#1647F0',
  muted: '#8A8F99',
} as const;

const dark: { [K in keyof typeof light]: string } = {
  bg: '#0F1013',
  surface: '#1A1C21',
  surfaceRaised: '#25272E',
  text: '#F5F6F8',
  textSecondary: '#A9AEB9',
  textTertiary: '#8F949F',
  separator: 'rgba(255,255,255,0.10)',
  accent: '#2F5BF5',
  accentText: '#93ABFF',
  onAccent: '#FFFFFF',
  accentSoft: '#1E2A55',
  ink: '#F5F6F8',
  onInk: '#15171C',
  urgent: '#FF7A63',
  open: '#3DD68C',
  upcoming: '#93ABFF',
  muted: '#8A8F99',
};

export type ColorToken = keyof typeof light;
export const colors: Record<ColorScheme, Record<ColorToken, string>> = { light, dark };

/** iOS 텍스트 스타일 기준. fontSize/lineHeight는 Dynamic Type 배율을 곱해 쓴다. */
export const typography = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '800', letterSpacing: -0.8 },
  title1: { fontSize: 26, lineHeight: 33, fontWeight: '800', letterSpacing: -1 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.6 },
  title3: { fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.5 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '500', letterSpacing: -0.2 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '500', letterSpacing: -0.1 },
  subhead: { fontSize: 15, lineHeight: 21, fontWeight: '500', letterSpacing: -0.1 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '500', letterSpacing: 0 },
  chip: { fontSize: 15, lineHeight: 20, fontWeight: '700', letterSpacing: -0.2 },
  footnoteBold: { fontSize: 13, lineHeight: 18, fontWeight: '700', letterSpacing: -0.1 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0 },
  /** 홈의 집 개수 하나에만 */
  display: { fontSize: 72, lineHeight: 80, fontWeight: '800', letterSpacing: -3 },
  /** 카드의 집 이름·금액 */
  cardTitle: { fontSize: 17, lineHeight: 23, fontWeight: '800', letterSpacing: -0.4 },
  rowTitle: { fontSize: 16, lineHeight: 21, fontWeight: '700', letterSpacing: -0.3 },
  label: { fontSize: 14, lineHeight: 19, fontWeight: '500', letterSpacing: -0.2 },
  numeral: { fontSize: 32, lineHeight: 36, fontWeight: '800', letterSpacing: -1 },
} as const;
export type TypographyToken = keyof typeof typography;

export const fontFamily = {
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  semibold: 'Pretendard-SemiBold',
  bold: 'Pretendard-Bold',
  extrabold: 'Pretendard-ExtraBold',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, '2xl': 24, '3xl': 32, '4xl': 48 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 24, sheet: 32, pill: 999 } as const;
export const layout = { screenPadding: spacing.xl, minTouch: 44 } as const;

/** 작은 요소 치수 (상태 점·타임라인 선·칩·버튼 높이) */
export const size = { dot: 8, dotCurrent: 12, rail: 2, chip: 40, button: 54, buttonCompact: 44, progress: 4, choice: 60, icon: 22, marker: 32, markerMd: 40, markerLg: 48, menu: 224, menuMax: 420, thumb: 52, art: 118, hero: 330, search: 54, day: 44 } as const;

/** 라이트 모드 카드 그림자 (다크 모드는 그림자 대신 surface 명도로 구분) */
export const shadow = {
  card: [
    { offsetX: 0, offsetY: 1, blurRadius: 2, color: 'rgba(0,0,0,0.04)' },
    { offsetX: 0, offsetY: 8, blurRadius: 24, color: 'rgba(0,0,0,0.06)' },
  ],
} as const;
