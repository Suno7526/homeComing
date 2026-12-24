// 누를 수 있는 모든 것의 눌림 피드백 (DESIGN.md 5절, emil animate-expo 'Press feedback').
// 빈도: 하루 수십 회 → 120ms·3%로 거의 안 보이게. 목적: feedback.
// 도구: Reanimated CSS 전환 (상태 두 개라 공유 값·워크릿이 필요 없다). 속성: transform·opacity만.
// 누르는 순간 줄고, 손을 떼면 돌아온다. 동작 줄이기가 켜져 있으면 크기 변화 없이 불투명도만.
import { duration, pressScale } from '@homecoming/shared';
import { useState, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type CSSStyle } from 'react-native-reanimated';

import { cssEase, useTokens } from './tokens';

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  /** 안쪽 모양. flex는 여기 주면 iOS·Android에서 폭이 0이 되므로 containerStyle에 준다 (웹에서는 멀쩡해 보인다) */
  style?: StyleProp<ViewStyle & { flex?: never }>;
  /** 바깥 터치 영역 (가로로 나눠 담을 때 flex) */
  containerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const transition: CSSStyle<ViewStyle> = {
  transitionProperty: ['transform', 'opacity'],
  transitionDuration: duration.press,
  transitionTimingFunction: cssEase.out,
};

export function PressableScale({ style, containerStyle, children, onPressIn, onPressOut, accessibilityRole = 'button', ...rest }: PressableScaleProps) {
  const [pressed, setPressed] = useState(false);
  const { reduceMotion } = useTokens();
  const pressedStyle = reduceMotion ? { opacity: 0.6 } : { transform: [{ scale: pressScale }] };
  return (
    <Pressable
      {...rest}
      style={containerStyle}
      accessibilityRole={accessibilityRole}
      pressRetentionOffset={16}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}>
      <Animated.View style={[{ transform: [{ scale: 1 }], opacity: 1 }, transition, style, pressed && pressedStyle]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
