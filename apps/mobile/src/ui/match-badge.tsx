// "나와 잘 맞는 집" 표시. 자격이 맞아 보이고 희망 지역·예산 같은 선호까지 맞는 공고에만 붙인다 (@homecoming/reco isStrongMatch).
// 홈·찾기·관심·지도에서 모양이 같다. 색만으로 알리지 않게 체크와 글자를 함께 둔다. 읽어 주는 말은 카드의 접근성 이름이 맡는다.
import { radius, size, spacing } from '@homecoming/shared';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from './icon';
import { AppText } from './text';
import { useTokens } from './tokens';

export const MATCH_LABEL = '나와 잘 맞아요';

export function MatchBadge({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTokens();
  return (
    <View style={[styles.badge, { backgroundColor: c.accent }, style]}>
      <Icon name="checkmark" size={size.dotCurrent} tintColor={c.onAccent} weight="bold" />
      <AppText variant="caption" tone="onAccent" numberOfLines={1} maxFontSizeMultiplier={1.3}>
        잘 맞아요
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs / 2,
    paddingLeft: spacing.xs + spacing.xs / 2,
    paddingRight: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: radius.pill,
  },
});
