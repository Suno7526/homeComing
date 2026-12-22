// 공고 카드 (DESIGN.md 4절): 상태 점 + D-day / 공고명 2줄 / 지역·유형 / 숫자 2개를 크게. 표·테두리 없이.
// hero: 홈 맨 위 주인공 카드. D-day를 큰 숫자(상태 색)로 보여 준다.
// highlight: 정말 잘 맞는 공고. 액센트 연한 바탕 + 액센트 테두리 + '나와 잘 맞아요' 배지로 먼저 눈에 띄게.
// tags: 추천 이유 ("조건이 맞아 보여요", "관악구"). 자격 상태 태그만 액센트 칩, 나머지는 조용하게.
import { areaView, ddayInfo, radius, size, spacing } from '@homecoming/shared';
import * as Haptics from 'expo-haptics';
import { ActionSheetIOS, Alert, Platform, StyleSheet, View } from 'react-native';

import { DdayBadge } from './dday-badge';
import { Icon } from './icon';
import { LikeButton, type Like } from './like-button';
import { Money, Stat, type Price } from './money';
import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { cardShadow, phaseColor, textStyle, useTokens } from './tokens';

export interface NoticeCardData {
  title: string;
  /** 짧은 기관 이름: "LH", "SH", "GH" */
  agency: string;
  /** "서울 관악구" */
  region: string | null;
  houseType: string | null;
  /** 원. 주택형마다 다르면 최소~최대 (최대가 없으면 하나만 보여 준다) */
  deposit: number | null;
  depositMax?: number | null;
  rent: number | null;
  rentMax?: number | null;
  sale?: number | null;
  saleMax?: number | null;
  /** 전용면적 ㎡. 주택형마다 다르면 최소~최대 */
  area?: number | null;
  areaMax?: number | null;
  startsAt: string | null;
  endsAt: string | null;
}

export interface NoticeCardProps {
  notice: NoticeCardData;
  now: Date;
  hero?: boolean;
  /** 정말 잘 맞는 공고: 색을 달리해 눈에 띄게 */
  highlight?: boolean;
  tags?: readonly { label: string; kind: 'status' | 'fit' }[];
  onPress?: () => void;
  /** 있으면 오른쪽 위에 관심 하트 */
  like?: Like;
  /** 있으면 길게 눌러 "관심 없어요"(추천에서 숨기기). 스크린리더에는 사용자 지정 동작으로 */
  onDismiss?: () => void;
}

