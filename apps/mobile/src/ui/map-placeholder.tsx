// 지도를 그릴 수 없는 곳(웹 미리보기, 구글 지도 키가 없는 안드로이드 앱)의 자리. 화면 아래 목록·요약은 그대로 동작한다.
import { radius, spacing } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { AppText } from './text';
import { useTokens } from './tokens';

export function MapPlaceholder({ title, count }: { title: string; count: number }) {
  const { c } = useTokens();
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: c.surfaceRaised }]}>
      <View style={[styles.card, { backgroundColor: c.surface }]}>
        <AppText variant="headline">{title}</AppText>
        <AppText variant="subhead" tone="textSecondary" numeric>
          {`지도 표시 ${count}곳`}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  card: { padding: spacing.xl, borderRadius: radius.lg, gap: spacing.xs, alignItems: 'center' },
});
