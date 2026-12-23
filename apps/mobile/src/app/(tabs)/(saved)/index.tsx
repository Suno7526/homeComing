// 관심 탭 (M8): [관심 · 최근 본] 전환 + 비교 바 + 카드 목록. 헤더 오른쪽 캘린더 → 일정 캘린더.
// 전환 칩은 자주 누르므로 애니메이션 없음. 비교 바는 비교할 공고가 있을 때만 위에 붙는다.
import { layout, radius, spacing } from '@homecoming/shared';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { chanceTags } from '@/data/chance';
import { clearRecent, COMPARE_MAX, useCards, useCollections } from '@/data/collections';
import { fitProps, useFits } from '@/data/eligibility';
import { useLikes } from '@/data/likes';
import { useProfile } from '@/data/profile';
import { AppText, Button, Chip, HeaderButton, NoticeCard, PressableScale, useTokens } from '@/ui';

type Mode = 'bookmarks' | 'recent';

const openNotice = (id: string) => router.push({ pathname: '/notice/[id]', params: { id } });

export default function SavedScreen() {
  const [now] = useState(() => new Date());
  const [mode, setMode] = useState<Mode>('bookmarks');
  const col = useCollections();
  const ids = mode === 'bookmarks' ? col.bookmarks : col.recent;
  const cards = useCards(ids);
  const profileState = useProfile();
  const profile = profileState.status === 'ready' ? profileState.profile : null;
  const fits = useFits(cards.items, profile, now);
  const likes = useLikes();
  const { c } = useTokens();

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          headerRight: () => <HeaderButton pill icon="calendar" label="일정 보기" onPress={() => router.push('/calendar')} />,
        }}
      />
      <View style={styles.modes}>
        <Chip label="관심" count={col.bookmarks.length} selected={mode === 'bookmarks'} onPress={() => setMode('bookmarks')} />
        <Chip label="최근 본" count={col.recent.length} selected={mode === 'recent'} onPress={() => setMode('recent')} />
      </View>

      {col.compare.length > 0 ? (
        <PressableScale
          onPress={() => router.push('/compare')}
          accessibilityRole="button"
          accessibilityLabel={`비교할 공고 ${col.compare.length}개, 비교하기`}
          style={[styles.compare, { backgroundColor: c.accentSoft }]}>
          <View style={styles.grow}>
            <AppText variant="headline" tone="accentText">
              {`비교할 공고 ${col.compare.length}/${COMPARE_MAX}`}
            </AppText>
            <AppText variant="footnote" tone="textSecondary">
              금액·면적·일정을 나란히 볼 수 있어요
            </AppText>
          </View>
          <AppText variant="headline" tone="accentText">
            비교하기
          </AppText>
        </PressableScale>
      ) : null}

      {col.status !== 'ready' || (ids.length > 0 && cards.status === 'loading') ? (
        <View style={styles.state}>
          <ActivityIndicator color={c.textSecondary} />
        </View>
      ) : ids.length === 0 ? (
        <View style={styles.state}>
          <AppText variant="headline">{mode === 'bookmarks' ? '아직 관심 공고가 없어요' : '아직 본 공고가 없어요'}</AppText>
          <AppText variant="subhead" tone="textSecondary" style={styles.center}>
            {mode === 'bookmarks' ? '공고의 하트를 누르면 여기에 모여요' : '공고를 열어 보면 여기에 차례로 남아요'}
          </AppText>
          <Button variant="secondary" compact label="공고 둘러보기" onPress={() => router.navigate('/(tabs)/(notices)')} />
        </View>
      ) : cards.status === 'error' ? (
        <View style={styles.state}>
          <AppText variant="headline">공고를 불러오지 못했어요</AppText>
          <AppText variant="subhead" tone="textSecondary" style={styles.center}>
            인터넷 연결을 확인하고 다시 시도해 주세요
          </AppText>
        </View>
      ) : (
        <View style={styles.list}>
          {cards.items.map((n) => {
            const { match, tags } = fitProps(fits.get(n.id));
            return <NoticeCard key={n.id} notice={n} now={now} match={match} tags={[...tags, ...chanceTags(n, profile, now)]} like={likes(n.id)} onPress={() => openNotice(n.id)} />;
          })}
          {mode === 'recent' ? <Button variant="plain" label="최근 본 기록 지우기" onPress={clearRecent} /> : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm, paddingBottom: spacing['4xl'], gap: spacing.lg },
  modes: { flexDirection: 'row', gap: spacing.sm },
  compare: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  grow: { flex: 1, gap: spacing.xs / 2 },
  list: { gap: spacing['2xl'] },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing['4xl'] },
  center: { textAlign: 'center' },
});