/** 길게 눌렀을 때 묻는 시트. iOS는 액션 시트, Android는 대화상자, 웹은 확인 창 */
function askDismiss(title: string, onDismiss: () => void) {
  void Haptics.selectionAsync();
  const label = '관심 없어요';
  const hint = '추천에서 숨기고, 비슷한 공고는 덜 보여 드려요';
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, message: hint, options: [label, '취소'], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (i) => i === 0 && onDismiss(),
    );
  } else if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${label}\n${hint}`)) onDismiss();
  } else {
    Alert.alert(label, hint, [
      { text: '취소', style: 'cancel' },
      { text: label, style: 'destructive', onPress: onDismiss },
    ]);
  }
}

export function NoticeCard({ notice, now, hero = false, highlight = false, tags, onPress, like, onDismiss }: NoticeCardProps) {
  const { c, scheme } = useTokens();
  // 카드가 하나의 버튼이라 스크린리더는 안쪽 하트에 닿지 못한다 → 사용자 지정 동작으로도 둔다
  const actions = [
    ...(like ? [{ name: 'like', label: like.on ? '관심에서 빼기' : '관심에 담기' }] : []),
    ...(onDismiss ? [{ name: 'dismiss', label: '관심 없어요' }] : []),
  ];
  const info = ddayInfo({ startsAt: notice.startsAt, endsAt: notice.endsAt }, now);
  const meta = [notice.region, notice.houseType].filter(Boolean).join(' · ');
  const prices = [
    notice.deposit !== null ? { label: '보증금', min: notice.deposit, max: notice.depositMax } : null,
    notice.rent !== null ? { label: '월세', min: notice.rent, max: notice.rentMax } : null,
    notice.sale != null ? { label: '분양가', min: notice.sale, max: notice.saleMax } : null,
  ].filter((p): p is Price => p !== null);
  const area = areaView(notice.area, notice.areaMax);
  const showBigDday = hero && info.days !== null && (info.phase === 'urgent' || info.phase === 'upcoming' || info.phase === 'open');

  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onDismiss ? () => askDismiss(notice.title, onDismiss) : undefined}
      accessibilityActions={actions}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'like') like?.onToggle();
        if (e.nativeEvent.actionName === 'dismiss') onDismiss?.();
      }}
      // E2E(.maestro)에서 첫 카드를 고를 때 쓴다
      testID="notice-card"
      accessibilityLabel={[highlight ? '나와 잘 맞는 공고' : null, notice.title, info.label, info.hint, meta, area ? `${area.label}, ${area.value}평` : null, ...(tags ?? []).map((t) => t.label)].filter(Boolean).join(', ')}
      style={[
        styles.card,
        highlight
          ? { backgroundColor: c.accentSoft, boxShadow: [`0 0 0 ${size.rail}px ${c.accent}`, cardShadow(scheme)].filter(Boolean).join(', ') }
          : { backgroundColor: c.surface, boxShadow: cardShadow(scheme) },
        hero && styles.hero,
      ]}>
      <View style={styles.top}>
        <View style={styles.topLeft}>
          <DdayBadge info={info} />
          {highlight ? (
            <View style={[styles.match, { backgroundColor: c.accent }]}>
              <Icon name="sparkles" size={textStyle('caption').fontSize} tintColor={c.onAccent} />
              <AppText variant="caption" tone="onAccent">
                나와 잘 맞아요
              </AppText>
            </View>
          ) : null}
        </View>
        <View style={styles.topRight}>
          <View style={[styles.agency, { backgroundColor: c.bg }]}>
            <AppText variant="caption" tone="textSecondary">
              {notice.agency}
            </AppText>
          </View>
          {like ? <LikeButton {...like} /> : null}
        </View>
      </View>

      {showBigDday ? (
        <View style={styles.bigDday}>
          <AppText variant="numeral" tone={phaseColor[info.phase]} numeric>
            {info.days === 0 ? '오늘' : `D-${info.days}`}
          </AppText>
          <AppText variant="subhead" tone="textSecondary">
            {info.hint}
          </AppText>
        </View>
      ) : null}

      <View style={styles.titleBlock}>
        <AppText variant={hero ? 'title2' : 'title3'} numberOfLines={2}>
          {notice.title}
        </AppText>
        {meta ? (
          <AppText variant="subhead" tone="textSecondary" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
      </View>

      {prices.length > 0 || area ? (
        <View style={styles.prices}>
          {prices.slice(0, 2).map((p) => (
            <Money key={p.label} {...p} big={hero} />
          ))}
          {area ? <Stat {...area} big={hero} /> : null}
        </View>
      ) : null}
      {prices.length > 0 ? null : (
        <AppText variant="subhead" tone="textTertiary">
          금액은 공고문에서 확인해 주세요
        </AppText>
      )}

      {tags && tags.length > 0 ? (
        <View style={styles.tags}>
          {tags.map((t) => (
            <View key={t.label} style={[styles.tag, { backgroundColor: t.kind === 'status' ? c.accentSoft : c.bg }]}>
              <AppText variant="footnote" tone={t.kind === 'status' ? 'accentText' : 'textSecondary'}>
                {t.label}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.xl,
    gap: spacing.lg,
  },
  hero: { padding: spacing['2xl'], gap: spacing.xl, borderRadius: radius.xl },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  match: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  agency: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  bigDday: { gap: spacing.xs },
  titleBlock: { gap: spacing.xs },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill, borderCurve: 'continuous' },
  prices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing['2xl'], rowGap: spacing.md },
});
