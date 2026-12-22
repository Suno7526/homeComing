// 카드 오른쪽 위의 작은 관심 하트. 상세에 들어가지 않고 담고 뺀다.
// 하루 수십 번 → 눌림 피드백만 (켜짐은 채운 하트 + 연한 액센트 바탕으로 바로 바뀐다). 보이는 크기는 작아도 터치 영역은 44pt.
import { layout, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet } from 'react-native';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { useTokens } from './tokens';

export interface Like {
  on: boolean;
  onToggle: () => void;
}

export function LikeButton({ on, onToggle }: Like) {
  const { c } = useTokens();
  return (
    <PressableScale
      onPress={onToggle}
      accessibilityRole="togglebutton"
      accessibilityLabel={on ? '관심에서 빼기' : '관심에 담기'}
      accessibilityState={{ selected: on }}
      testID="like-button"
      hitSlop={(layout.minTouch - size.marker) / 2}
      style={[styles.base, on ? { backgroundColor: c.accentSoft, borderColor: c.accentText } : { backgroundColor: c.surface, borderColor: c.separator }]}>
      <Icon name={on ? 'heart.fill' : 'heart'} size={spacing.lg} tintColor={on ? c.accentText : c.textSecondary} weight="semibold" />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    width: size.marker,
    height: size.marker,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
});
