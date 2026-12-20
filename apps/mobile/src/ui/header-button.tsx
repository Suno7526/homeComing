// 내비게이션 바 오른쪽 아이콘 버튼 (관심 하트, 일정 캘린더). 44pt 터치 영역, 상태는 아이콘 모양으로(heart ↔ heart.fill).
import { layout, size } from '@homecoming/shared';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { StyleSheet } from 'react-native';

import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { useTokens } from './tokens';

export interface HeaderButtonProps {
  icon: SFSymbol;
  /** 스크린리더용 이름 ("관심에 담기") */
  label: string;
  onPress: () => void;
  /** 켜진 상태 (액센트 색) */
  active?: boolean;
  /** 웹처럼 SF 심볼이 없을 때 보일 글자 */
  fallback?: string;
}

export function HeaderButton({ icon, label, onPress, active, fallback }: HeaderButtonProps) {
  const { c } = useTokens();
  const tint = active ? c.accentText : c.text;
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} style={styles.hit}>
      <SymbolView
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
});
