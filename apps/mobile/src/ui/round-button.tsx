// 그림 위에 떠 있는 둥근 아이콘 버튼 (상세의 뒤로·공유·관심). 44pt.
import { layout, radius, size } from '@homecoming/shared';
import { StyleSheet } from 'react-native';

import { Icon, type IconName } from './icon';
import { PressableScale } from './pressable-scale';
import { useTokens } from './tokens';

export interface RoundButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** 켜고 끄는 버튼이면 상태 */
  selected?: boolean;
}

export function RoundButton({ icon, label, onPress, selected }: RoundButtonProps) {
  const { c } = useTokens();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole={selected === undefined ? 'button' : 'togglebutton'}
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={[styles.base, { backgroundColor: c.surface }]}>
      <Icon name={icon} size={size.icon} tintColor={selected ? c.accentText : c.text} weight="semibold" />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { width: layout.minTouch, height: layout.minTouch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
