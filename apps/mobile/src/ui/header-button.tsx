// 내비게이션 바 오른쪽 버튼 (관심 하트, 일정 캘린더, 지도로 보기). 44pt 터치 영역, 상태는 아이콘 모양으로(heart ↔ heart.fill).
// pill: 글자까지 보이는 테두리 알약 버튼. 아이콘만으로는 뜻이 약하거나 Android처럼 아이콘이 안 보일 때 눌러야 할 곳이 분명하도록.
import { layout, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './icon';
import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { useTokens } from './tokens';

export interface HeaderButtonProps {
  icon: IconName;
  /** 스크린리더용 이름 ("관심에 담기"). pill이면 화면에도 이 글자가 보인다 */
  label: string;
  onPress: () => void;
  /** 켜진 상태 (액센트 색) */
  active?: boolean;
  /** 웹처럼 SF 심볼이 없을 때 보일 글자 */
  fallback?: string;
  /** 테두리 알약 + 글자 */
  pill?: boolean;
  /** pill에 보일 짧은 글자 (없으면 label) */
  text?: string;
}

export function HeaderButton({ icon, label, onPress, active, fallback, pill, text }: HeaderButtonProps) {
  const { c } = useTokens();
  const tint = active ? c.accentText : c.text;
  if (pill) {
    return (
      <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={active === undefined ? undefined : { selected: active }} style={styles.hit}>
        <View style={[styles.pill, active ? { backgroundColor: c.accentSoft, borderColor: c.accentText } : { backgroundColor: c.surface, borderColor: c.separator }]}>
          <Icon name={icon} size={size.dot * 2} tintColor={c.accentText} weight="semibold" />
          <AppText variant="subhead" tone="accentText">
            {text ?? label}
          </AppText>
        </View>
      </PressableScale>
    );
  }
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} style={styles.hit}>
      <Icon
        name={icon}
        size={size.icon}
        tintColor={tint}
        fallback={
          <AppText variant="subhead" tone={active ? 'accentText' : 'text'}>
            {fallback ?? label}
          </AppText>
        }
      />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  hit: { minWidth: layout.minTouch, minHeight: layout.minTouch, alignItems: 'center', justifyContent: 'center' },
  pill: {
    minHeight: size.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
});
