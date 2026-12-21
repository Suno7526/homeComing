// M5a 디자인 미리보기: 기본 컴포넌트를 한 화면에서 확인한다 (사용자 디자인 확인용).
// 다크 모드·큰 글씨·동작 줄이기는 기기 설정을 바꿔 같은 화면에서 본다 (DESIGN.md 7절 게이트).
import { colors, layout, radius, spacing, typography, type ColorToken, type TypographyToken } from '@homecoming/shared';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, DdayBadge, NoticeCard, Timeline, cardShadow, useTokens, type NoticeCardData } from '@/ui';
import { ddayInfo } from '@homecoming/shared';

const DAY = 86_400_000;
/** 오늘(KST)로부터 n일 뒤 hh시 (미리보기 날짜가 언제 열어도 같은 상태로 보이게) */
function inDays(now: Date, n: number, hour: number): string {
  const kstMidnight = Math.floor((now.getTime() + 9 * 3_600_000) / DAY) * DAY - 9 * 3_600_000;
  return new Date(kstMidnight + n * DAY + hour * 3_600_000).toISOString();
}

function sampleNotices(now: Date): NoticeCardData[] {
  return [
    {
      title: '관악 행복주택 청년·신혼부부 입주자 모집',
      agency: 'SH',
      region: '서울 관악구',
      houseType: '행복주택',
      deposit: 14_200_000,
      rent: 130_000,
      startsAt: inDays(now, -3, 10),
      endsAt: inDays(now, 2, 17),
    },
    {
      title: '수원 당수 국민임대주택 예비입주자 모집',
      agency: 'LH',
      region: '경기 수원시',
      houseType: '국민임대',
      deposit: 23_500_000,
      depositMax: 41_800_000,
      rent: 214_000,
      rentMax: 297_000,
      startsAt: inDays(now, 5, 10),
      endsAt: inDays(now, 9, 17),
    },
    {
      title: '고양 장기전세주택 입주자 모집',
      agency: 'GH',
      region: '경기 고양시',
      houseType: '장기전세',
      deposit: 182_000_000,
      rent: null,
      startsAt: inDays(now, -10, 10),
      endsAt: inDays(now, 12, 17),
    },
  ];
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="title2" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

const SWATCHES: ColorToken[] = ['bg', 'surface', 'text', 'textSecondary', 'accent', 'accentSoft', 'urgent', 'open', 'upcoming', 'muted'];
const TYPE_SAMPLES: [TypographyToken, string][] = [
  ['largeTitle', '나에게 맞는 공고'],
  ['title2', '이번 주 마감'],
  ['title3', '관악 행복주택'],
  ['headline', '모레 마감이에요'],
  ['body', '조건이 맞아 보여요. 공고문에서 한 번 더 확인해 주세요.'],
  ['subhead', '서울 관악구 · 행복주택'],
  ['footnote', '12월 22일 (화) 오후 5시까지'],
  ['numeral', '1,420만'],
];
const FILTERS = ['전체', '행복주택', '국민임대', '장기전세', '청년'];

export default function PreviewScreen() {
  const { c, scheme } = useTokens();
  const [now] = useState(() => new Date());
  const [filter, setFilter] = useState('전체');
  const notices = sampleNotices(now);
  const card = [styles.card, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }];

  const phases = [
    { startsAt: inDays(now, -1, 10), endsAt: inDays(now, 0, 23) },
    { startsAt: inDays(now, -1, 10), endsAt: inDays(now, 2, 17) },
    { startsAt: inDays(now, -1, 10), endsAt: inDays(now, 8, 17) },
    { startsAt: inDays(now, 4, 10), endsAt: inDays(now, 8, 17) },
    { startsAt: inDays(now, -9, 10), endsAt: inDays(now, -2, 17) },
    { startsAt: null, endsAt: null },
  ].map((s) => ddayInfo(s, now));

  const rounds = [
    { label: '모집 공고', startsAt: inDays(now, -6, 0), endsAt: null },
    { label: '청약 접수', startsAt: inDays(now, -3, 10), endsAt: inDays(now, 2, 17) },
    { label: '서류 제출 대상자 발표', startsAt: inDays(now, 16, 14), endsAt: null },
    { label: '당첨자 발표', startsAt: inDays(now, 51, 14), endsAt: null },
    { label: '계약', startsAt: null, endsAt: null },
  ];

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <AppText variant="body" tone="textSecondary">
        집알림 디자인 시스템이에요. 색·글자·간격은 모두 DESIGN.md 토큰에서 와요.
      </AppText>

      <Section title="공고 카드">
        <NoticeCard notice={notices[0]!} now={now} hero highlight tags={[{ label: '조건이 맞아 보여요', kind: 'status' }, { label: '관악구', kind: 'fit' }]} />
        {notices.slice(1).map((n) => (
          <NoticeCard key={n.title} notice={n} now={now} />
        ))}
      </Section>

      <Section title="D-day 배지">
        <View style={card}>
          {phases.map((p) => (
            <View key={p.label} style={styles.badgeRow}>
              <DdayBadge info={p} />
              <AppText variant="footnote" tone="textSecondary">
                {p.hint}
              </AppText>
            </View>
          ))}
        </View>
      </Section>

      <Section title="일정 타임라인">
        <View style={card}>
          <Timeline rounds={rounds} now={now} />
        </View>
      </Section>

      <Section title="칩">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.bleed}>
          {FILTERS.map((f, i) => (
            <Chip key={f} label={f} selected={filter === f} count={i === 0 ? undefined : 3 + i} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>
      </Section>

      <Section title="버튼">
        <Button label="알림 받기" icon="bell.fill" accessibilityHint="접수 시작·마감 전에 알려 드려요" />
        <Button label="관심 공고에 담기" variant="secondary" icon="heart" />
        <View style={styles.inline}>
          <Button label="공고문 보기" variant="plain" compact />
          <Button label="비교하기" variant="secondary" compact />
          <Button label="신청 마감" compact disabled variant="secondary" />
        </View>
      </Section>

      <Section title="글자">
        <View style={[card, styles.typeCard]}>
          {TYPE_SAMPLES.map(([token, sample]) => (
            <View key={token} style={styles.typeRow}>
              <AppText variant="caption" tone="textTertiary">
                {`${token} · ${typography[token].fontSize}/${typography[token].lineHeight}`}
              </AppText>
              <AppText variant={token} numeric={token === 'numeral'}>
                {sample}
              </AppText>
            </View>
          ))}
        </View>
      </Section>

      <Section title="색">
        <View style={styles.swatches}>
          {SWATCHES.map((t) => (
            <View key={t} style={styles.swatch}>
              <View style={[styles.swatchColor, { backgroundColor: colors[scheme][t], borderColor: c.separator }]} />
              <AppText variant="caption">{t}</AppText>
              <AppText variant="caption" tone="textTertiary" numeric>
                {colors[scheme][t]}
              </AppText>
            </View>
          ))}
        </View>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm, paddingBottom: spacing['4xl'], gap: spacing['3xl'] },
  section: { gap: spacing.lg },
  card: { borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.xl, gap: spacing.md },
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  bleed: { marginHorizontal: -layout.screenPadding },
  chips: { gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  typeCard: { gap: spacing.lg },
  typeRow: { gap: spacing.xs / 2 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  swatch: { width: '28%', gap: spacing.xs / 2 },
  swatchColor: { height: spacing['4xl'], borderRadius: radius.md, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
});
