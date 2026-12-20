// 필터·주택형 칩. 선택 토글은 하루 100회 이상 → 색 전환 애니메이션 없음 (눌림 피드백만)
import { layout, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet } from 'react-native';

import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { useTokens } from './tokens';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** 오른쪽 작은 숫자 (예: 공고 수) */
  count?: number;
}

export function Chip({ label, selected = false, onPress, count }: ChipProps) {
  const { c } = useTokens();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="togglebutton"
      accessibilityLabel={count === undefined ? label : `${label} ${count}개`}
      accessibilityState={{ selected }}
      hitSlop={(layout.minTouch - size.chip) / 2}
      style={[
        styles.base,
        selected
          ? { backgroundColor: c.accentSoft, borderColor: c.accentSoft }
          : { backgroundColor: c.surface, borderColor: c.separator },
      ]}>
      <AppText variant="subhead" tone={selected ? 'accentText' : 'text'}>
        {label}
      </AppText>
      {count === undefined ? null : (
        <AppText variant="footnote" tone={selected ? 'accentText' : 'textTertiary'} numeric>
          {count}
        </AppText>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: size.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
