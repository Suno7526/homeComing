// 홈의 한 줄 공고 (DESIGN.md 4절): 작은 집 그림 + 이름·조건 + 오른쪽 끝에 월세·보증금. 금액을 세로로 훑어 비교한다.
// 길게 누르면 "관심 없어요". 스크린리더에는 관심·숨기기를 사용자 지정 동작으로 준다.
import { areaView, ddayInfo, layout, noticeName, priceColumn, radius, size, spacing } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { askDismiss } from './dismiss-sheet';
import { TypeArt } from './home-art';
import type { Like } from './like-button';
import type { NoticeCardData } from './notice-card';
import { statusText } from './notice-status';
import { PressableScale } from './pressable-scale';
import { AppText } from './text';

export interface NoticeRowProps {
  notice: NoticeCardData;
  now: Date;
  /** 두 번째 줄 앞에 접수 상태를 붙인다 (날짜로 묶인 목록에서는 뺀다) */
  showStatus?: boolean;
  /** 한 마디. status("나와 잘 맞아요")만 액센트 색 */
  note?: { label: string; kind: 'status' | 'fit' } | null;
  onPress: () => void;
  like: Like;
  onDismiss: () => void;
}

export function NoticeRow({ notice, now, showStatus = false, note, onPress, like, onDismiss }: NoticeRowProps) {
  const info = ddayInfo({ startsAt: notice.startsAt, endsAt: notice.endsAt }, now);
  const status = statusText(info, notice.startsAt);
  const area = areaView(notice.area, notice.areaMax);
  const name = noticeName(notice.title);
  const meta = [notice.region, area ? `${area.value}평` : null].filter(Boolean).join(' · ') || notice.agency;
  const price = priceColumn(notice);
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
      style={styles.row}>
      <TypeArt notice={notice} style={styles.art} />
      <View style={styles.main}>
        <AppText variant="rowTitle" numberOfLines={2}>
          {name}
        </AppText>
        <AppText variant="label" tone="textSecondary" numberOfLines={1}>
          {meta}
        </AppText>
        {showStatus ? (
          <AppText variant="footnoteBold" tone={status.tone} numeric>
            {status.text}
          </AppText>
        ) : null}
        {note ? (
          <AppText variant={note.kind === 'status' ? 'footnoteBold' : 'footnote'} tone={note.kind === 'status' ? 'accentText' : 'textSecondary'} numberOfLines={1}>
            {note.label}
          </AppText>
        ) : null}
      </View>
      <View style={styles.money}>
        <AppText variant={price.unknown ? 'label' : 'cardTitle'} tone={price.unknown ? 'textTertiary' : 'text'} numeric style={styles.right}>
          {price.unknown ? '공고문 확인' : price.main}
        </AppText>
        {price.sub ? (
          <AppText variant="label" tone="textSecondary" numeric style={styles.right}>
            {price.sub}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: layout.minTouch, paddingVertical: spacing.md },
  art: { width: size.thumb, height: size.thumb, borderRadius: radius.lg, borderCurve: 'continuous' },
  main: { flex: 1, gap: spacing.xs / 2 },
  // 금액 칸이 이름을 밀어내지 않게 폭의 절반까지만
  money: { flexShrink: 0, maxWidth: '46%', gap: spacing.xs / 2 },
  right: { textAlign: 'right' },
});
