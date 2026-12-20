// 공고 카드 (DESIGN.md 4절): 상태 점 + D-day / 공고명 2줄 / 지역·유형 / 숫자 2개를 크게. 표·테두리 없이.
// hero: 홈 맨 위 주인공 카드. D-day를 큰 숫자(상태 색)로 보여 준다.
import { ddayInfo, radius, spacing } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { DdayBadge } from './dday-badge';
import { Money, type Price } from './money';
import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { cardShadow, phaseColor, useTokens } from './tokens';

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
  startsAt: string | null;
  endsAt: string | null;
}

export interface NoticeCardProps {
  notice: NoticeCardData;
  now: Date;
  hero?: boolean;
  onPress?: () => void;
}

export function NoticeCard({ notice, now, hero = false, onPress }: NoticeCardProps) {
  const { c, scheme } = useTokens();
  const info = ddayInfo({ startsAt: notice.startsAt, endsAt: notice.endsAt }, now);
  const meta = [notice.region, notice.houseType].filter(Boolean).join(' · ');
  const prices = [
    notice.deposit !== null ? { label: '보증금', min: notice.deposit, max: notice.depositMax } : null,
    notice.rent !== null ? { label: '월세', min: notice.rent, max: notice.rentMax } : null,
    notice.sale != null ? { label: '분양가', min: notice.sale, max: notice.saleMax } : null,
  ].filter((p): p is Price => p !== null);
  const showBigDday = hero && info.days !== null && (info.phase === 'urgent' || info.phase === 'upcoming' || info.phase === 'open');

  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={[notice.title, info.label, info.hint, meta].filter(Boolean).join(', ')}
      style={[styles.card, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }, hero && styles.hero]}>
      <View style={styles.top}>
        <DdayBadge info={info} />
        <View style={[styles.agency, { backgroundColor: c.bg }]}>
          <AppText variant="caption" tone="textSecondary">
            {notice.agency}
          </AppText>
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

      {prices.length > 0 ? (
        <View style={styles.prices}>
          {prices.slice(0, 2).map((p) => (
            <Money key={p.label} {...p} big={hero} />
          ))}
        </View>
      ) : (
        <AppText variant="subhead" tone="textTertiary">
          금액은 공고문에서 확인해 주세요
        </AppText>
      )}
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
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  agency: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  bigDday: { gap: spacing.xs },
  titleBlock: { gap: spacing.xs },
  prices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing['2xl'], rowGap: spacing.md },
});
