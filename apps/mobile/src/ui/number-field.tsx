// 큰 숫자 입력칸 (출생연도 등). 숫자가 주인공이라 numeral 글자, 밑줄 하나만 (테두리 박스 없음).
import { size, spacing, typography } from '@homecoming/shared';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from './text';
import { textStyle, useTokens } from './tokens';

export interface NumberFieldProps {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  /** 오른쪽 단위 ("년생") */
  suffix?: string;
  maxLength?: number;
  accessibilityLabel: string;
  /** 아래 안내·오류 한 줄 */
  message?: string | null;
  error?: boolean;
  onSubmitEditing?: () => void;
}

export function NumberField({ value, onChangeText, placeholder, suffix, maxLength, accessibilityLabel, message, error, onSubmitEditing }: NumberFieldProps) {
  const { c } = useTokens();
  return (
    <View style={styles.wrap}>
      <View style={[styles.row, { borderBottomColor: error ? c.urgent : value ? c.accent : c.separator }]}>
        <TextInput
          value={value}
          onChangeText={(t) => onChangeText(t.replace(/\D/g, ''))}
          placeholder={placeholder}
          placeholderTextColor={c.textTertiary}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={maxLength}
          returnKeyType="done"
          onSubmitEditing={onSubmitEditing}
          accessibilityLabel={accessibilityLabel}
          selectionColor={c.accent}
          style={[textStyle('numeral'), styles.input, { color: c.text, fontVariant: ['tabular-nums'] }]}
        />
        {suffix ? (
          <AppText variant="title3" tone="textSecondary">
            {suffix}
          </AppText>
        ) : null}
      </View>
      {message ? (
        <AppText variant="footnote" tone={error ? 'urgent' : 'textSecondary'} accessibilityLiveRegion="polite">
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: size.rail,
  },
  input: { flex: 1, padding: 0, minHeight: typography.numeral.lineHeight },
});
