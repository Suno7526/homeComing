// 상세의 "나와 맞는지" 체크 리스트 (DESIGN.md 4절 "나와 맞는 이유 / 확인할 것").
// 판정이 아니라 안내 (6절 문구 톤). 상태는 아이콘 모양 + 글자로 전달하고, 상태 색은 아이콘에만 쓴다.
import type { EligibilityReason, EligibilityStatus, ReasonLevel } from '@homecoming/reco';
import { size, spacing, type ColorToken } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './icon';
import { AppText } from './text';
import { useTokens } from './tokens';

const HEADLINE: Record<EligibilityStatus, string> = {
  eligible: '조건이 맞아 보여요',
  maybe: '확인할 게 있어요',
  ineligible: '조건이 맞지 않아 보여요',
};

const ICON: Record<ReasonLevel, { name: IconName; tone: ColorToken; a11y: string }> = {
  ok: { name: 'checkmark.circle.fill', tone: 'accentText', a11y: '맞음' },
  check: { name: 'questionmark.circle.fill', tone: 'muted', a11y: '확인 필요' },
  fail: { name: 'xmark.circle.fill', tone: 'urgent', a11y: '맞지 않음' },
  info: { name: 'questionmark.circle.fill', tone: 'muted', a11y: '참고' },
};

export interface EligibilityListProps {
  status: EligibilityStatus;
  reasons: readonly EligibilityReason[];
  /** "청년 계층 기준" */
  basis?: string | null;
}

export function EligibilityList({ status, reasons, basis }: EligibilityListProps) {
  const { c } = useTokens();
  // 확인할 것 → 맞지 않는 것 → 맞는 것 순으로 (행동할 것이 먼저)
  const order: ReasonLevel[] = ['check', 'fail', 'ok', 'info'];
  const sorted = [...reasons].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <AppText variant="title3" accessibilityRole="header">{HEADLINE[status]}</AppText>
        {basis ? (
          <AppText variant="footnote" tone="textSecondary">
            {basis}
          </AppText>
        ) : null}
      </View>
      {sorted.map((r, i) => {
        const icon = ICON[r.level];
        return (
          <View key={`${r.field}-${i}`} style={styles.row} accessible accessibilityLabel={`${icon.a11y}: ${r.message}`}>
            <Icon name={icon.name} size={size.icon} tintColor={c[icon.tone]} fallback={<View style={[styles.dot, { backgroundColor: c[icon.tone] }]} />} />
            <AppText variant="callout" style={styles.text}>
              {r.message}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  head: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  text: { flex: 1 },
  dot: { width: size.dot, height: size.dot, borderRadius: size.dot / 2, marginTop: spacing.sm },
});
