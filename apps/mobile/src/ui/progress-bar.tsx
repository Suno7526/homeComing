// 온보딩 진행 바. 질문을 넘길 때 채움이 늘어난다 (가끔 보는 화면 → 표준 모션, 목적: 상태 표시).
// 채움은 scaleX(transform)만 바꾼다. 왼쪽 기준으로 늘어나고, 동작 줄이기면 바로 바뀐다.
import { duration, radius, size } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { cssEase, useTokens } from './tokens';

export interface ProgressBarProps {
  /** 0~1 */
  value: number;
  label: string;
}

export function ProgressBar({ value, label }: ProgressBarProps) {
  const { c, reduceMotion } = useTokens();
  const v = Math.min(1, Math.max(0, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={[styles.track, { backgroundColor: c.separator }]}>
      <Animated.View
        style={[
          styles.fill,
          { backgroundColor: c.accent, transform: [{ scaleX: v }] },
          !reduceMotion && { transitionProperty: 'transform', transitionDuration: duration.medium, transitionTimingFunction: cssEase.out },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: size.progress, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, transformOrigin: 'left' },
});
