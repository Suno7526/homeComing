// 홈 (DESIGN.md 4절): 내 조건 → 나와 잘 맞는 집(머리 영역에 걸친 목록) → 곧 마감(날짜 줄 + 고른 날) → 옆으로 넘기는 그림 카드 → 곧 열리는 집.
// 날짜를 누르면 바로 아래 목록이 그날 마감하는 집으로 바뀐다 (자주 누르는 토글이라 움직임 없음).
// 프로필이 없으면 온보딩으로 안내한다 (처음 한 번은 자동으로 띄운다). 판정은 참고용 문구를 늘 함께 보여 준다.
import { isStrongMatch, RECO_DISCLAIMER, type RankedNotice } from '@homecoming/reco';
import { closingDays, ddayInfo, duration, ease, HOUSEHOLD_OPTIONS, kstDay, layout, ONBOARDING_STEPS, optionLabel, radius, size, spacing, type ProfileAnswers } from '@homecoming/shared';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLD_START_EVENTS, useBehavior } from '@/data/behavior';
import { dismissNotice, undoDismiss, useCollections } from '@/data/collections';
import { fitProps, toFit } from '@/data/eligibility';
import { useLikes } from '@/data/likes';
import { useProfile } from '@/data/profile';
import { useRecommendations, type RecoItem } from '@/data/recommend';
import { AppText, Button, DismissedRow, Icon, NoticeCard, NoticeRow, NoticeTile, PressableScale, useTokens } from '@/ui';

type Ranked = RankedNotice<RecoItem>;

/** 묶음마다 처음에 보이는 수 */
const LEAD_ROWS = 4;
const DAY_ROWS = 5;
const TILES = 6;
const SOON_ROWS = 5;
const MORE_ROWS = 10;
/** 당겨서 새로고침할 때 머리 영역 위로 드러나는 자리 */
const OVERSCROLL = 600;
/** 첫 카드가 파란 머리 영역에 걸치는 높이 */
const OVERLAP = spacing['4xl'];

const openNotice = (id: string) => router.push({ pathname: '/notice/[id]', params: { id } });
const toList = () => router.navigate('/(tabs)/(notices)');

