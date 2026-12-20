// 알림 시점 고르기 시트 (M7). ?id=<공고>면 그 공고만, 없으면 기본 시점(내 정보).
// 여러 개 고를 수 있다. 공고 시트에서는 "알림 끄기"도. 저장하면 서버 트리거가 예약을 다시 계산한다.
import { layout, normalizeOffsets, PUSH_OFFSETS, QUIET_HOURS_NOTE, spacing, type PushOffset } from '@homecoming/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { effectiveOffsets, setDefaultOffsets, subscribe, unsubscribe, usePush } from '@/data/push';
import { AppText, Button, Choice, useTokens } from '@/ui';

export default function AlertsSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const push = usePush();
  const { c } = useTokens();
  const initial = id ? effectiveOffsets(push, id) : push.defaults;
  const [picked, setPicked] = useState<readonly PushOffset[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (v: PushOffset) => {
    void Haptics.selectionAsync();
    setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : normalizeOffsets([...p, v])));
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요');
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      if (!id) return setDefaultOffsets(picked);
      // 기본과 같으면 기본을 따르게 둔다 (나중에 기본을 바꾸면 같이 바뀐다)
      const same = picked.length === push.defaults.length && picked.every((v) => push.defaults.includes(v));
      return subscribe(id, same ? null : picked);
    });

  return (
    <View style={[styles.sheet, { backgroundColor: c.bg }]}>
      <View style={styles.head}>
        <AppText variant="title2" accessibilityRole="header">
          {id ? '언제 알려 드릴까요?' : '기본 알림 시점'}
        </AppText>
        <AppText variant="subhead" tone="textSecondary">
          {id ? QUIET_HOURS_NOTE : `새로 알림을 켜는 공고에 이 시점을 써요. ${QUIET_HOURS_NOTE}`}
        </AppText>
      </View>
      <View style={styles.choices}>
        {PUSH_OFFSETS.map((o) => (
          <Choice key={o.value} multiple label={o.label} hint={o.hint} selected={picked.includes(o.value)} onPress={() => toggle(o.value)} />
        ))}
      </View>
      {error ? (
        <AppText variant="footnote" tone="urgent" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <Button label={busy ? '저장하는 중…' : '저장'} onPress={() => void save()} disabled={busy || picked.length === 0} />
      {id ? <Button variant="plain" label="이 공고 알림 끄기" onPress={() => void run(() => unsubscribe(id))} disabled={busy} /> : null}
    </View>
  );
}

/** 주소로 바로 열려 뒤로 갈 곳이 없으면 홈으로 */
const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: layout.screenPadding, paddingTop: spacing['3xl'], paddingBottom: spacing['2xl'], gap: spacing.lg },
  head: { gap: spacing.xs },
  choices: { gap: spacing.sm },
});
