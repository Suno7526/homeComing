// 공고 목록 (M5b): 드롭다운 필터(접수·임대/분양·주택 유형·지역·보증금) + 정렬 드롭다운 + 카드 목록. 마감된 공고는 뺀다.
// 고른 값은 바로 목록에 반영한다. 카드 누름은 PressableScale(0.97)만.
import { HOME_TYPES, layout, REGION_OPTIONS, spacing } from '@homecoming/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { chanceTags } from '@/data/chance';
import { useLikes } from '@/data/likes';
import { useNoticeList, type CategoryFilter, type NoticeQuery, type SortKey, type StatusFilter } from '@/data/notices';
import { useProfile } from '@/data/profile';
import { AppText, Button, Dropdown, NoticeCard, useTokens } from '@/ui';

const STATUS: { key: Exclude<StatusFilter, null>; label: string }[] = [
  { key: 'open', label: '접수 중' },
  { key: 'upcoming', label: '접수 예정' },
];
const CATEGORY: { key: Exclude<CategoryFilter, null>; label: string }[] = [
  { key: 'rent', label: '임대' },
  { key: 'sale', label: '분양' },
];
const REGIONS = REGION_OPTIONS.map((r) => ({ key: r, label: r }));
const DEPOSITS = [
  { key: '30000000', label: '3,000만 원 이하' },
  { key: '50000000', label: '5,000만 원 이하' },
  { key: '100000000', label: '1억 원 이하' },
  { key: '200000000', label: '2억 원 이하' },
  { key: '300000000', label: '3억 원 이하' },
];
const SORT: { key: SortKey; label: string }[] = [
  { key: 'deadline', label: '마감 임박순' },
  { key: 'latest', label: '새로 올라온 순' },
];
const NO_FILTER = { status: null, category: null, regions: [], types: [], depositMax: null } satisfies Partial<NoticeQuery>;

export default function NoticeListScreen() {
  const { c } = useTokens();
  const [now] = useState(() => new Date());
  const [query, setQuery] = useState<NoticeQuery>({ ...NO_FILTER, sort: 'deadline' });
  const list = useNoticeList(query, now);
  const profileState = useProfile();
  const profile = profileState.status === 'ready' ? profileState.profile : null;

  const likes = useLikes();
  const set = (patch: Partial<NoticeQuery>) => setQuery((q) => ({ ...q, ...patch }));
  const filtered =
    query.status !== null || query.category !== null || query.regions.length > 0 || query.types.length > 0 || query.depositMax !== null;

  const header = (
    <View style={styles.header}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        <Dropdown name="접수" options={STATUS} selected={query.status ? [query.status] : []} onChange={([k]) => set({ status: k ?? null })} />
        <Dropdown name="지역" multiple options={REGIONS} selected={REGION_OPTIONS.filter((r) => query.regions.includes(r))} onChange={(regions) => set({ regions })} />
        <Dropdown name="주택 유형" multiple options={HOME_TYPES} selected={query.types} onChange={(types) => set({ types })} />
        <Dropdown
          name="보증금"
          options={DEPOSITS}
          selected={query.depositMax === null ? [] : [String(query.depositMax)]}
          onChange={([k]) => set({ depositMax: k ? Number(k) : null })}
          note="금액이 공고문에만 있는 공고는 빠져요"
        />
        <Dropdown name="임대·분양" options={CATEGORY} selected={query.category ? [query.category] : []} onChange={([k]) => set({ category: k ?? null })} />
        {filtered ? <Button variant="plain" compact label="초기화" onPress={() => set(NO_FILTER)} /> : null}
      </ScrollView>
      <View style={styles.summary}>
        <AppText variant="footnote" tone="textSecondary" numeric accessibilityLiveRegion="polite">
          {list.total === null ? ' ' : `공고 ${list.total.toLocaleString('ko-KR')}개`}
        </AppText>
        <Dropdown name="정렬" icon="arrow.up.arrow.down" clearable={false} options={SORT} selected={[query.sort]} onChange={([k]) => k && set({ sort: k })} />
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
            onPress={() => set(NO_FILTER)}
          />
        ) : null}
      </View>
    );

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      data={list.status === 'ready' ? list.items : []}
      keyExtractor={(n) => n.id}
      renderItem={({ item }) => <NoticeCard notice={item} now={now} tags={chanceTags(item, profile, now)} like={likes(item.id)} onPress={() => router.push({ pathname: '/notice/[id]', params: { id: item.id } })} />}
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
  // 초기화 버튼이 생겨도 줄 높이가 그대로이게 최소 높이를 둔다
  chips: { minHeight: layout.minTouch, gap: spacing.sm, paddingHorizontal: layout.screenPadding, alignItems: 'center' },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  separator: { height: spacing.md },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing['4xl'] },
  center: { textAlign: 'center' },
});
