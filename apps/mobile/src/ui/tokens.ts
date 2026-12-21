// 디자인 토큰을 화면에서 쓰는 방법. 값은 @homecoming/shared(theme.ts·motion.ts)에만 있다. 기준: /DESIGN.md
import {
  colors,
  ease,
  fontFamily,
  shadow,
  typography,
  type ColorScheme,
  type ColorToken,
  type NoticePhase,
  type TypographyToken,
} from '@homecoming/shared';
import { useColorScheme, type TextStyle } from 'react-native';
import { cubicBezier, useReducedMotion } from 'react-native-reanimated';

import { useAppearanceMode } from '@/data/appearance';

export type Palette = Record<ColorToken, string>;

export interface Tokens {
  scheme: ColorScheme;
  c: Palette;
  /** 시스템 '동작 줄이기' */
  reduceMotion: boolean;
}

export function useTokens(): Tokens {
  const mode = useAppearanceMode();
  const system = useColorScheme();
  // 앱 안에서 고른 모드가 먼저, '기기 설정'이면 시스템을 따른다
  const scheme: ColorScheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  return { scheme, c: colors[scheme], reduceMotion: useReducedMotion() };
}

// Pretendard는 _layout이 불러온 뒤에만 쓴다. 그 전(또는 파일이 없을 때)은 시스템 글꼴 + fontWeight
let pretendardReady = false;
export function setPretendardReady(ready: boolean) {
  pretendardReady = ready;
}

const familyByWeight: Record<string, string> = {
  '400': fontFamily.regular,
  '500': fontFamily.medium,
  '600': fontFamily.semibold,
  '700': fontFamily.bold,
  '800': fontFamily.extrabold,
};

/** 글자 스타일. Dynamic Type은 RN이 fontSize·lineHeight에 배율을 곱한다 */
export function textStyle(variant: TypographyToken): TextStyle {
  const t = typography[variant];
  const base: TextStyle = { fontSize: t.fontSize, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing };
  // 사용자 글꼴은 굵기마다 다른 파일이라 fontWeight 대신 fontFamily로 고른다 (Android 합성 굵기 방지)
  return pretendardReady ? { ...base, fontFamily: familyByWeight[t.fontWeight] } : { ...base, fontWeight: t.fontWeight };
}

/** 라이트 모드 카드 그림자. 다크 모드는 그림자 대신 surface 명도 차이 */
export function cardShadow(scheme: ColorScheme): string | undefined {
  if (scheme === 'dark') return undefined;
  return shadow.card.map((s) => `${s.offsetX}px ${s.offsetY}px ${s.blurRadius}px ${s.color}`).join(', ');
}

/** 상태 → 상태 색 토큰 (점·큰 숫자에만 쓴다) */
export const phaseColor: Record<NoticePhase, ColorToken> = {
  urgent: 'urgent',
  open: 'open',
  upcoming: 'upcoming',
  closed: 'muted',
  unknown: 'muted',
};

/** Reanimated CSS 전환용 곡선 */
export const cssEase = {
  out: cubicBezier(...ease.out),
  inOut: cubicBezier(...ease.inOut),
} as const;
