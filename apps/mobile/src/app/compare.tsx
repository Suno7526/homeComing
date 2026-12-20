// 공고 비교 (M8): 최대 3개를 열로 나란히. 항목마다 한 줄 이름 → 공고별 값. 가장 유리한 값(보증금·월세·분양가가 가장 낮음, 면적이 가장 넓음)은 액센트 색.
// 화면 전환은 네이티브 스택 기본. 열 빼기는 즉시 (애니메이션 없음).
import { evaluateEligibility } from '@homecoming/reco';
import { ddayInfo, formatKstDateTime, formatWon, layout, radius, spacing } from '@homecoming/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { clearCompare, toggleCompare, useCollections } from '@/data/collections';
import { useProfile } from '@/data/profile';
import { fetchRecoItems, toRecoProfile, type RecoItem } from '@/data/recommend';
import { AppText, Button, DdayBadge, PressableScale, useTokens } from '@/ui';

const ELIGIBILITY_LABEL = { eligible: '맞아 보여요', maybe: '확인 필요', ineligible: '안 맞아 보여요' } as const;

function range(min: number | null | undefined, max: number | null | undefined, fmt: (n: number) => string) {
  if (min === null || min === undefined) return null;
  return max !== null && max !== undefined && max !== min ? `${fmt(min)}~${fmt(max)}` : fmt(min);
}
const area = (n: number) => `${Math.round(n * 10) / 10}㎡`;

interface Line {
  label: string;
  values: (string | null)[];
  /** 가장 유리한 열 (값을 비교할 수 있을 때만) */
  best?: number | null;
}

/** 가장 작은(또는 큰) 값의 열. 값이 둘 이상이고 한 열만 가장 좋을 때만 */
function bestIndex(nums: (number | null)[], prefer: 'min' | 'max'): number | null {
  const known = nums.map((n, i) => ({ n, i })).filter((x): x is { n: number; i: number } => x.n !== null);
  if (known.length < 2) return null;
  const target = prefer === 'min' ? Math.min(...known.map((x) => x.n)) : Math.max(...known.map((x) => x.n));
  const winners = known.filter((x) => x.n === target);
  return winners.length === 1 ? winners[0]!.i : null;
}

