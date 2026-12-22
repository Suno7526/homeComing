/**
 * 디자인 토큰. 기준 문서: /DESIGN.md (3절)
 * UI 코드는 여기 값만 쓴다. 색·간격·글자 크기를 하드코딩하지 않는다.
 */

export type ColorScheme = 'light' | 'dark';

const light = {
  bg: '#F7F6F3',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  text: '#111113',
  textSecondary: '#6B6B70',
  textTertiary: '#A0A0A5',
  separator: 'rgba(0,0,0,0.06)',
  accent: '#5B4BFF',
  accentText: '#5B4BFF',
  onAccent: '#FFFFFF',
  accentSoft: '#EEEBFF',
  urgent: '#F2502F',
  open: '#14A35C',
  upcoming: '#2F80FF',
  muted: '#8E8E93',
} as const;

const dark: { [K in keyof typeof light]: string } = {
  bg: '#0E0E10',
  surface: '#1A1A1D',
  surfaceRaised: '#232327',
  text: '#F5F5F7',
  textSecondary: '#A1A1A6',
  textTertiary: '#6B6B70',
  separator: 'rgba(255,255,255,0.08)',
  accent: '#6A5CFF',
  accentText: '#9D93FF',
  onAccent: '#FFFFFF',
  accentSoft: '#26224A',
  urgent: '#FF7A5E',
  open: '#34D27F',
  upcoming: '#5C9BFF',
  muted: '#8E8E93',
};

export type ColorToken = keyof typeof light;
export const colors: Record<ColorScheme, Record<ColorToken, string>> = { light, dark };

/** iOS 텍스트 스타일 기준. fontSize/lineHeight는 Dynamic Type 배율을 곱해 쓴다. */
export const typography = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '800', letterSpacing: -0.8 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.3 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400', letterSpacing: -0.2 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '500', letterSpacing: -0.1 },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.1 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '500', letterSpacing: 0 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0 },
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
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const layout = { screenPadding: spacing.xl, minTouch: 44 } as const;

/** 작은 요소 치수 (상태 점·타임라인 선·칩·버튼 높이) */
export const size = { dot: 8, dotCurrent: 12, rail: 2, chip: 36, button: 54, buttonCompact: 44, progress: 4, choice: 60, icon: 22, marker: 32, markerMd: 40, markerLg: 48, menu: 224, menuMax: 420 } as const;

/** 라이트 모드 카드 그림자 (다크 모드는 그림자 대신 surface 명도로 구분) */
export const shadow = {
  card: [
    { offsetX: 0, offsetY: 1, blurRadius: 2, color: 'rgba(0,0,0,0.04)' },
    { offsetX: 0, offsetY: 8, blurRadius: 24, color: 'rgba(0,0,0,0.06)' },
  ],
} as const;
