// 접수 기간을 달력 한두 줄에 이어진 띠로 보여 준다. 날짜 글자가 함께 있어 색만으로 전달하지 않는다. 움직임 없음.
import { periodText, periodWeeks, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { AppText } from './text';
import { useTokens } from './tokens';

export function PeriodStrip({ startsAt, endsAt }: { startsAt: string | null; endsAt: string | null }) {
  const { c } = useTokens();
  const weeks = periodWeeks(startsAt, endsAt);
  if (!weeks || !startsAt || !endsAt) return null;
  return (
    <View accessible accessibilityLabel={periodText(startsAt, endsAt)} style={styles.wrap}>
      <View style={styles.week}>
        {weeks[0].map((d) => (
          <AppText key={d.key} variant="footnote" tone="textSecondary" style={styles.cell}>
            {d.weekday}
          </AppText>
        ))}
      </View>
      {weeks.map((w) => (
        <View key={w[0].key} style={styles.week}>
          {w.map((d) => (
            <View
              key={d.key}
              style={[styles.day, d.on && { backgroundColor: c.accent }, d.first && styles.first, d.last && styles.last]}>
              <AppText variant="rowTitle" tone={d.on ? 'onAccent' : 'textTertiary'} numeric>
                {d.date}
              </AppText>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  week: { flexDirection: 'row' },
  cell: { flex: 1, textAlign: 'center' },
  day: { flex: 1, minHeight: size.day, alignItems: 'center', justifyContent: 'center' },
  first: { borderTopLeftRadius: radius.pill, borderBottomLeftRadius: radius.pill },
  last: { borderTopRightRadius: radius.pill, borderBottomRightRadius: radius.pill },
});