export default function Home() {
  const [now] = useState(() => new Date());
  const profileState = useProfile();
  const profile = profileState.status === 'ready' ? profileState.profile : null;
  const behavior = useBehavior(now);
  const reco = useRecommendations(profile, now, behavior.status === 'ready' ? behavior.prefs : undefined);
  const personalized = behavior.status === 'ready' && behavior.enabled && behavior.eventCount >= COLD_START_EVENTS;
  const { c, reduceMotion } = useTokens();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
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
  const [picked, setPicked] = useState<number | null>(null);
  /** 잘 맞는 집을 모두 펼쳤는지 */
  const [allLead, setAllLead] = useState(false);
  /** 고른 날의 공고를 모두 펼쳤는지 */
  const [allDay, setAllDay] = useState(false);
  const hidden = new Set(dismissed);
  const all: readonly Ranked[] = reco.status === 'ready' ? reco.ranked : [];
  const shown = all.filter((r) => !hidden.has(r.notice.id) || justHidden.has(r.notice.id));
  const eligible = shown.filter((r) => r.eligibility.status === 'eligible');
  // 맞는 집이 있으면 그것만 세고 묶는다. 없으면 볼 만한 공고 전체
  const base = eligible.length > 0 ? eligible : shown;
  // 맨 위 목록: 희망 조건까지 맞는 집. 없으면 자격이 맞아 보이는 집을 순위대로 (이때는 "잘 맞아요" 표시가 없다)
  const strong = profile ? eligible.filter(isStrongMatch) : [];
  const leadAll = !profile ? [] : strong.length > 0 ? strong : base.slice(0, LEAD_ROWS);
  /** 희망 조건을 하나도 안 골랐다 → 잘 맞는지 알 수 없어서 고르도록 안내한다 */
  const noWish = profile !== null && !profile.preferred_regions.length && !profile.preferred_types.length && profile.budget_deposit_max === null && profile.budget_rent_max === null;
  const leadFolded = !allLead && leadAll.length > LEAD_ROWS + 1;
  const lead = leadFolded ? leadAll.slice(0, LEAD_ROWS) : leadAll;
  const visible = base.filter((r) => !hidden.has(r.notice.id));

  const days = closingDays(
    visible.map((r) => r.notice.subscription_ends_at),
    now,
  );
  const day = days.find((d) => d.key === picked) ?? days.find((d) => d.count > 0) ?? days[0];
  const phaseOf = (r: Ranked) => ddayInfo({ startsAt: r.notice.subscription_starts_at, endsAt: r.notice.subscription_ends_at }, now).phase;
  const closingAll = base.filter((r) => r.notice.subscription_ends_at !== null && kstDay(new Date(r.notice.subscription_ends_at)) === day.key && phaseOf(r) !== 'closed');
  // 하나만 남기고 접지 않는다
  const folded = !allDay && closingAll.length > DAY_ROWS + 1;
  const closing = folded ? closingAll.slice(0, DAY_ROWS) : closingAll;
  // 마감 목록은 날짜 아래 숫자와 맞아야 해서 맨 위 목록과 겹쳐도 그대로 둔다. 그 아래 묶음만 겹치지 않게
  const used = new Set([...leadAll, ...closingAll].map((r) => r.notice.id));
  const take = (list: readonly Ranked[], n: number) => {
    const out = list.filter((r) => !used.has(r.notice.id)).slice(0, n);
    for (const r of out) used.add(r.notice.id);
    return out;
  };
  const tiles = take(
    base.filter((r) => phaseOf(r) !== 'upcoming'),
    TILES,
  );
  const soon = take(
    base.filter((r) => phaseOf(r) === 'upcoming').sort((a, b) => (a.notice.subscription_starts_at ?? '').localeCompare(b.notice.subscription_starts_at ?? '')),
    SOON_ROWS,
  );
  const more = eligible.length > 0 ? take(shown.filter((r) => r.eligibility.status !== 'eligible'), MORE_ROWS) : [];

  const hide = (id: string) => {
    dismissNotice(id);
    setJustHidden((s) => new Set(s).add(id));
  };
  const undo = (id: string) => {
    undoDismiss(id);
    setJustHidden((s) => new Set([...s].filter((x) => x !== id)));
  };
  // 줄이 바뀌면 아래가 부드럽게 올라온다 (모션 줄이기에서는 바로)
  const listLayout = reduceMotion ? undefined : LinearTransition.duration(duration.medium).easing(Easing.bezier(...ease.out));

  const row = (r: Ranked, showStatus: boolean) => (
    <Animated.View key={r.notice.id} layout={listLayout}>
      {hidden.has(r.notice.id) ? (
        <DismissedRow onUndo={() => undo(r.notice.id)} />
      ) : (
        <NoticeRow
          notice={r.notice.card}
          now={now}
          showStatus={showStatus}
          match={profile !== null && isStrongMatch(r)}
          onPress={() => openNotice(r.notice.id)}
          like={likes(r.notice.id)}
          onDismiss={() => hide(r.notice.id)}
        />
      )}
    </Animated.View>
  );

  const leadCard = (r: Ranked) => (
    <Animated.View key={r.notice.id} layout={listLayout}>
      {hidden.has(r.notice.id) ? (
        <DismissedRow onUndo={() => undo(r.notice.id)} />
      ) : (
        <NoticeCard
          notice={r.notice.card}
          now={now}
          {...fitProps(toFit(r))}
          onPress={() => openNotice(r.notice.id)}
          like={likes(r.notice.id)}
          onDismiss={() => hide(r.notice.id)}
        />
      )}
    </Animated.View>
  );

  const tile = (r: Ranked) =>
    hidden.has(r.notice.id) ? (
      <View key={r.notice.id} style={[styles.hiddenTile, { backgroundColor: c.surface }]}>
        <DismissedRow onUndo={() => undo(r.notice.id)} />
      </View>
    ) : (
      <NoticeTile
        key={r.notice.id}
        notice={r.notice.card}
        now={now}
        onPress={() => openNotice(r.notice.id)}
        like={likes(r.notice.id)}
        onDismiss={() => hide(r.notice.id)}
      />
    );

  const refresh = () => {
    setRefreshing(true);
    setJustHidden(new Set());
    reco.reload();
    behavior.reload();
    profileState.reload();
    setTimeout(() => setRefreshing(false), 600);
  };

  const loading = reco.status === 'loading' || profileState.status === 'loading';

  return (
    <View style={styles.fill}>
      {focused ? <StatusBar style="light" /> : null}
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.onAccent} progressViewOffset={insets.top} />}>
        <View style={[styles.hero, { backgroundColor: c.accent, paddingTop: insets.top + spacing.md }]}>
          <View style={[styles.over, { backgroundColor: c.accent }]} />
          <View style={styles.heroTop}>
            <PressableScale
              onPress={() => (profile ? router.navigate('/(tabs)/(me)') : router.push('/onboarding'))}
              accessibilityLabel={profile ? `내 조건 ${who(profile)}, 고치기` : '내 조건 알려 주기'}
              style={styles.who}>
              <AppText variant="chip" tone="onAccent">
                {profile ? who(profile) : '내 조건 알려 주기'}
              </AppText>
              <Icon name="chevron.right" size={spacing.lg} tintColor={c.onAccent} weight="semibold" />
            </PressableScale>
            <PressableScale onPress={() => router.push('/calendar')} accessibilityLabel="일정 캘린더 보기" style={styles.calendar}>
              <Icon name="calendar" size={size.icon} tintColor={c.onAccent} weight="semibold" />
            </PressableScale>
          </View>
          <View accessible accessibilityRole="header">
            <AppText variant="headline" tone="onAccent">
              {loading ? ' ' : headline(profile, strong.length, eligible.length)}
            </AppText>
          </View>
          {!loading && noWish ? (
            <AppText variant="footnote" tone="onAccent">
              원하는 지역을 고르면 잘 맞는 집에 표시해 드려요
            </AppText>
          ) : null}
        </View>

        <View style={styles.sections}>
          {profile || profileState.status === 'loading' ? null : <Intro />}
          {loading ? (
            <View style={[styles.state, { backgroundColor: c.surface }]}>
              <ActivityIndicator color={c.textSecondary} />
            </View>
          ) : reco.status === 'error' ? (
            <View style={[styles.state, { backgroundColor: c.surface }]}>
              <AppText variant="headline">추천을 불러오지 못했어요</AppText>
              <AppText variant="subhead" tone="textSecondary" style={styles.center}>
                인터넷 연결을 확인하고 다시 시도해 주세요
              </AppText>
              <Button variant="secondary" compact label="다시 시도" onPress={reco.reload} />
            </View>
          ) : shown.length === 0 ? (
            <View style={[styles.state, { backgroundColor: c.surface }]}>
              <AppText variant="headline">지금은 맞는 공고가 없어요</AppText>
              <AppText variant="subhead" tone="textSecondary" style={styles.center}>
                새 공고가 올라오면 여기에 먼저 보여 드릴게요
              </AppText>
              <Button variant="secondary" compact label="전체 공고 보기" onPress={toList} />
            </View>
          ) : (
            <>
              {lead.length ? (
                <View style={[styles.lead, { backgroundColor: c.surface }]}>
                  {lead.map(leadCard)}
                  {leadFolded ? <Button variant="plain" label="더 보기" onPress={() => setAllLead(true)} /> : null}
                  {noWish ? (
                    <Button variant="secondary" label="원하는 지역 고르기" onPress={() => router.push({ pathname: '/onboarding', params: { step: 'regions', edit: '1' } })} />
                  ) : null}
                </View>
              ) : null}
              <Section title="곧 마감해요">
                <View style={styles.days}>
                  {days.map((d) => {
                    const on = d.key === day.key;
                    return (
                      <PressableScale
                        key={d.key}
                        containerStyle={styles.dayHit}
                        onPress={() => {
                          setPicked(d.key);
                          setAllDay(false);
                        }}
                        accessibilityRole="togglebutton"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`${d.month}월 ${d.date}일 ${d.weekday}요일, 마감 ${d.count}곳`}
                        style={[styles.day, on && { backgroundColor: c.ink }]}>
                        <AppText variant="footnoteBold" tone={on ? 'onInk' : 'textSecondary'} maxFontSizeMultiplier={1.3}>
                          {d.weekday}
                        </AppText>
                        <AppText variant="cardTitle" tone={on ? 'onInk' : 'text'} numeric maxFontSizeMultiplier={1.3}>
                          {d.date}
                        </AppText>
                        <AppText variant="footnoteBold" tone={on ? 'onInk' : 'accentText'} numeric maxFontSizeMultiplier={1.3}>
                          {d.count ? `${d.count}곳` : ' '}
                        </AppText>
                      </PressableScale>
                    );
                  })}
                </View>
                {closing.length ? (
                  closing.map((r) => row(r, false))
                ) : (
                  <AppText variant="subhead" tone="textSecondary" style={styles.none}>
                    이날 마감하는 집은 없어요
                  </AppText>
                )}
                {folded ? <Button variant="plain" label={`${closingAll.length - DAY_ROWS}곳 더 보기`} onPress={() => setAllDay(true)} /> : null}
              </Section>
              {tiles.length ? (
                <View style={styles.shelf}>
                  <AppText variant="title3" accessibilityRole="header" style={styles.shelfTitle}>
                    {profile ? '이런 집은 어때요?' : '지금 받고 있어요'}
                  </AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.tiles}>
                    {tiles.map(tile)}
                  </ScrollView>
                </View>
              ) : null}
              {soon.length ? <Section title="곧 열려요">{soon.map((r) => row(r, true))}</Section> : null}
              {more.length ? <Section title="조건을 한 번 확인해 보세요">{more.map((r) => row(r, true))}</Section> : null}
              <Button variant="secondary" label="전체 공고 보기" onPress={toList} />
              <AppText variant="footnote" tone="textSecondary" style={styles.center}>
                {personalized ? `최근 활동을 반영한 순서예요. 내 정보에서 끌 수 있어요.\n${RECO_DISCLAIMER}` : RECO_DISCLAIMER}
              </AppText>
            </>
          )}
        </View>
      </ScrollView>
      {/* 목록을 올려도 상태 표시줄 글자(흰색)가 읽히게 머리색을 남긴다 */}
      <View pointerEvents="none" style={[styles.bar, { height: insets.top, backgroundColor: c.accent }]} />
    </View>
  );
}

