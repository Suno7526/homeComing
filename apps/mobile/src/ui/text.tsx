import type { ColorToken, TypographyToken } from '@homecoming/shared';
import { Text, type TextProps } from 'react-native';

import { textStyle, useTokens } from './tokens';

export interface AppTextProps extends TextProps {
  variant?: TypographyToken;
  /** 글자 색 토큰 (기본 text) */
  tone?: ColorToken;
  /** 숫자 폭을 고정 (금액·D-day·날짜) */
  numeric?: boolean;
}

/** 앱의 모든 글자. 크기·굵기·자간은 typography 토큰, 색은 colors 토큰만 */
export function AppText({ variant = 'body', tone = 'text', numeric, style, ...rest }: AppTextProps) {
  const { c } = useTokens();
  return (
    <Text
      {...rest}
      style={[textStyle(variant), { color: c[tone] }, numeric && { fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
