// 공고 카드 (DESIGN.md 4절): 왼쪽 집 그림 + 오른쪽 상태 → 집 이름 → 위치·평수 → 매달 내는 돈 → 보증금. 배경 상자·테두리 없음.
// 찾기·관심·지도 패널과 홈의 "나와 잘 맞는 집"이 쓴다. 홈의 나머지는 더 촘촘한 NoticeRow를 쓴다.
import { areaView, ddayInfo, noticeName, priceText, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { askDismiss } from './dismiss-sheet';
import { TypeArt } from './home-art';
import { LikeButton, type Like } from './like-button';
import { MATCH_LABEL, MatchBadge } from './match-badge';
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
  /** 나와 잘 맞는 공고면 표시와 이유 */
  match?: { reasons: readonly string[] } | null;
  onPress?: () => void;
  /** 있으면 길게 눌러 "관심 없어요" */
  onDismiss?: () => void;
  /** 있으면 오른쪽 위에 관심 하트 */
  like?: Like;
}

export function NoticeCard({ notice, now, tags = [], match, onPress, onDismiss, like }: NoticeCardProps) {
  const info = ddayInfo({ startsAt: notice.startsAt, endsAt: notice.endsAt }, now);
  const status = statusText(info, notice.startsAt);
  const area = areaView(notice.area, notice.areaMax);
  const name = noticeName(notice.title);
  const meta = [notice.region, area ? `${area.value}평` : notice.houseType].filter(Boolean).join(' · ');
  const price = priceText(notice);
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onDismiss ? () => askDismiss(name, onDismiss) : undefined}
      // 카드가 하나의 버튼이라 스크린리더는 안쪽 하트에 닿지 못한다 → 사용자 지정 동작으로도 둔다
      accessibilityActions={[
        ...(like ? [{ name: 'like', label: like.on ? '관심에서 빼기' : '관심에 담기' }] : []),
        ...(onDismiss ? [{ name: 'dismiss', label: '관심 없어요' }] : []),
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'like') like?.onToggle();
        if (e.nativeEvent.actionName === 'dismiss') onDismiss?.();
      }}
      // E2E(.maestro)에서 첫 카드를 고를 때 쓴다
      testID="notice-card"
      accessibilityLabel={[match ? MATCH_LABEL : null, ...(match?.reasons ?? []), notice.typeLabel, status.text, name, notice.agency, meta, price.main, price.sub, ...tags.map((t) => t.label)].filter(Boolean).join(', ')}
      style={styles.card}>
      <View>
        <TypeArt notice={notice} style={styles.art} />
        {match ? <MatchBadge style={styles.match} /> : null}
      </View>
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
        {match?.reasons.length ? (
          <AppText variant="footnoteBold" tone="accentText">
            {match.reasons.join(' · ')}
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
  match: { position: 'absolute', top: spacing.xs, left: spacing.xs },
  body: { flex: 1, justifyContent: 'center', gap: spacing.xs / 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: size.marker },
  price: { marginTop: spacing.xs },
  grow: { flex: 1 },
});
