// 공고 일정 타임라인 (DESIGN.md 4절 상세): 지난 단계는 흐리게, 지금 단계는 액센트로 강조. 애니메이션 없음.
import { formatKstDateTime, radius, size, spacing, timelineSteps, type TimelineInput, type TimelineStep } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { AppText } from './text';
import { useTokens } from './tokens';

function when(step: TimelineStep, now: Date): string {
  const at = (iso: string) => formatKstDateTime(iso, true, now);
  if (!step.startsAt && !step.endsAt) return step.note ?? '일정 미정';
  if (step.startsAt && step.endsAt) return `${at(step.startsAt)}부터
${at(step.endsAt)}까지`;
  return step.startsAt ? at(step.startsAt) : `${at(step.endsAt as string)}까지`;
}

/** 강조된 단계가 이미 시작했는지. 아직이면 "지금"이 아니라 "다음"이다 */
const started = (s: TimelineStep, now: Date) => s.startsAt !== null && new Date(s.startsAt).getTime() <= now.getTime();

export function Timeline({ rounds, now }: { rounds: readonly TimelineInput[]; now: Date }) {
  const { c } = useTokens();
  const steps = timelineSteps(rounds, now);
  return (
    <View accessibilityRole="list">
      {steps.map((s, i) => {
        const current = s.state === 'current';
        const done = s.state === 'done';
        const last = i === steps.length - 1;
        const dot = current ? size.dotCurrent : size.dot;
        return (
          <View
            key={`${s.label}-${i}`}
            style={styles.row}
            accessible
            accessibilityLabel={`${s.label}, ${when(s, now)}${current ? (started(s, now) ? ', 지금 단계' : ', 다음 단계') : done ? ', 지남' : ''}`}>
            <View style={styles.rail}>
              <View
                style={[
                  { width: dot, height: dot, borderRadius: dot / 2 },
                  current
                    ? { backgroundColor: c.accent, boxShadow: `0 0 0 ${size.dot / 2}px ${c.accentSoft}` }
                    : done
                      ? { backgroundColor: c.textTertiary }
                      : { backgroundColor: c.surface, borderWidth: size.rail, borderColor: c.textTertiary },
                ]}
              />
              {last ? null : <View style={[styles.line, { backgroundColor: done ? c.textTertiary : c.separator }]} />}
            </View>
            <View style={[styles.body, !last && styles.bodyGap]}>
              <View style={styles.labelRow}>
                <AppText variant={current ? 'headline' : 'subhead'} tone={done ? 'textTertiary' : 'text'}>
                  {s.label}
                </AppText>
                {current ? (
                  <View style={[styles.now, { backgroundColor: c.accentSoft }]}>
                    <AppText variant="caption" tone="accentText">
                      {started(s, now) ? '지금' : '다음'}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText variant="footnote" tone={done ? 'textTertiary' : 'textSecondary'} numeric>
                {when(s, now)}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const RAIL_WIDTH = size.dotCurrent + size.dot;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  rail: { width: RAIL_WIDTH, alignItems: 'center', paddingTop: spacing.xs },
  line: { width: size.rail, flex: 1, marginTop: spacing.xs, borderRadius: size.rail / 2 },
  body: { flex: 1, gap: spacing.xs / 2 },
  bodyGap: { paddingBottom: spacing.xl },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  now: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: radius.pill },
});
