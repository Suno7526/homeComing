// 일정 캘린더 (M8): 접수 시작일·마감일만. 달력(날짜마다 점) + 고른 날의 마감 목록, 시작 목록. 주택 유형, 전체 / 관심만.
// 날짜 고르기·달 넘기기는 자주 누르므로 애니메이션 없음 (선택 표시만 바로 바뀐다). 날짜를 바꾸면 선택 햅틱.
import { HOME_TYPES, kstParts, layout, monthGrid, noticeName, radius, size, spacing, type CalendarTone, type HomeType } from '@homecoming/shared';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useCalendarMonth } from '@/data/calendar';
import { useCollections } from '@/data/collections';
import { AppText, Button, Chip, Dropdown, HeaderButton, PressableScale, useTokens } from '@/ui';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const TONES: { tone: CalendarTone; label: string }[] = [
  { tone: 'open', label: '접수 시작' },
  { tone: 'urgent', label: '접수 마감' },
];

export default function CalendarScreen() {
  const { c } = useTokens();
  const [today] = useState(() => kstParts(new Date().toISOString()));
  const [ym, setYm] = useState({ y: today.y, m: today.m });
  const [day, setDay] = useState<number>(today.d);
  const [onlySaved, setOnlySaved] = useState(false);
  const [types, setTypes] = useState<HomeType[]>([]);
  const { bookmarks } = useCollections();
  const month = useCalendarMonth(ym.y, ym.m, onlySaved ? bookmarks : null, types);

  const move = (delta: number) => {
    const t = new Date(Date.UTC(ym.y, ym.m - 1 + delta, 1));
    const next = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 };
    setYm(next);
    setDay(next.y === today.y && next.m === today.m ? today.d : 1);
  };
  const goToday = () => {
    setYm({ y: today.y, m: today.m });
    setDay(today.d);
  };
  const pick = (d: number) => {
    if (d === day) return;
    void Haptics.selectionAsync();
    setDay(d);
  };
  const events = month.status === 'ready' ? month.events : null;
  const list = events?.get(day) ?? [];
  const sections = [
    { tone: 'urgent' as const, title: '접수 마감', items: list.filter((e) => e.tone === 'urgent') },
    { tone: 'open' as const, title: '접수 시작', items: list.filter((e) => e.tone === 'open') },
  ].filter((s) => s.items.length > 0);
  const isToday = (d: number) => ym.y === today.y && ym.m === today.m && d === today.d;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Stack.Screen options={{ headerRight: () => <Button variant="plain" compact label="오늘" onPress={goToday} /> }} />
      <View style={styles.monthBar}>
        <HeaderButton icon="chevron.left" label="이전 달" fallback="‹" onPress={() => move(-1)} />
        <AppText variant="title3" numeric accessibilityRole="header">{`${ym.y}년 ${ym.m}월`}</AppText>
        <HeaderButton icon="chevron.right" label="다음 달" fallback="›" onPress={() => move(1)} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        <Dropdown name="주택 유형" multiple options={HOME_TYPES} selected={types} onChange={setTypes} />
        <Chip label="전체 공고" selected={!onlySaved} onPress={() => setOnlySaved(false)} />
        <Chip label="관심만" count={bookmarks.length} selected={onlySaved} onPress={() => setOnlySaved(true)} />
      </ScrollView>

      <View style={[styles.card, { backgroundColor: c.surface }]}>
        <View style={styles.week}>
          {WEEK.map((w, i) => (
            <AppText key={w} variant="caption" tone={i === 0 ? 'urgent' : 'textSecondary'} style={styles.cellText}>
              {w}
            </AppText>
          ))}
        </View>
        {monthGrid(ym.y, ym.m).map((week, wi) => (
          <View key={wi} style={styles.week}>
            {week.map((d, i) => {
              if (d === null) return <View key={`e${i}`} style={styles.cell} />;
              const selected = d === day;
              const dayEvents = events?.get(d) ?? [];
              const tones = new Set(dayEvents.map((e) => e.tone));
              return (
                <Pressable
                  key={d}
                  onPress={() => pick(d)}
                  style={styles.cell}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${ym.m}월 ${d}일${isToday(d) ? ', 오늘' : ''}${dayEvents.length ? `, 일정 ${dayEvents.length}개` : ''}`}>
                  <View style={[styles.dayCircle, selected && { backgroundColor: c.accent }]}>
                    <AppText variant="callout" numeric tone={selected ? 'onAccent' : isToday(d) ? 'accentText' : i === 0 ? 'urgent' : 'text'}>
                      {d}
                    </AppText>
                  </View>
                  <View style={styles.dots}>
                    {TONES.filter((t) => tones.has(t.tone)).map((t) => (
                      <View key={t.tone} style={[styles.dot, { backgroundColor: c[t.tone] }]} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={styles.legend}>
          {TONES.map((t) => (
            <View key={t.tone} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: c[t.tone] }]} />
              <AppText variant="caption" tone="textSecondary">
                {t.label}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      <AppText variant="headline" accessibilityRole="header">{`${ym.m}월 ${day}일`}</AppText>
      {month.status === 'loading' ? (
        <ActivityIndicator color={c.textSecondary} style={styles.state} />
      ) : month.status === 'error' ? (
        <View style={styles.state}>
          <AppText variant="subhead" tone="textSecondary">
            일정을 불러오지 못했어요
          </AppText>
          <Button variant="secondary" compact label="다시 시도" onPress={month.retry} />
        </View>
      ) : list.length === 0 ? (
        <AppText variant="subhead" tone="textSecondary" style={styles.empty}>
          {onlySaved && bookmarks.length === 0 ? '관심 공고를 담으면 그 일정만 모아 볼 수 있어요' : types.length ? '이날은 고른 유형의 접수 시작·마감이 없어요' : '이날 시작하거나 마감하는 접수가 없어요'}
        </AppText>
      ) : (
        sections.map((s) => (
          <View key={s.tone} style={styles.section}>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: c[s.tone] }]} />
              <AppText variant="subhead" tone="textSecondary" accessibilityRole="header">
                {s.title}
              </AppText>
            </View>
            <View style={[styles.list, { backgroundColor: c.surface }]}>
              {s.items.map((e, i) => (
                <PressableScale
                  key={e.noticeId}
                  onPress={() => router.push({ pathname: '/notice/[id]', params: { id: e.noticeId } })}
                  accessibilityRole="link"
                  accessibilityLabel={`${s.title}, ${e.agency} ${e.title}`}
                  style={[styles.event, i > 0 && { borderTopColor: c.separator, borderTopWidth: StyleSheet.hairlineWidth }]}>
                  <View style={styles.grow}>
                    <AppText variant="subhead" numberOfLines={2}>
                      {noticeName(e.title)}
                    </AppText>
                    <AppText variant="footnote" tone="textSecondary">
                      {e.oneDay ? `${e.agency} · 이날 하루만 접수` : e.agency}
                    </AppText>
                  </View>
                </PressableScale>
              ))}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const DOT = size.dot;

const styles = StyleSheet.create({
  content: { padding: layout.screenPadding, gap: spacing.lg, paddingBottom: spacing['4xl'] },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bleed: { marginHorizontal: -layout.screenPadding },
  chips: { minHeight: layout.minTouch, alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  card: { borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.sm },
  week: { flexDirection: 'row' },
  cell: { flex: 1, minHeight: layout.minTouch + spacing.md, alignItems: 'center', paddingVertical: spacing.xs, gap: spacing.xs / 2 },
  cellText: { flex: 1, textAlign: 'center', paddingVertical: spacing.xs },
  dayCircle: { minWidth: size.chip, minHeight: size.chip, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: spacing.xs / 2, minHeight: DOT },
  dot: { width: DOT, height: DOT, borderRadius: radius.pill },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md, paddingTop: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  section: { gap: spacing.sm },
  list: { borderRadius: radius.lg, borderCurve: 'continuous' },
  event: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  grow: { flex: 1, gap: spacing.xs / 2 },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  empty: { textAlign: 'center', paddingVertical: spacing.xl },
});