export default function CompareScreen() {
  const { compare } = useCollections();
  const profile = useProfile();
  const [now] = useState(() => new Date());
  const key = compare.join(',');
  const [result, setResult] = useState<{ key: string; items: RecoItem[] | null } | null>(null);
  const { c } = useTokens();

  useEffect(() => {
    let alive = true;
    fetchRecoItems(key ? key.split(',') : [])
      .then((items) => alive && setResult({ key, items }))
      .catch(() => alive && setResult({ key, items: null }));
    return () => {
      alive = false;
    };
  }, [key]);

  const current = result?.key === key ? result : null;
  if (compare.length === 0) {
    return (
      <View style={styles.state}>
        <AppText variant="headline">비교할 공고가 없어요</AppText>
        <AppText variant="subhead" tone="textSecondary" style={styles.center}>
          공고 상세에서 ‘비교에 담기’를 누르면 최대 3개까지 나란히 볼 수 있어요
        </AppText>
        <Button variant="secondary" compact label="닫기" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }
  if (!current) {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={c.textSecondary} />
      </View>
    );
  }
  if (!current.items) {
    return (
      <View style={styles.state}>
        <AppText variant="headline">공고를 불러오지 못했어요</AppText>
        <AppText variant="subhead" tone="textSecondary" style={styles.center}>
          인터넷 연결을 확인하고 다시 시도해 주세요
        </AppText>
      </View>
    );
  }

  const items = current.items;
  const answers = profile.status === 'ready' ? profile.profile : null;
  const reco = answers ? toRecoProfile(answers) : null;
  const card = (x: RecoItem) => x.card;

  const lines: Line[] = [
    { label: '지역 · 유형', values: items.map((x) => [card(x).region, card(x).houseType].filter(Boolean).join(' · ') || null) },
    {
      label: '보증금',
      values: items.map((x) => range(card(x).deposit, card(x).depositMax, formatWon)),
      best: bestIndex(items.map((x) => card(x).deposit), 'min'),
    },
    {
      label: '월세',
      values: items.map((x) => range(card(x).rent, card(x).rentMax, formatWon)),
      best: bestIndex(items.map((x) => card(x).rent), 'min'),
    },
    {
      label: '분양가',
      values: items.map((x) => range(card(x).sale, card(x).saleMax, formatWon)),
      best: bestIndex(items.map((x) => card(x).sale ?? null), 'min'),
    },
    {
      label: '전용면적',
      values: items.map((x) => range(x.area_min, x.area_max, area)),
      best: bestIndex(items.map((x) => x.area_max), 'max'),
    },
    { label: '공급', values: items.map((x) => (x.supply_count ? `${x.supply_count.toLocaleString('ko-KR')}세대` : null)) },
    { label: '접수 시작', values: items.map((x) => (x.subscription_starts_at ? formatKstDateTime(x.subscription_starts_at) : null)) },
    { label: '접수 마감', values: items.map((x) => (x.subscription_ends_at ? formatKstDateTime(x.subscription_ends_at) : null)) },
    ...(reco ? [{ label: '내 조건', values: items.map((x) => ELIGIBILITY_LABEL[evaluateEligibility(reco, x.eligibility, now).status]) }] : []),
  ].filter((l) => l.values.some((v) => v !== null));

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <View style={styles.row}>
        {items.map((x) => (
          <View key={x.id} style={[styles.col, styles.head, { backgroundColor: c.surface }]}>
            <DdayBadge info={ddayInfo({ startsAt: x.subscription_starts_at, endsAt: x.subscription_ends_at }, now)} />
            <PressableScale
              onPress={() => router.push({ pathname: '/notice/[id]', params: { id: x.id } })}
              accessibilityRole="link"
              accessibilityLabel={`${x.title} 상세 보기`}>
              <AppText variant="headline" numberOfLines={4}>
                {x.title}
              </AppText>
            </PressableScale>
            <AppText variant="caption" tone="textSecondary">
              {card(x).agency}
            </AppText>
            <Button variant="plain" compact label="빼기" onPress={() => toggleCompare(x.id)} accessibilityHint="비교 목록에서 빼요" />
          </View>
        ))}
      </View>

      <View style={[styles.table, { backgroundColor: c.surface }]}>
        {lines.map((l, li) => (
          <View key={l.label} style={[styles.line, li > 0 && { borderTopColor: c.separator, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <AppText variant="footnote" tone="textSecondary">
              {l.label}
            </AppText>
            <View style={styles.row}>
              {l.values.map((v, i) => (
                <AppText
                  key={items[i]!.id}
                  variant="subhead"
                  numeric
                  tone={v === null ? 'textTertiary' : l.best === i ? 'accentText' : 'text'}
                  style={styles.col}
                  accessibilityLabel={`${items[i]!.title} ${l.label} ${v ?? '정보 없음'}${l.best === i ? ', 가장 유리' : ''}`}>
                  {v ?? '–'}
                </AppText>
              ))}
            </View>
          </View>
        ))}
      </View>

      <AppText variant="footnote" tone="textSecondary">
        색이 다른 값이 가장 유리해요 (금액은 가장 낮게, 면적은 가장 넓게). 정확한 조건은 공고문을 확인해 주세요.
      </AppText>
      <Button variant="plain" label="비교 목록 비우기" onPress={clearCompare} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.screenPadding, gap: spacing.lg, paddingBottom: spacing['4xl'] },
  row: { flexDirection: 'row', gap: spacing.sm },
  col: { flex: 1, flexBasis: 0 },
  head: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous' },
  table: { borderRadius: radius.lg, borderCurve: 'continuous', paddingHorizontal: spacing.md },
  line: { gap: spacing.xs, paddingVertical: spacing.md },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: layout.screenPadding },
  center: { textAlign: 'center' },
});
