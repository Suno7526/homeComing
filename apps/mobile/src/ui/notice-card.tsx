// 공고 카드 (DESIGN.md 4절): 왼쪽 집 그림 + 오른쪽 상태 → 집 이름 → 위치·평수 → 매달 내는 돈 → 보증금. 배경 상자·테두리 없음.
// 찾기·관심·지도 패널이 쓴다. 홈은 더 촘촘한 NoticeRow를 쓴다.
import { areaView, ddayInfo, noticeName, priceText, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { TypeArt } from './home-art';
import { LikeButton, type Like } from './like-button';
import { statusText } from './notice-status';
import { PressableScale } from './pressable-scale';
import { AppText } from './text';

export interface NoticeCardData {
  id?: string;
  title: string;
  /** 짧은 기관 이름: "LH", "SH", "GH" */
  agency: string;
  /** "서울 관악구" */
  region: string | null;
  houseType: string | null;
  /** 그림 위 유형 배지: "행복주택" */
  typeLabel?: string | null;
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
  /** 짧은 말. status(조건이 맞아 보여요)만 액센트 색 */
  tags?: readonly { label: string; kind: 'status' | 'fit' }[];
  onPress?: () => void;
  /** 있으면 오른쪽 위에 관심 하트 */
  like?: Like;
}

export function NoticeCard({ notice, now, tags = [], onPress, like }: NoticeCardProps) {
  const info = ddayInfo({ startsAt: notice.startsAt, endsAt: notice.endsAt }, now);
  const status = statusText(info, notice.startsAt);
  const area = areaView(notice.area, notice.areaMax);
  const name = noticeName(notice.title);
  const meta = [notice.region, area ? `${area.value}평` : notice.houseType].filter(Boolean).join(' · ');
  const price = priceText(notice);
  return (
    <PressableScale
      onPress={onPress}
      // 카드가 하나의 버튼이라 스크린리더는 안쪽 하트에 닿지 못한다 → 사용자 지정 동작으로도 둔다
      accessibilityActions={like ? [{ name: 'like', label: like.on ? '관심에서 빼기' : '관심에 담기' }] : []}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'like' && like?.onToggle()}
      // E2E(.maestro)에서 첫 카드를 고를 때 쓴다
      testID="notice-card"
      accessibilityLabel={[notice.typeLabel, status.text, name, notice.agency, meta, price.main, price.sub, ...tags.map((t) => t.label)].filter(Boolean).join(', ')}
      style={styles.card}>
      <TypeArt notice={notice} style={styles.art} />
      <View style={styles.body}>
        <View style={styles.top}>
          <AppText variant="footnoteBold" tone={status.tone} numeric style={styles.grow}>
            {status.text}
          </AppText>
          {like ? <LikeButton {...like} /> : null}
        </View>
        <AppText variant="cardTitle" numberOfLines={2}>
          {name}
        </AppText>
        {meta ? (
          <AppText variant="label" tone="textSecondary" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
        <AppText variant={price.unknown ? 'label' : 'cardTitle'} tone={price.unknown ? 'textTertiary' : 'text'} numeric style={styles.price}>
          {price.main}
        </AppText>
        {price.sub ? (
          <AppText variant="label" tone="textSecondary" numeric>
            {price.sub}
          </AppText>
        ) : null}
        {tags.map((t) => (
          <AppText key={t.label} variant="footnoteBold" tone={t.kind === 'status' ? 'accentText' : 'textSecondary'}>
            {t.label}
          </AppText>
        ))}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  art: { width: size.art, height: size.art, borderRadius: radius.lg, borderCurve: 'continuous' },
  body: { flex: 1, justifyContent: 'center', gap: spacing.xs / 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: size.marker },
  price: { marginTop: spacing.xs },
  grow: { flex: 1 },
});
