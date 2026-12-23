// 홈의 가로로 넘기는 그림 카드 (DESIGN.md 4절): 큰 집 그림(유형 배지·하트) → 상태 → 이름 → 위치·평수 → 금액.
// 길게 누르면 "관심 없어요". 움직임은 눌림 피드백뿐 (가로 넘기기는 시스템 스크롤).
import { areaView, ddayInfo, noticeName, priceText, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { askDismiss } from './dismiss-sheet';
import { TypeArt } from './home-art';
import { LikeButton } from './like-button';
import type { NoticeRowProps } from './notice-row';
import { statusText } from './notice-status';
import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { useTokens } from './tokens';

export function NoticeTile({ notice, now, note, onPress, like, onDismiss }: Omit<NoticeRowProps, 'showStatus'>) {
  const { c } = useTokens();
  const status = statusText(ddayInfo({ startsAt: notice.startsAt, endsAt: notice.endsAt }, now), notice.startsAt);
  const area = areaView(notice.area, notice.areaMax);
  const name = noticeName(notice.title);
  const meta = [notice.region, area ? `${area.value}평` : null].filter(Boolean).join(' · ') || notice.agency;
  const price = priceText(notice);
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={() => askDismiss(name, onDismiss)}
      accessibilityActions={[
        { name: 'like', label: like.on ? '관심에서 빼기' : '관심에 담기' },
        { name: 'dismiss', label: '관심 없어요' },
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'like') like.onToggle();
        if (e.nativeEvent.actionName === 'dismiss') onDismiss();
      }}
      testID="notice-card"
      accessibilityLabel={[note?.label, notice.typeLabel, name, status.text, meta, price.main, price.sub].filter(Boolean).join(', ')}
      style={[styles.tile, { backgroundColor: c.surface }]}>
      <TypeArt notice={notice} style={styles.art} />
      <View style={[styles.like, { backgroundColor: c.surface }]}>
        <LikeButton {...like} />
      </View>
      <View style={styles.body}>
        <AppText variant="footnoteBold" tone={status.tone} numeric numberOfLines={1}>
          {status.text}
        </AppText>
        <AppText variant="cardTitle" numberOfLines={2}>
          {name}
        </AppText>
        <AppText variant="label" tone="textSecondary" numberOfLines={1}>
          {meta}
        </AppText>
        <View style={styles.price}>
          <AppText variant={price.unknown ? 'label' : 'cardTitle'} tone={price.unknown ? 'textTertiary' : 'text'} numeric numberOfLines={1}>
            {price.main}
          </AppText>
          {price.sub ? (
            <AppText variant="label" tone="textSecondary" numeric numberOfLines={1}>
              {price.sub}
            </AppText>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, width: size.tile, padding: spacing.sm, borderRadius: radius.xl, borderCurve: 'continuous' },
  art: { height: size.tileArt, borderRadius: radius.lg, borderCurve: 'continuous' },
  like: { position: 'absolute', top: spacing.lg, right: spacing.lg, borderRadius: radius.pill },
  body: { flexGrow: 1, gap: spacing.xs / 2, paddingHorizontal: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.sm },
  // 이름이 한 줄이든 두 줄이든 금액은 카드 아래에 맞춘다
  price: { marginTop: 'auto', paddingTop: spacing.sm },
});