/** "1997년생 · 1인 가구" */
function who(p: ProfileAnswers): string {
  const household = p.household_size === null ? null : `${optionLabel(HOUSEHOLD_OPTIONS, p.household_size)}`;
  return [p.birth_year ? `${p.birth_year}년생` : null, household ? (household.includes('가구') ? household : `${household} 가구`) : null].filter(Boolean).join(' · ') || '내 조건';
}

function headline(profile: ProfileAnswers | null, strong: number, eligible: number): string {
  if (!profile) return '지금 볼 수 있는 집';
  if (strong > 0) return '나와 잘 맞는 집';
  return eligible > 0 ? '조건이 맞아 보이는 집' : '조건을 확인해 볼 집';
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTokens();
  return (
    <View style={[styles.section, { backgroundColor: c.surface }]}>
      <AppText variant="title3" accessibilityRole="header">
        {title}
      </AppText>
      <View>{children}</View>
    </View>
  );
}

function Intro() {
  const { c } = useTokens();
  return (
    <View style={[styles.intro, { backgroundColor: c.surface }]}>
      <AppText variant="title3">나에게 맞는 공고만 골라 드려요</AppText>
      <AppText variant="subhead" tone="textSecondary">
        질문 {ONBOARDING_STEPS.length}개, 1분이면 끝나요. 소득·자산은 대략적인 구간만 물어봐요.
      </AppText>
      <Button label="내 조건 알려 주기" onPress={() => router.push('/onboarding')} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: spacing['4xl'] },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  hero: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: spacing.lg + OVERLAP,
    gap: spacing.xs,
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
    borderCurve: 'continuous',
  },
  over: { position: 'absolute', left: 0, right: 0, top: -OVERSCROLL, height: OVERSCROLL },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  who: { minHeight: layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.xs / 2 },
  calendar: { width: layout.minTouch, height: layout.minTouch, alignItems: 'center', justifyContent: 'center', marginRight: -spacing.md },
  days: { flexDirection: 'row', marginTop: spacing.sm },
  dayHit: { flex: 1 },
  day: { alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.lg, borderCurve: 'continuous' },
  sections: { paddingHorizontal: spacing.lg, marginTop: -OVERLAP, gap: spacing.md },
  lead: { padding: spacing.lg, gap: spacing.xl, borderRadius: radius.xl, borderCurve: 'continuous' },
  section: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.sm, gap: spacing.xs, borderRadius: radius.xl, borderCurve: 'continuous' },
  shelf: { gap: spacing.md, paddingVertical: spacing.md },
  shelfTitle: { paddingHorizontal: spacing.lg },
  bleed: { marginHorizontal: -spacing.lg },
  tiles: { gap: spacing.md, paddingHorizontal: spacing.lg },
  hiddenTile: { width: size.tile, justifyContent: 'center', padding: spacing.lg, borderRadius: radius.xl, borderCurve: 'continuous' },
  none: { paddingVertical: spacing.md },
  intro: { padding: spacing.xl, borderRadius: radius.xl, borderCurve: 'continuous', gap: spacing.md },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing['4xl'], paddingHorizontal: spacing.lg, borderRadius: radius.xl, borderCurve: 'continuous' },
  center: { textAlign: 'center' },
});
