// "관심 없어요"로 숨긴 카드 자리에 잠깐 남는 줄: "추천에서 숨겼어요 · 되돌리기".
// 카드가 사라진 자리에 그대로 남아 무엇이 사라졌는지 알 수 있고(공간 일관성), 바로 되돌릴 수 있다.
// 나타날 때는 짧은 페이드만 (모션 줄이기에서도 투명도 변화는 상태 설명이라 남긴다).
import { duration, ease, radius, spacing } from '@homecoming/shared';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn } from 'react-native-reanimated';

import { Button } from './button';
import { AppText } from './text';
import { useTokens } from './tokens';

export interface DismissedRowProps {
  onUndo: () => void;
}

export function DismissedRow({ onUndo }: DismissedRowProps) {
  const { c } = useTokens();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility('추천에서 숨겼어요');
  }, []);
  return (
    <Animated.View
      entering={FadeIn.duration(duration.small).easing(Easing.bezier(...ease.out))}
      style={[styles.row, { backgroundColor: c.surface }]}>
      <View style={styles.text}>
        <AppText variant="subhead">추천에서 숨겼어요</AppText>
        <AppText variant="footnote" tone="textSecondary">
          비슷한 공고는 덜 보여 드릴게요
        </AppText>
      </View>
      <Button variant="plain" compact label="되돌리기" onPress={onUndo} accessibilityHint="숨긴 공고를 다시 보여 줘요" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  text: { flex: 1, gap: spacing.xs / 2 },
});
