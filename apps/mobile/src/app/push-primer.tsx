// 알림 권한 프라이밍 (M7). 시스템 권한 창을 띄우기 전에 무엇을 언제 보내는지 먼저 보여 준다.
// 처음 "알림 받기"를 눌렀을 때만 뜬다 (권한을 이미 정했으면 바로 켜거나 설정으로 안내). 시트는 iOS formSheet.
import { layout, QUIET_HOURS_NOTE, size, spacing } from '@homecoming/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { enableAlerts, requestPermission } from '@/data/push';
import { AppText, Button, useTokens } from '@/ui';

const POINTS: { icon: SFSymbol; text: string }[] = [
  { icon: 'calendar', text: '접수 시작 전날·당일, 마감 전날에 알려 드려요' },
  { icon: 'moon', text: QUIET_HOURS_NOTE },
  { icon: 'bell.slash', text: '공고마다 켜고 끌 수 있어요' },
];

export default function PushPrimer() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { c } = useTokens();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allow = async () => {
    setBusy(true);
    setError(null);
    try {
      const p = await requestPermission();
      if (p !== 'granted') {
        setDenied(true);
        return;
      }
      if (id) await enableAlerts(id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : '알림을 켜지 못했어요');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.sheet, { backgroundColor: c.bg }]}>
      <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
        <SymbolView name="bell.badge.fill" size={size.icon * 1.5} tintColor={c.accentText} fallback={null} />
      </View>
      <AppText variant="title2" accessibilityRole="header">
        마감, 놓치지 않게 알려 드릴게요
      </AppText>
      <View style={styles.points}>
        {POINTS.map((p) => (
          <View key={p.text} style={styles.point}>
            <SymbolView name={p.icon} size={size.icon} tintColor={c.textSecondary} fallback={null} />
            <AppText variant="body" tone="textSecondary" style={styles.grow}>
              {p.text}
            </AppText>
          </View>
        ))}
      </View>

      {denied ? (
        <>
          <AppText variant="subhead" tone="textSecondary" accessibilityLiveRegion="polite">
            알림이 꺼져 있어요. 설정에서 집알림의 알림을 허용하면 바로 받을 수 있어요.
          </AppText>
          <Button label="설정 열기" icon="gear" onPress={() => void Linking.openSettings()} />
        </>
      ) : (
        <Button label={busy ? '켜는 중…' : '알림 켜기'} onPress={() => void allow()} disabled={busy} />
      )}
      {error ? (
        <AppText variant="footnote" tone="urgent" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <Button variant="plain" label="나중에" onPress={() => close()} />
    </View>
  );
}

/** 주소로 바로 열려 뒤로 갈 곳이 없으면 홈으로 */
const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: layout.screenPadding, paddingTop: spacing['3xl'], paddingBottom: spacing['2xl'], gap: spacing.lg },
  badge: {
    width: size.icon * 3,
    height: size.icon * 3,
    borderRadius: size.icon * 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  points: { gap: spacing.md, marginBottom: spacing.sm },
  point: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
});
