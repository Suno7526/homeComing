// 추천 홈 "나에게 맞는 공고" (DESIGN.md 4절): 큰 제목 + 인사 한 줄 → 가로로 넘기는 주인공 카드 3개 → 컴팩트 목록.
// 프로필이 없으면 온보딩으로 안내한다 (처음 한 번은 자동으로 띄운다). 판정은 참고용 문구를 늘 함께 보여 준다.
import { activityTags, isStrongMatch, RECO_DISCLAIMER, reasonTags, type RankedNotice } from '@homecoming/reco';
import { duration, ease, layout, radius, spacing } from '@homecoming/shared';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, LinearTransition } from 'react-native-reanimated';

import { COLD_START_EVENTS, useBehavior } from '@/data/behavior';
import { chanceTags } from '@/data/chance';
import { dismissNotice, undoDismiss, useCollections } from '@/data/collections';
import { useLikes } from '@/data/likes';
import { useProfile } from '@/data/profile';
import { useRecommendations, type RecoItem } from '@/data/recommend';
import { AppText, Button, DismissedRow, NoticeCard, useTokens } from '@/ui';

/** 주인공 카드 수, 아래 목록 수 */
const HERO = 3;
const LIST = 27;
/** 주인공 카드 최대 폭 (태블릿) */
const HERO_MAX_WIDTH = 420;

const openNotice = (id: string) => router.push({ pathname: '/notice/[id]', params: { id } });

export default function Home() {
  const [now] = useState(() => new Date());
  const profileState = useProfile();
  const profile = profileState.status === 'ready' ? profileState.profile : null;
  const behavior = useBehavior(now);
  const reco = useRecommendations(profile, now, behavior.status === 'ready' ? behavior.prefs : undefined);
  const personalized = behavior.status === 'ready' && behavior.enabled && behavior.eventCount >= COLD_START_EVENTS;
  const { c, reduceMotion } = useTokens();
  const { width } = useWindowDimensions();
  const [refreshing, setRefreshing] = useState(false);

  // 처음 연 기기는 온보딩을 한 번 띄운다 (건너뛰면 다시 묻지 않는다)
  const asked = useRef(false);
  const needsOnboarding = profileState.status === 'ready' && !profileState.onboarded && !profileState.profile;
  useEffect(() => {
    if (needsOnboarding && !asked.current) {
      asked.current = true;
      router.push('/onboarding');
    }
  }, [needsOnboarding]);

  // "관심 없어요"로 숨긴 공고는 뺀다. 이번에 숨긴 것만 그 자리에 "되돌리기" 줄로 남긴다 (새로고침하면 사라짐)
  const { dismissed } = useCollections();
  const likes = useLikes();
  const [justHidden, setJustHidden] = useState<ReadonlySet<string>>(() => new Set());
  const hidden = new Set(dismissed);
  const all = reco.status === 'ready' ? reco.ranked : [];
  const ranked = all.filter((r) => !hidden.has(r.notice.id));
  const shown = all.filter((r) => !hidden.has(r.notice.id) || justHidden.has(r.notice.id));
  const heroes = shown.slice(0, HERO);
  const rest = shown.slice(HERO, HERO + LIST);
  const hide = (id: string) => {
    dismissNotice(id);
    setJustHidden((s) => new Set(s).add(id));
  };
  const undo = (id: string) => {
    undoDismiss(id);
    setJustHidden((s) => new Set([...s].filter((x) => x !== id)));
  };
  // 목록 카드가 줄로 바뀌면 아래 카드가 부드럽게 올라온다 (모션 줄이기에서는 바로)
  const listLayout = reduceMotion ? undefined : LinearTransition.duration(duration.medium).easing(Easing.bezier(...ease.out));
  // 다음 카드가 조금 보이게 (넘길 수 있다는 신호)
  const cardWidth = Math.min(width - layout.screenPadding * 2 - spacing['3xl'], HERO_MAX_WIDTH);

  const refresh = () => {
    setRefreshing(true);
    setJustHidden(new Set());
    reco.reload();
    behavior.reload();
    profileState.reload();
    setTimeout(() => setRefreshing(false), 600);
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.textSecondary} />}>
      {profile ? null : <Intro />}

      {reco.status === 'loading' || profileState.status === 'loading' ? (
        <View style={styles.state}>
          <ActivityIndicator color={c.textSecondary} />
        </View>
      ) : reco.status === 'error' ? (
        <View style={styles.state}>
          <AppText variant="headline">추천을 불러오지 못했어요</AppText>
          <AppText variant="subhead" tone="textSecondary" style={styles.center}>
            인터넷 연결을 확인하고 다시 시도해 주세요
          </AppText>
          <Button variant="secondary" compact label="다시 시도" onPress={reco.reload} />
        </View>
      ) : shown.length === 0 ? (
        <View style={styles.state}>
          <AppText variant="headline">지금은 맞는 공고가 없어요</AppText>
          <AppText variant="subhead" tone="textSecondary" style={styles.center}>
            새 공고가 올라오면 여기에 먼저 보여 드릴게요
          </AppText>
          <Button variant="secondary" compact label="전체 공고 보기" onPress={() => router.navigate('/(tabs)/(notices)')} />
        </View>
      ) : (
        <>
          <AppText variant="title3" accessibilityRole="header" style={styles.greeting}>
            {greeting(ranked, !!profile)}
          </AppText>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + spacing.md}
            decelerationRate="fast"
            style={styles.bleed}
            contentContainerStyle={styles.heroes}>
            {heroes.map((r) => (
              <View key={r.notice.id} style={{ width: cardWidth }}>
                {hidden.has(r.notice.id) ? (
                  <DismissedRow fill onUndo={() => undo(r.notice.id)} />
                ) : (
                  <NoticeCard
                    notice={r.notice.card}
                    now={now}
                    hero
                    highlight={!!profile && isStrongMatch(r)}
                    tags={[...(profile ? reasonTags(r) : activityTags(r)), ...chanceTags(r.notice.card, profile, now)]}
                    onPress={() => openNotice(r.notice.id)}
                    like={likes(r.notice.id)}
                    onDismiss={() => hide(r.notice.id)}
                  />
                )}
              </View>
            ))}
          </ScrollView>

          {rest.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="title2" accessibilityRole="header">
                {profile ? '이런 공고도 있어요' : '마감이 가까운 공고'}
              </AppText>
              {rest.map((r) => (
                <Animated.View key={r.notice.id} layout={listLayout}>
                  {hidden.has(r.notice.id) ? (
                    <DismissedRow onUndo={() => undo(r.notice.id)} />
                  ) : (
                    <NoticeCard
                      notice={r.notice.card}
                      now={now}
                      highlight={!!profile && isStrongMatch(r)}
                      tags={[...(profile ? reasonTags(r, 2) : activityTags(r)), ...chanceTags(r.notice.card, profile, now)]}
                      onPress={() => openNotice(r.notice.id)}
                    like={likes(r.notice.id)}
                      onDismiss={() => hide(r.notice.id)}
                    />
                  )}
                </Animated.View>
              ))}
              <Button variant="plain" label="전체 공고 보기" onPress={() => router.navigate('/(tabs)/(notices)')} />
            </View>
          ) : null}

          <AppText variant="footnote" tone="textTertiary" style={styles.disclaimer}>
            {personalized ? `최근 활동을 반영한 순서예요. 내 정보에서 끌 수 있어요.\n${RECO_DISCLAIMER}` : RECO_DISCLAIMER}
          </AppText>
        </>
      )}
    </ScrollView>
  );
}

