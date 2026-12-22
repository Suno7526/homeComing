// 공고 목록 (M5b): 필터 칩(상태·임대/분양·지역) + 정렬(마감 임박순/최신순) + 카드 목록. 마감된 공고는 뺀다.
// 칩·정렬 전환은 하루에도 수없이 누르므로 애니메이션 없음. 카드 누름은 PressableScale(0.97)만.
import { layout, spacing } from '@homecoming/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { chanceTags } from '@/data/chance';
import { useNoticeList, type CategoryFilter, type NoticeQuery, type SortKey, type StatusFilter } from '@/data/notices';
import { useProfile } from '@/data/profile';
import { AppText, Button, Chip, NoticeCard, useTokens } from '@/ui';

const STATUS: { key: Exclude<StatusFilter, null>; label: string }[] = [
  { key: 'open', label: '접수 중' },
  { key: 'upcoming', label: '접수 예정' },
];
const CATEGORY: { key: Exclude<CategoryFilter, null>; label: string }[] = [
  { key: 'rent', label: '임대' },
  { key: 'sale', label: '분양' },
];
const REGIONS = ['서울', '경기', '인천', '부산', '대구', '대전', '광주·전남', '경남', '충북', '전북', '강원'];
const SORT_LABEL: Record<SortKey, string> = { deadline: '마감 임박순', latest: '새로 올라온 순' };

export default function NoticeListScreen() {
  const { c } = useTokens();
  const [now] = useState(() => new Date());
  const [query, setQuery] = useState<NoticeQuery>({ status: null, category: null, regions: [], sort: 'deadline' });
  const list = useNoticeList(query, now);
  const profileState = useProfile();
  const profile = profileState.status === 'ready' ? profileState.profile : null;

  const toggleRegion = (r: string) =>
    setQuery((q) => ({ ...q, regions: q.regions.includes(r) ? q.regions.filter((x) => x !== r) : [...q.regions, r] }));
  const filtered = query.status !== null || query.category !== null || query.regions.length > 0;

  const header = (
    <View style={styles.header}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {STATUS.map((s) => (
          <Chip
            key={s.key}
            label={s.label}
            selected={query.status === s.key}
            onPress={() => setQuery((q) => ({ ...q, status: q.status === s.key ? null : s.key }))}
          />
        ))}
        <View style={[styles.divider, { backgroundColor: c.separator }]} />
        {CATEGORY.map((s) => (
          <Chip
            key={s.key}
            label={s.label}
            selected={query.category === s.key}
            onPress={() => setQuery((q) => ({ ...q, category: q.category === s.key ? null : s.key }))}
          />
        ))}
        <View style={[styles.divider, { backgroundColor: c.separator }]} />
        {REGIONS.map((r) => (
          <Chip key={r} label={r} selected={query.regions.includes(r)} onPress={() => toggleRegion(r)} />
        ))}
      </ScrollView>
      <View style={styles.summary}>
        <AppText variant="footnote" tone="textSecondary" numeric accessibilityLiveRegion="polite">
          {list.total === null ? ' ' : `공고 ${list.total.toLocaleString('ko-KR')}개`}
        </AppText>
        <Button
          variant="plain"
          compact
          icon="arrow.up.arrow.down"
          label={SORT_LABEL[query.sort]}
          accessibilityHint="정렬 순서를 바꿔요"
          onPress={() => setQuery((q) => ({ ...q, sort: q.sort === 'deadline' ? 'latest' : 'deadline' }))}
        />
      </View>
    </View>
  );

  const empty =
    list.status === 'loading' ? (
      <View style={styles.state}>
        <ActivityIndicator color={c.textSecondary} />
      </View>
    ) : list.status === 'error' ? (
      <View style={styles.state}>
        <AppText variant="headline">공고를 불러오지 못했어요</AppText>
        <AppText variant="subhead" tone="textSecondary" style={styles.center}>
          인터넷 연결을 확인하고 다시 시도해 주세요
        </AppText>
        <Button variant="secondary" compact label="다시 시도" onPress={list.retry} />
      </View>
    ) : (
      <View style={styles.state}>
        <AppText variant="headline">{filtered ? '조건에 맞는 공고가 없어요' : '지금 열린 공고가 없어요'}</AppText>
        <AppText variant="subhead" tone="textSecondary" style={styles.center}>
          {filtered ? '필터를 줄이면 더 많은 공고를 볼 수 있어요' : '새 공고가 올라오면 여기에 보여 드릴게요'}
        </AppText>
        {filtered ? (
          <Button
            variant="secondary"
            compact
            label="필터 모두 지우기"
            onPress={() => setQuery((q) => ({ ...q, status: null, category: null, regions: [] }))}
          />
        ) : null}
      </View>
    );

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      data={list.status === 'ready' ? list.items : []}
      keyExtractor={(n) => n.id}
      renderItem={({ item }) => <NoticeCard notice={item} now={now} tags={chanceTags(item, profile, now)} onPress={() => router.push({ pathname: '/notice/[id]', params: { id: item.id } })} />}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ItemSeparatorComponent={Separator}
      contentContainerStyle={styles.content}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.6}
      refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={list.refresh} tintColor={c.textSecondary} />}
    />
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.screenPadding, paddingBottom: spacing['4xl'] },
  header: { gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  bleed: { marginHorizontal: -layout.screenPadding },
  chips: { gap: spacing.sm, paddingHorizontal: layout.screenPadding, alignItems: 'center' },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginVertical: spacing.sm, marginHorizontal: spacing.xs },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  separator: { height: spacing.md },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing['4xl'] },
  center: { textAlign: 'center' },
});
