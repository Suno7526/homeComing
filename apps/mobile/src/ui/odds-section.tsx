// 상세의 "지난 회차 경쟁률" (docs/win-odds.md): 경쟁률·내 조건 당첨 확률 → 확률을 높이는 방법 → 집·지역·평형별 비교.
// 자주 누르는 비교 칩은 애니메이션 없이 바로 바뀐다. 색만으로 뜻을 전하지 않게 "미달"·"유리해요"를 글자로도 쓴다.
import { estimateOdds, liveDemand, rateText, userKinds, type CutoffLine, type Odds, type OddsGroup, type OddsTip, type PastRow, type RecoProfile } from '@homecoming/reco';
import { layout, radius, size, spacing } from '@homecoming/shared';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from './button';
import { Chip } from './chip';
import { Icon, type IconName } from './icon';
import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { useTokens } from './tokens';

export interface OddsSectionProps {
  rows: readonly PastRow[];
  profile: RecoProfile | null;
  now: Date;
  /** 이 공고의 시군구를 아는지, 이 공고 주택형의 전용면적 (고를 수 없는 곳을 권하지 않게) */
  areasKnown: boolean;
  typeAreas: readonly number[];
  noticeSource: string;
  onAskProfile: () => void;
}

const SHOWN = 5;
const AGENCY: Record<string, string> = { sh: 'SH', lh: 'LH', applyhome: '청약홈' };
const count = (n: number) => n.toLocaleString('ko-KR');

function percentText(o: Odds): string {
  if (o.percent >= 100) return '미달';
  return o.percent < 0.1 ? '0.1% 미만' : `약 ${o.percent >= 10 ? Math.round(o.percent) : o.percent}%`;
}

/** 어디서 온 숫자인지 한 문장 */
function basisText(o: Odds): string {
  const [first] = o.rounds;
  const people = `${o.target} ${count(o.supply)}명 모집에 ${count(o.requests)}명 신청`;
  const from = `${AGENCY[first?.source ?? ''] ?? '기관'} 발표`;
  if (o.basis === 'self') return `이 공고의 최종 접수 결과예요. ${people} (${from})`;
  if (o.sameHome && o.rounds.length > 1) return `이 공고 단지의 지난 모집 ${o.rounds.length}번의 가운데 값이에요 (${from})`;
  if (o.rounds.length === 1 && first) return `${first.title} 결과예요. ${people} (${from})`;
  return `${o.near ? '같은 시군구' : '같은 지역'} 비슷한 지난 공고 ${o.rounds.length}건의 가운데 값이에요 (${from})`;
}

const METHOD_NOTE: Record<Odds['method'], string> = {
  lottery: '신청자끼리 추첨할 때의 확률이에요. 우선공급은 점수와 거주지도 봐요',
  score: '추첨이 아니라 순위와 점수로 뽑아요. 내 순위가 높으면 이보다 유리하고, 낮으면 더 어려워요',
  unknown: '신청자끼리 추첨한다고 보고 어림한 값이에요. 순위·가점에 따라 달라요',
};

const names = (g: readonly OddsGroup[]) => g.map((x) => x.label).join(' · ');

function tipView(t: OddsTip): { icon: IconName; title: string; body: string } {
  if (t.kind === 'priority') return { icon: 'checkmark.circle.fill', title: '우선공급 조건이 되는지 먼저 보세요', body: '우선공급에서 떨어져도 일반공급에서 한 번 더 추첨해요' };
  if (t.kind === 'target') return { icon: 'sparkles', title: `${t.best} 자격으로 넣는 게 유리해요`, body: `${t.other} 자격보다 ${t.times}배 덜 몰렸어요` };
  const less = t.times === null ? '신청이 거의 없었어요' : `전체보다 많게는 ${count(t.times)}배 덜 몰렸어요`;
  if (t.kind === 'region') return { icon: 'map', title: `${names(t.groups)} 쪽을 보세요`, body: less };
  if (t.kind === 'area') return { icon: 'square.split.2x1', title: `전용 ${names(t.groups)}가 유리해요`, body: less };
  return {
    icon: 'heart',
    title: '지난번에 덜 몰린 집',
    body: `${t.groups.map((g) => `${g.label} ${g.rate < 1 ? '미달' : rateText(g.rate)}`).join(', ')}. 이번에도 나왔는지 확인해 보세요`,
  };
}

