// 공고 상세의 알림 카드 (M7). 꺼져 있으면 "알림 받기" 버튼, 켜져 있으면 언제 알려 주는지 + 바꾸기.
// 켜짐 상태는 아이콘 모양(bell → bell.fill)과 글자로 전달한다. 전환은 애니메이션 없이 바로 (가끔 누르는 토글, 햅틱이 피드백).
import { radius, size, spacing } from '@homecoming/shared';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { AppText } from './text';
import { cardShadow, useTokens } from './tokens';

export interface AlertCardProps {
  on: boolean;
  /** "전날 · 당일 · 마감 전날" */
  summary: string;
  /** 켤 수 없는 이유 (웹 등). 있으면 버튼 대신 안내만 */
  unavailable?: string | null;
  busy?: boolean;
  error?: string | null;
  onTurnOn: () => void;
  onChange: () => void;
}

export function AlertCard({ on, summary, unavailable, busy, error, onTurnOn, onChange }: AlertCardProps) {
  const { c, scheme } = useTokens();
  return (
    <View style={[styles.card, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }]}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: on ? c.accentSoft : c.bg }]}>
          <SymbolView name={on ? 'bell.fill' : 'bell'} size={size.icon} tintColor={on ? c.accentText : c.textSecondary} fallback={null} />
        </View>
        <View style={styles.text}>
          <AppText variant="headline">{on ? '알림 받는 중' : '놓치지 않게 알려 드릴게요'}</AppText>
          <AppText variant="subhead" tone="textSecondary">
            {on ? summary : `${summary}에 알려 드려요`}
          </AppText>
        </View>
        {on ? <Button variant="plain" compact label="바꾸기" onPress={onChange} accessibilityHint="알림 시점을 고르거나 꺼요" /> : null}
      </View>
      {on ? null : unavailable ? (
        <AppText variant="footnote" tone="textTertiary">
          {unavailable}
        </AppText>
      ) : (
        <Button label={busy ? '켜는 중…' : '알림 받기'} icon="bell" onPress={onTurnOn} disabled={busy} />
      )}
      {error ? (
        <AppText variant="footnote" tone="urgent" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.xl, gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: size.icon * 2,
    height: size.icon * 2,
    borderRadius: size.icon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: spacing.xs / 2 },
});
