// 상태 점 + D-day 글자. 상태는 색만으로 전달하지 않는다 (점 색 + "D-2"·"접수 중" 글자).
// 상태 색은 작은 글자에서 4.5:1을 못 넘으므로 글자는 text 색, 색은 점에만 쓴다.
import { size, spacing, type DdayInfo } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { AppText } from './text';
import { phaseColor, useTokens } from './tokens';

export function StatusDot({ phase }: { phase: DdayInfo['phase'] }) {
  const { c } = useTokens();
  return <View style={[styles.dot, { backgroundColor: c[phaseColor[phase]] }]} />;
}

export function DdayBadge({ info }: { info: DdayInfo }) {
  const quiet = info.phase === 'closed' || info.phase === 'unknown';
  return (
    <View style={styles.row} accessible accessibilityLabel={`${info.label}, ${info.hint}`}>
      <StatusDot phase={info.phase} />
      <AppText variant="footnote" tone={quiet ? 'textSecondary' : 'text'} numeric>
        {info.label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm - spacing.xs / 2 },
  dot: { width: size.dot, height: size.dot, borderRadius: size.dot / 2 },
});
