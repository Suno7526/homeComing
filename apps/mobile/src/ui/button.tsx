import { radius, size, spacing, typography, type ColorToken } from '@homecoming/shared';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { useTokens } from './tokens';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  /** primary: 화면의 주 행동 하나에만 (액센트는 한 화면에 한 곳) */
  variant?: 'primary' | 'secondary' | 'plain';
  compact?: boolean;
  /** SF Symbol 이름 (iOS). 다른 플랫폼은 아이콘 없이 글자만 */
  icon?: SFSymbol;
  disabled?: boolean;
  accessibilityHint?: string;
}

const look: Record<NonNullable<ButtonProps['variant']>, { bg: ColorToken | null; fg: ColorToken }> = {
  primary: { bg: 'accent', fg: 'onAccent' },
  secondary: { bg: 'accentSoft', fg: 'accentText' },
  plain: { bg: null, fg: 'accentText' },
};

export function Button({ label, onPress, variant = 'primary', compact, icon, disabled, accessibilityHint }: ButtonProps) {
  const { c } = useTokens();
  const { bg, fg } = look[variant];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        styles.base,
        { minHeight: compact ? size.buttonCompact : size.button, backgroundColor: bg ? c[bg] : 'transparent' },
        compact && styles.compact,
        disabled && styles.disabled,
      ]}>
      <View style={styles.row}>
        {icon ? <SymbolView name={icon} size={typography.headline.fontSize} tintColor={c[fg]} weight="semibold" fallback={null} /> : null}
        <AppText variant={compact ? 'callout' : 'headline'} tone={fg}>
          {label}
        </AppText>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  compact: { paddingHorizontal: spacing.lg, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  disabled: { opacity: 0.4 },
});
