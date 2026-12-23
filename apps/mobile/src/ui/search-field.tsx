// 찾기 맨 위 검색창. 입력은 부모가 들고 있고, 지우기 버튼은 글자가 있을 때만 보인다.
import { layout, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet, TextInput, View } from 'react-native';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { textStyle, useTokens } from './tokens';

export interface SearchFieldProps {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
}

export function SearchField({ value, onChange, placeholder }: SearchFieldProps) {
  const { c } = useTokens();
  const text = textStyle('callout');
  return (
    <View style={[styles.box, { backgroundColor: c.bg }]}>
      <Icon name="magnifyingglass" size={size.icon} tintColor={c.text} weight="semibold" />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.textSecondary}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        maxLength={30}
        style={[styles.input, { color: c.text, fontFamily: text.fontFamily, fontSize: text.fontSize }]}
      />
      {value ? (
        <PressableScale onPress={() => onChange('')} accessibilityLabel="검색어 지우기" style={styles.clear}>
          <Icon name="xmark.circle.fill" size={size.icon} tintColor={c.muted} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: size.search, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.xl, paddingRight: spacing.sm, borderRadius: radius.pill },
  input: { flex: 1, minHeight: layout.minTouch, paddingVertical: 0 },
  clear: { width: layout.minTouch, height: layout.minTouch, alignItems: 'center', justifyContent: 'center' },
});
