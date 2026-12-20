// 온보딩의 큰 선택 버튼 (DESIGN.md 4절 "큰 선택 버튼"). 한 질문에서 하나(라디오) 또는 여러 개(체크).
// 선택 표시는 색 전환 없이 바로 (몇 번 누르고 지나가는 화면, 눌림 피드백만). 상태는 색과 체크 아이콘 둘 다로.
import { radius, size, spacing } from '@homecoming/shared';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { useTokens } from './tokens';

export interface ChoiceProps {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  /** 여러 개를 고를 수 있는 질문 (체크박스) */
  multiple?: boolean;
}

export function Choice({ label, hint, selected, onPress, multiple }: ChoiceProps) {
  const { c } = useTokens();
  const icon = multiple ? (selected ? 'checkmark.square.fill' : 'square') : selected ? 'checkmark.circle.fill' : 'circle';
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityLabel={hint ? `${label}, ${hint}` : label}
      accessibilityState={multiple ? { checked: selected } : { selected }}
      style={[styles.base, { backgroundColor: selected ? c.accentSoft : c.surface }]}>
      <View style={styles.text}>
        <AppText variant="headline" tone={selected ? 'accentText' : 'text'}>
          {label}
        </AppText>
        {hint ? (
          <AppText variant="footnote" tone="textSecondary">
            {hint}
          </AppText>
        ) : null}
      </View>
      <SymbolView name={icon} size={size.icon} tintColor={selected ? c.accentText : c.textTertiary} fallback={null} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: size.choice,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  text: { flex: 1, gap: spacing.xs / 2 },
});
