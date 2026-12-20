// 공고 상세 (M5b·M6·M7·M8): 헤더 하트(관심) · D-day → 알림 → 금액(범위) → 주택형 칩 → 일정 타임라인 → 나와 맞는지 → 첨부·문의 → 원문 보기.
// 주택형 칩을 고르면 금액 칸이 그 주택형 값으로 바뀐다 (애니메이션 없음, 자주 누르는 토글).
import { evaluateEligibility, GROUP_LABEL, RECO_DISCLAIMER } from '@homecoming/reco';
import { ddayInfo, layout, offsetSummary, radius, roundLabel, spacing, type TimelineInput } from '@homecoming/shared';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';

import { logEvent } from '@/data/behavior';
import { COMPARE_MAX, dismissNotice, recordView, toggleBookmark, toggleCompare, undoDismiss, useCollections } from '@/data/collections';
import { toCard, useNoticeDetail, type HouseTypeRow, type NoticeDetail } from '@/data/notices';
import { useProfile } from '@/data/profile';
import { effectiveOffsets, enableAlerts, getPermission, PUSH_SUPPORTED, usePush } from '@/data/push';
import { toRecoProfile } from '@/data/recommend';
import {
  AlertCard,
  AppText,
  Button,
  Chip,
  DdayBadge,
  HeaderButton,
  EligibilityList,
  Money,
  PressableScale,
  Timeline,
  cardShadow,
  phaseColor,
  textStyle,
  useTokens,
  type Price,
} from '@/ui';

function open(url: string) {
  WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

function areaLabel(h: HouseTypeRow): string | null {
  return h.exclusive_area ? `${Math.round(h.exclusive_area * 10) / 10}㎡` : null;
}

// 기관이 이름을 안 준 주택형은 면적이나 순번으로 부른다
function typeLabel(h: HouseTypeRow, i: number): string {
  if (h.house_type_name !== '주택형 미상') return h.house_type_name;
  return areaLabel(h) ?? `주택형 ${i + 1}`;
}

function prices(d: NoticeDetail, type: HouseTypeRow | null): Price[] {
  if (type) {
    const list: (Price | null)[] = [
      type.deposit !== null ? { label: '보증금', min: type.deposit, max: null } : null,
      type.monthly_rent !== null ? { label: '월세', min: type.monthly_rent, max: null } : null,
      type.sale_price !== null ? { label: '분양가', min: type.sale_price, max: null } : null,
    ];
    return list.filter((p): p is Price => p !== null);
  }
  const c = d.card;
  const list: (Price | null)[] = [
    c.deposit_min !== null ? { label: '보증금', min: c.deposit_min, max: c.deposit_max } : null,
    c.rent_min !== null ? { label: '월세', min: c.rent_min, max: c.rent_max } : null,
    c.category === 'sale' && c.sale_min !== null ? { label: '분양가', min: c.sale_min, max: c.sale_max } : null,
  ];
  return list.filter((p): p is Price => p !== null);
}

function steps(d: NoticeDetail): TimelineInput[] {
  const rounds = [...d.rounds]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((r) => ({ label: roundLabel(r.kind, r.label), startsAt: r.starts_at, endsAt: r.ends_at }));
  return d.announceDate ? [{ label: '모집 공고', startsAt: `${d.announceDate}T00:00:00+09:00`, endsAt: null }, ...rounds] : rounds;
}

export default function NoticeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, data, retry } = useNoticeDetail(id);
  const { c } = useTokens();
  const [now] = useState(() => new Date());

  if (status === 'loading') {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={c.textSecondary} />
      </View>
    );
  }
  if (status !== 'ready' || !data) {
    return (
      <View style={styles.state}>
        <AppText variant="headline">{status === 'missing' ? '공고를 찾을 수 없어요' : '공고를 불러오지 못했어요'}</AppText>
        <AppText variant="subhead" tone="textSecondary" style={styles.center}>
          {status === 'missing' ? '정정되었거나 삭제된 공고일 수 있어요' : '인터넷 연결을 확인하고 다시 시도해 주세요'}
        </AppText>
        {status === 'error' ? <Button variant="secondary" compact label="다시 시도" onPress={retry} /> : null}
      </View>
    );
  }
  return <Detail d={data} now={now} />;
}

/** 헤더 하트: 관심 담기/빼기 (낙관적 반영, 실패하면 되돌리고 알린다) */
function BookmarkButton({ id }: { id: string }) {
  const { bookmarks } = useCollections();
  const on = bookmarks.includes(id);
  return (
    <HeaderButton
      icon={on ? 'heart.fill' : 'heart'}
      active={on}
      label={on ? '관심에서 빼기' : '관심에 담기'}
      fallback={on ? '관심 ✓' : '관심'}
      onPress={() => {
        void Haptics.selectionAsync();
        toggleBookmark(id).catch(() => Alert.alert('저장하지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요.'));
      }}
    />
  );
}