export function OddsSection({ rows, profile, now, areasKnown, typeAreas, noticeSource, onAskProfile }: OddsSectionProps) {
  const { c } = useTokens();
  const odds = estimateOdds(rows, profile, now, { areasKnown, typeAreas, noticeSource });
  const live = liveDemand(rows);
  const card = [styles.card, { backgroundColor: c.bg }];
  const knowsMe = userKinds(profile, now).length > 0;
  return (
    <>
      {live ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            지금까지 신청 현황
          </AppText>
          <View style={card}>
            <AppText variant="cardTitle" numeric>{`${count(live.supply)}명 모집에 ${count(live.requests)}명 신청 (${rateText(live.rate)})`}</AppText>
            {live.homes.length > 1 ? (
              <AppText variant="subhead" tone="textSecondary" numeric>
                {`지금 덜 몰린 곳: ${live.homes
                  .slice(0, 3)
                  .map((h) => `${h.label} ${rateText(h.rate)}`)
                  .join(', ')}`}
              </AppText>
            ) : null}
            <AppText variant="footnote" tone="textTertiary">
              접수가 끝날 때까지 계속 늘어나요. 마감 날에 많이 몰려요
            </AppText>
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <AppText variant="title3" accessibilityRole="header">
          {odds?.basis === 'self' ? '접수 결과 경쟁률' : '지난 회차 경쟁률'}
        </AppText>
        {odds ? (
          <View style={card}>
            <View style={styles.figures}>
              <View style={styles.figure} accessible accessibilityLabel={`${odds.target} 경쟁률 ${rateText(odds.rate)}`}>
                <AppText variant="footnote" tone="textSecondary">{`${odds.target} 경쟁률`}</AppText>
                <AppText variant="title1" numeric>
                  {rateText(odds.rate)}
                </AppText>
              </View>
              <View style={styles.figure}>
                <AppText variant="footnote" tone="textSecondary">
                  {odds.personal ? '내 조건 당첨 확률' : '당첨 확률'}
                </AppText>
                <AppText variant="title1" numeric tone="accentText">
                  {percentText(odds)}
                </AppText>
              </View>
            </View>
            <AppText variant="footnote" tone="textSecondary" numeric>
              {basisText(odds)}
            </AppText>
            <AppText variant="footnote" tone="textTertiary">
              {`${METHOD_NOTE[odds.method]}${odds.rounds[0]?.source === 'applyhome' ? '' : '. 모집 인원에는 예비입주자도 들어 있어요'}`}
            </AppText>
            {!knowsMe && odds.targets.length > 1 ? <Button variant="secondary" compact label="내 조건으로 보기" onPress={onAskProfile} /> : null}
          </View>
        ) : (
          <View style={card}>
            <AppText variant="subhead" tone="textSecondary">
              이 유형은 이 지역의 지난 회차 경쟁률을 아직 찾지 못했어요. 자료가 나오면 여기에 보여 드려요
            </AppText>
          </View>
        )}
      </View>

      {odds?.ranks.length ? <Ranks odds={odds} youth={rows.some((r) => r.program === '매입임대 청년')} /> : null}

      {odds?.cutoffs.length ? <Cutoffs lines={odds.cutoffs} sameHome={odds.sameHome} self={odds.basis === 'self'} /> : null}

      {odds?.tips.length ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            확률을 높이려면
          </AppText>
          <View style={card}>
            {odds.tips.map((t) => {
              const v = tipView(t);
              return (
                <View key={t.kind} style={styles.tip}>
                  <View style={[styles.tipIcon, { backgroundColor: c.accentSoft }]}>
                    <Icon name={v.icon} size={size.icon} tintColor={c.accentText} />
                  </View>
                  <View style={styles.grow}>
                    <AppText variant="headline">{v.title}</AppText>
                    <AppText variant="subhead" tone="textSecondary" numeric>
                      {v.body}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {odds ? <Breakdown odds={odds} /> : null}
    </>
  );
}

/** 순위로 먼저 가르는 유형: 평균 확률은 누구에게도 맞지 않아 순위마다 보여 준다 */
function Ranks({ odds, youth }: { odds: Odds; youth: boolean }) {
  const { c } = useTokens();
  const last = odds.ranks.length - 1;
  return (
    <View style={styles.section}>
      <AppText variant="title3" accessibilityRole="header">
        내 순위라면
      </AppText>
      <View style={[styles.card, { backgroundColor: c.bg }]}>
        <View style={styles.figures}>
          {odds.ranks.map((r) => {
            const text = r.percent >= 100 ? '미달' : r.percent < 0.1 ? '거의 0%' : `약 ${r.percent >= 10 ? Math.round(r.percent) : r.percent}%`;
            return (
              <View key={r.rank} style={styles.figure} accessible accessibilityLabel={`${r.rank}순위 당첨 확률 ${text}, ${r.requests}명 신청`}>
                <AppText variant="footnote" tone="textSecondary">{`${r.rank}순위`}</AppText>
                <AppText variant="cardTitle" numeric tone={r.rank === 1 ? 'accentText' : 'text'}>
                  {text}
                </AppText>
                <AppText variant="caption" tone="textTertiary" numeric>{`${count(r.requests)}명 신청`}</AppText>
              </View>
            );
          })}
        </View>
        {youth && last === 2 ? (
          <AppText variant="footnote" tone="textSecondary">
            1순위는 수급자·차상위계층·한부모가족, 2순위는 본인과 부모 소득이 기준 안, 3순위는 본인 소득이 기준 안인 청년이에요
          </AppText>
        ) : null}
        <AppText variant="footnote" tone="textTertiary">
          {`${odds.rankRound ? `${odds.rankRound.title}(${AGENCY[odds.rankRound.source] ?? '기관'})의 순위별 신청 수로 어림했어요. ` : ''}앞 순위부터 뽑고, 같은 순위에서는 가점이 높은 사람이 먼저예요`}
        </AppText>
      </View>
    </View>
  );
}

/** 순위와 점수로 뽑는 유형: 지난번에 몇 순위 몇 점까지 됐는지 */
function Cutoffs({ lines, sameHome, self }: { lines: readonly CutoffLine[]; sameHome: boolean; self: boolean }) {
  const { c } = useTokens();
  const [all, setAll] = useState(false);
  // 미달은 줄마다 같은 말이라 한 줄로 모은다
  const short = lines.filter((l) => l.short);
  const scored = lines.filter((l) => !l.short);
  const place = (l: CutoffLine) => [l.label, l.detail].filter(Boolean).join(' · ');
  const items = [
    ...(short.length ? [{ key: 'short', text: '미달 · 신청이 모집보다 적었어요', short: true, places: short.map(place) }] : []),
    ...scored.map((l) => ({ key: place(l), text: l.text, short: false, places: [place(l)] })),
  ];
  const list = all ? items : items.slice(0, SHOWN);
  const rest = all ? 0 : items.length - list.length + Math.max(0, short.length - SHOWN);
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <AppText variant="title3" accessibilityRole="header">
          {self ? '합격선' : '지난번 합격선'}
        </AppText>
        <AppText variant="footnote" tone="textSecondary">
          {[!self && !sameHome ? '이 단지의 기록이 없어 비슷한 단지를 보여 드려요' : null, scored.length ? '내 점수는 공고문의 배점표로 계산할 수 있어요' : null]
            .filter(Boolean)
            .join('. ') || '순위와 점수에 상관없이 자리가 남았어요'}
        </AppText>
      </View>
      <View style={[styles.card, styles.list, { backgroundColor: c.bg }]}>
        {list.map((l, i) => (
          <View key={l.key} style={[styles.row, i > 0 && { borderTopColor: c.separator, borderTopWidth: StyleSheet.hairlineWidth }]} accessible>
            <View style={styles.grow}>
              <AppText variant="headline" numeric tone={l.short ? 'accentText' : 'text'}>
                {l.text}
              </AppText>
              <AppText variant="footnote" tone="textTertiary" numeric>
                {(all ? l.places : l.places.slice(0, SHOWN)).join('\n')}
              </AppText>
            </View>
          </View>
        ))}
        {rest > 0 ? <MoreRow rest={rest} onPress={() => setAll(true)} /> : null}
      </View>
    </View>
  );
}

function MoreRow({ rest, onPress }: { rest: number; onPress: () => void }) {
  const { c } = useTokens();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.row, styles.more, { borderTopColor: c.separator, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <AppText variant="subhead" tone="accentText" numeric>{`${rest}개 더 보기`}</AppText>
    </PressableScale>
  );
}

/** 집·지역·평형·대상별로 나눠 본다. 유리한 순 */
function Breakdown({ odds }: { odds: Odds }) {
  const { c } = useTokens();
  const views = [
    { key: 'homes', label: '집별', groups: odds.homes },
    { key: 'regions', label: '지역별', groups: odds.regions },
    { key: 'areas', label: '평형별', groups: odds.areas },
    { key: 'targets', label: '대상별', groups: odds.targets },
  ].filter((v) => v.groups.length > 1);
  const [key, setKey] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const view = views.find((v) => v.key === key) ?? views[0];
  if (!view) return null;
  const list = all ? view.groups : view.groups.slice(0, SHOWN);
  const rest = view.groups.length - list.length;
  return (
    <View style={styles.section}>
      <AppText variant="title3" accessibilityRole="header">
        덜 몰린 순서로 보기
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {views.map((v) => (
          <Chip
            key={v.key}
            label={v.label}
            selected={v === view}
            onPress={() => {
              setKey(v.key);
              setAll(false);
            }}
          />
        ))}
      </ScrollView>
      <View style={[styles.card, styles.list, { backgroundColor: c.bg }]}>
        {list.map((g, i) => (
          <View
            key={`${g.label}|${g.detail}`}
            style={[styles.row, i > 0 && { borderTopColor: c.separator, borderTopWidth: StyleSheet.hairlineWidth }]}
            accessible
            accessibilityLabel={`${[g.label, g.detail].filter(Boolean).join(', ')}, 경쟁률 ${rateText(g.rate)}, ${g.supply}명 모집에 ${g.requests}명 신청`}>
            <View style={styles.grow}>
              <AppText variant="subhead">{g.label}</AppText>
              <AppText variant="footnote" tone="textTertiary" numeric>
                {[g.detail, `모집 ${count(g.supply)} · 신청 ${count(g.requests)}`].filter(Boolean).join(' · ')}
              </AppText>
            </View>
            <View style={styles.rate}>
              <AppText variant="headline" numeric tone={g.rate < odds.rate ? 'accentText' : 'text'}>
                {rateText(g.rate)}
              </AppText>
              {g.rate < 1 ? (
                <AppText variant="caption" tone="accentText">
                  미달
                </AppText>
              ) : null}
            </View>
          </View>
        ))}
        {rest > 0 ? <MoreRow rest={rest} onPress={() => setAll(true)} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  heading: { gap: spacing.xs / 2 },
  card: { borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.xl, gap: spacing.md },
  figures: { flexDirection: 'row', gap: spacing.md },
  figure: { flex: 1, gap: spacing.xs / 2 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tipIcon: { width: size.icon * 2, height: size.icon * 2, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: spacing.xs / 2 },
  bleed: { marginHorizontal: -layout.screenPadding },
  chips: { gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  list: { paddingVertical: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: layout.minTouch, paddingVertical: spacing.md },
  rate: { alignItems: 'flex-end' },
  more: { justifyContent: 'center' },
});