function greeting(ranked: readonly RankedNotice<RecoItem>[], hasProfile: boolean): string {
  if (!hasProfile) return '지금 신청할 수 있는 공고예요';
  const eligible = ranked.filter((r) => r.eligibility.status === 'eligible').length;
  if (eligible > 0) return `신청할 수 있어 보이는 공고가 ${eligible}개 있어요`;
  return `조건을 확인해 볼 공고가 ${ranked.length}개 있어요`;
}

function Intro() {
  const { c } = useTokens();
  return (
    <View style={[styles.intro, { backgroundColor: c.accentSoft }]}>
      <AppText variant="title2">나에게 맞는 공고만 골라 드려요</AppText>
      <AppText variant="subhead" tone="textSecondary">
        질문 12개, 1분이면 끝나요. 소득·자산은 대략적인 구간만 물어봐요.
      </AppText>
      <Button label="내 조건 알려 주기" onPress={() => router.push('/onboarding')} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm, paddingBottom: spacing['4xl'], gap: spacing.xl },
  greeting: { marginTop: spacing.xs },
  // 가로 스크롤은 밖으로 나온 테두리·그림자를 자른다 → 위아래 여백을 안쪽에 두고, 그만큼 바깥 간격을 줄인다
  bleed: { marginHorizontal: -layout.screenPadding, marginTop: -spacing.lg, marginBottom: -spacing['3xl'], flexGrow: 0 },
  heroes: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.lg, paddingBottom: spacing['3xl'], gap: spacing.md },
  section: { gap: spacing.md, marginTop: spacing.lg },
  intro: { padding: spacing['2xl'], borderRadius: radius.xl, borderCurve: 'continuous', gap: spacing.md },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing['4xl'] },
  center: { textAlign: 'center' },
  disclaimer: { textAlign: 'center', marginTop: spacing.lg },
});