function Detail({ d, now }: { d: NoticeDetail; now: Date }) {
  const { c, scheme } = useTokens();
  const { compare, dismissed } = useCollections();
  const isDismissed = dismissed.includes(d.card.id);
  const inCompare = compare.includes(d.card.id);
  useEffect(() => recordView(d.card.id), [d.card.id]);
  const [typeId, setTypeId] = useState<string | null>(null);
  const card = toCard(d.card);
  const info = ddayInfo({ startsAt: card.startsAt, endsAt: card.endsAt }, now);
  const type = d.houseTypes.find((h) => h.id === typeId) ?? null;
  const shown = prices(d, type);
  const meta = [card.region, card.houseType, d.supplyCount ? `${d.supplyCount.toLocaleString('ko-KR')}세대` : null]
    .filter(Boolean)
    .join(' · ');
  const sourceUrl = d.mobileUrl ?? d.card.detail_url;
  const surface = [styles.card, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }];
  const bigDday = info.days !== null && (info.phase === 'urgent' || info.phase === 'open' || info.phase === 'upcoming');

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Stack.Screen options={{ headerRight: () => <BookmarkButton id={d.card.id} /> }} />
      <View style={styles.head}>
        <View style={styles.row}>
          <DdayBadge info={info} />
          <View style={[styles.pill, { backgroundColor: c.surface }]}>
            <AppText variant="caption" tone="textSecondary">
              {card.agency}
            </AppText>
          </View>
        </View>
        <AppText variant="title1" accessibilityRole="header">
          {card.title}
        </AppText>
        {meta ? (
          <AppText variant="subhead" tone="textSecondary">
            {meta}
          </AppText>
        ) : null}
      </View>

      {bigDday ? (
        <View style={surface}>
          <AppText variant="numeral" tone={phaseColor[info.phase]} numeric>
            {info.days === 0 ? '오늘' : `D-${info.days}`}
          </AppText>
          <AppText variant="body" tone="textSecondary">
            {info.hint}
          </AppText>
          {d.earlyClosePossible ? (
            <AppText variant="footnote" tone="textTertiary">
              선착순이라 일찍 마감될 수 있어요
            </AppText>
          ) : null}
        </View>
      ) : null}

      {info.phase === 'closed' ? null : <Alerts id={d.card.id} />}

      <View style={styles.section}>
        <AppText variant="title3" accessibilityRole="header">
          {type ? `${typeLabel(type, d.houseTypes.indexOf(type))} 금액` : '금액'}
        </AppText>
        <View style={surface}>
          {shown.length ? (
            <View style={styles.prices}>
              {shown.map((p) => (
                <Money key={p.label} {...p} big={false} />
              ))}
            </View>
          ) : (
            <AppText variant="subhead" tone="textTertiary">
              {type?.amount_note ? `${type.amount_note}` : '금액은 공고문에서 확인해 주세요'}
            </AppText>
          )}
          {!type && d.houseTypes.length > 1 && shown.some((p) => p.max != null && p.max > p.min) ? (
            <AppText variant="footnote" tone="textTertiary">
              주택형마다 달라요. 아래에서 주택형을 고르면 그 금액을 보여 드려요
            </AppText>
          ) : null}
        </View>
      </View>

      {d.houseTypes.length ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            주택형
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
            {d.houseTypes.map((h, i) => (
              <Chip key={h.id} label={typeLabel(h, i)} selected={h.id === typeId} onPress={() => setTypeId(h.id === typeId ? null : h.id)} />
            ))}
          </ScrollView>
          {type ? (
            <AppText variant="subhead" tone="textSecondary">
              {[areaLabel(type) && `전용 ${areaLabel(type)}`, type.supply_households !== null && `${type.supply_households}세대 공급`]
                .filter(Boolean)
                .join(' · ') || '면적·세대수는 공고문에서 확인해 주세요'}
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View style={styles.section}>
        <AppText variant="title3" accessibilityRole="header">
          일정
        </AppText>
        <View style={surface}>
          {steps(d).length ? (
            <Timeline rounds={steps(d)} now={now} />
          ) : (
            <AppText variant="subhead" tone="textTertiary">
              일정이 나오면 알려 드릴게요
            </AppText>
          )}
        </View>
      </View>

      <Match d={d} now={now} />

      {d.files.length || d.contact ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            공고문·문의
          </AppText>
          <View style={[surface, styles.list]}>
            {d.files.map((f, i) => (
              <PressableScale
                key={f.id}
                onPress={() => open(f.url)}
                accessibilityRole="link"
                accessibilityLabel={`${f.name ?? '첨부 파일'} 열기`}
                style={[styles.fileRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator }]}>
                <SymbolView name="doc.text" size={textStyle('body').fontSize} tintColor={c.accentText} fallback={null} />
                <AppText variant="body" numberOfLines={2} style={styles.grow}>
                  {f.name ?? '첨부 파일'}
                </AppText>
                <SymbolView name="arrow.up.right" size={textStyle('footnote').fontSize} tintColor={c.textTertiary} fallback={null} />
              </PressableScale>
            ))}
            {d.contact ? (
              <View style={[styles.fileRow, d.files.length > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator }]}>
                <SymbolView name="phone" size={textStyle('body').fontSize} tintColor={c.textSecondary} fallback={null} />
                <AppText variant="body" tone="textSecondary" selectable style={styles.grow}>
                  {d.contact}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      <Button
        variant="secondary"
        icon={inCompare ? 'checkmark' : 'square.split.2x1'}
        label={inCompare ? `비교에 담았어요 (${compare.length}/${COMPARE_MAX})` : '비교에 담기'}
        onPress={() => {
          if (!toggleCompare(d.card.id)) {
            Alert.alert(`비교는 ${COMPARE_MAX}개까지예요`, '관심 탭에서 하나를 빼고 다시 담아 주세요.');
            return;
          }
          void Haptics.selectionAsync();
        }}
      />
      {sourceUrl ? (
        <Button
          label="공고 원문 보기"
          icon="safari"
          onPress={() => {
            open(sourceUrl);
            void logEvent(d.card.id, 'apply_click');
          }}
          accessibilityHint="기관 사이트에서 열려요"
        />
      ) : null}
      <Button
        variant="plain"
        compact
        label={isDismissed ? '추천에 다시 보이기' : '관심 없어요'}
        accessibilityHint={isDismissed ? '추천 홈에 다시 보여 줘요' : '추천에서 숨기고, 비슷한 공고는 덜 보여 드려요'}
        onPress={() => {
          if (isDismissed) undoDismiss(d.card.id);
          else dismissNotice(d.card.id);
          void Haptics.selectionAsync();
        }}
      />
      {isDismissed ? (
        <AppText variant="footnote" tone="textSecondary" style={styles.center} accessibilityLiveRegion="polite">
          추천에서 숨긴 공고예요
        </AppText>
      ) : null}
      <AppText variant="caption" tone="textTertiary" style={styles.center}>
        정확한 자격·금액·일정은 기관 공고문이 기준이에요
      </AppText>
    </ScrollView>
  );
}

/** 알림 받기 (M7): 권한이 없으면 먼저 안내 시트, 거절했으면 설정으로 */
function Alerts({ id }: { id: string }) {
  const push = usePush();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnOn = async () => {
    setBusy(true);
    setError(null);
    try {
      const p = await getPermission();
      if (p === 'undetermined') {
        router.push({ pathname: '/push-primer', params: { id } });
        return;
      }
      if (p === 'denied') {
        Alert.alert('알림이 꺼져 있어요', '설정에서 집알림의 알림을 허용해 주세요.', [
          { text: '취소', style: 'cancel' },
          { text: '설정 열기', onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      await enableAlerts(id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError(e instanceof Error ? e.message : '알림을 켜지 못했어요');
    } finally {
      setBusy(false);
    }
  };
  return (
    <AlertCard
      on={push.subs.has(id)}
      summary={offsetSummary(effectiveOffsets(push, id))}
      unavailable={PUSH_SUPPORTED ? null : '알림은 iPhone·Android 앱에서 받을 수 있어요'}
      busy={busy}
      error={error}
      onTurnOn={() => void turnOn()}
      onChange={() => router.push({ pathname: '/alerts', params: { id } })}
    />
  );
}

/** 나와 맞는지: 프로필이 있으면 계층별 조건과 비교, 없으면 온보딩으로 안내 */
function Match({ d, now }: { d: NoticeDetail; now: Date }) {
  const { c, scheme } = useTokens();
  const state = useProfile();
  const profile = state.status === 'ready' ? state.profile : null;
  if (state.status === 'loading') return null;
  const surface = [styles.card, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }];
  const result = profile ? evaluateEligibility(toRecoProfile(profile), d.eligibility.length ? d.eligibility : null, now) : null;
  return (
    <View style={styles.section}>
      <AppText variant="title3" accessibilityRole="header">
        나와 맞는지
      </AppText>
      <View style={[surface, styles.match]}>
        {result ? (
          <>
            <EligibilityList
              status={result.status}
              reasons={result.reasons}
              basis={result.group && result.group !== 'general' ? `${GROUP_LABEL[result.group]} 계층 기준` : null}
            />
            <AppText variant="footnote" tone="textTertiary">
              {RECO_DISCLAIMER}
            </AppText>
          </>
        ) : (
          <>
            <AppText variant="subhead" tone="textSecondary">
              조건을 알려 주면 이 공고가 나와 맞는지 확인해 드려요
            </AppText>
            <Button variant="secondary" compact label="내 조건 알려 주기" onPress={() => router.push('/onboarding')} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  match: { gap: spacing.lg },
  content: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm, paddingBottom: spacing['4xl'], gap: spacing['2xl'] },
  head: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: radius.pill, borderCurve: 'continuous' },
  card: { borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.xl, gap: spacing.sm },
  section: { gap: spacing.md },
  prices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing['2xl'], rowGap: spacing.md },
  bleed: { marginHorizontal: -layout.screenPadding },
  chips: { gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  list: { paddingVertical: 0, gap: 0 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: layout.minTouch, paddingVertical: spacing.md },
  grow: { flex: 1 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: layout.screenPadding },
  center: { textAlign: 'center' },
});
