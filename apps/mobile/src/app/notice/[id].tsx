// 공고 상세 (DESIGN.md 4절): 집 그림 위로 올라온 시트 → 이름·위치 → 핵심 숫자 3개 → 나와 맞는지 → 접수 기간 띠·일정 → 금액·주택형 → 당첨 가능성 → 알림·첨부·문의.
// 아래에 늘 보이는 바: 언제까지인지 + 기관 사이트로 가기 + 알림 받기.
// 주택형 칩을 고르면 금액 칸이 그 주택형 값으로 바뀐다 (애니메이션 없음, 자주 누르는 토글).
import { CHANCE_LABEL, estimateChance, evaluateNotice, GROUP_LABEL, RECO_DISCLAIMER, userKinds, type ChanceLevel, type ChanceResult } from '@homecoming/reco';
import {
  amountRange,
  areaView,
  compactWon,
  ddayInfo,
  EXTRA_FILE_GROUPS,
  FILE_GROUP_LABEL,
  fileLabel,
  formatWon,
  groupNotice,
  layout,
  noticeName,
  offsetSummary,
  remainingOffsets,
  mergeRounds,
  periodText,
  periodWeeks,
  priceView,
  radius,
  roundLabel,
  roundNote,
  shortDate,
  size,
  spacing,
  splitFiles,
  toPyeong,
  type DdayInfo,
  type NoticeGroup,
  type OverallAmount,
  type TimelineInput,
} from '@homecoming/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { logEvent } from '@/data/behavior';
import { COMPARE_MAX, dismissNotice, recordView, toggleCompare, undoDismiss, useCollections } from '@/data/collections';
import { useLikes } from '@/data/likes';
import { toCard, useNoticeDetail, type FileRow, type HouseTypeRow, type NoticeDetail, type PdfAmountRow, type RoundRow, type UnitRow } from '@/data/notices';
import { useProfile } from '@/data/profile';
import { effectiveOffsets, enableAlerts, getPermission, PUSH_UNAVAILABLE, usePush } from '@/data/push';
import { toRecoProfile } from '@/data/recommend';
import {
  AlertCard,
  AppText,
  Button,
  Chip,
  HomeArt,
  PeriodStrip,
  RoundButton,
  EligibilityList,
  Money,
  PressableScale,
  Timeline,
  statusText,
  textStyle,
  useTokens,
  Icon,
} from '@/ui';

function open(url: string) {
  WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

function areaLabel(h: HouseTypeRow): string | null {
  return h.exclusive_area ? `${Math.round(h.exclusive_area * 10) / 10}㎡` : null;
}

// 기관이 이름을 안 준 주택형은 면적이나 순번으로 부른다
function typeLabel(h: HouseTypeRow, i: number): string {
  if (h.house_type_name !== '주택형 미상') return h.house_type_name;
  return areaLabel(h) ?? `주택형 ${i + 1}`;
}

/** 공고 또는 고른 단지의 전체 금액. 범위를 모르면 최저 금액만 (max: null). 단지 금액을 모르면 모두 null */
function overallOf(d: NoticeDetail, group: Group | null): OverallAmount {
  if (group) {
    const min = (v: number | null) => (v === null ? null : { min: v, max: null });
    const { houseTypes: t, unit } = group;
    return {
      deposit: amountRange(t.map((h) => h.deposit)) ?? min(unit.min_deposit),
      rent: amountRange(t.map((h) => h.monthly_rent)) ?? min(unit.min_monthly_rent),
      sale: amountRange(t.map((h) => h.sale_price)) ?? min(unit.min_sale_price),
    };
  }
  const c = d.card;
  return {
    deposit: c.deposit_min === null ? null : { min: c.deposit_min, max: c.deposit_max },
    rent: c.rent_min === null ? null : { min: c.rent_min, max: c.rent_max },
    sale: c.category !== 'sale' || c.sale_min === null ? null : { min: c.sale_min, max: c.sale_max },
  };
}

type Group = NoticeGroup<RoundRow, HouseTypeRow, FileRow> & { unit: UnitRow };

/** 공고문 PDF 금액표에서 읽은 주택형별 금액. 보증금 비율별 전환 조건은 줄마다 하나 */
function PdfAmounts({ rows }: { rows: readonly PdfAmountRow[] }) {
  const { c } = useTokens();
  return (
    <View style={styles.pdfRows}>
      {rows.map((r, i) => {
        const type = r.house_type_name && /^\d+$/.test(r.house_type_name) ? `${r.house_type_name}형` : r.house_type_name;
        const name = [type, r.exclusive_area !== null && `${Math.round(r.exclusive_area * 10) / 10}㎡`].filter(Boolean).join(' · ') || `주택형 ${i + 1}`;
        const money = [`보증금 ${formatWon(r.deposit)}`, r.monthly_rent !== null && `월 ${formatWon(r.monthly_rent)}`].filter(Boolean).join(' · ');
        return (
          <View
            key={`${r.sort_order}-${r.deposit}`}
            style={[styles.pdfRow, i > 0 && { borderTopColor: c.separator, borderTopWidth: StyleSheet.hairlineWidth }]}
            accessible
            accessibilityLabel={`${name}, ${money}`}>
            <AppText variant="subhead" tone="textSecondary">
              {name}
            </AppText>
            <AppText variant="subhead" numeric style={styles.pdfMoney}>
              {money}
            </AppText>
          </View>
        );
      })}
      <AppText variant="footnote" tone="textTertiary">
        공고문 PDF에서 읽은 기준 금액이에요. 호실마다 조금 다를 수 있어요
      </AppText>
    </View>
  );
}

/**
 * 일정 단계: 모집 공고 → 회차들. 단지를 고른 화면에서는 회차 이름에 단지 이름을 붙이지 않는다.
 * 접수 일정은 있는데 당첨자 발표가 없으면 "공고문에서 확인" 단계를 넣어 빠진 게 아님을 보여 준다.
 */
function steps(d: NoticeDetail, rounds: readonly RoundRow[], grouped: boolean): TimelineInput[] {
  // 신청 대상마다 되풀이되는 같은 날짜는 한 단계로
  const list: TimelineInput[] = mergeRounds([...rounds].sort((a, b) => a.sort_order - b.sort_order))
    .map((r) => ({ label: roundLabel(r.kind, grouped ? null : r.label), startsAt: r.starts_at, endsAt: r.ends_at, note: roundNote(r) }));
  if (rounds.some((r) => r.kind === 'subscription') && !rounds.some((r) => r.kind === 'winner')) {
    list.push({ label: roundLabel('winner'), startsAt: null, endsAt: null, note: '공고문에서 확인해 주세요' });
  }
  return d.announceDate ? [{ label: '모집 공고', startsAt: `${d.announceDate}T00:00:00+09:00`, endsAt: null }, ...list] : list;
}

/** 여러 단지 공고면 단지별로 나눈다. 단지 순서는 회차 순서(sort_order)를 따른다 */
function groupsOf(d: NoticeDetail): { groups: Group[]; commonRounds: RoundRow[]; commonFiles: FileRow[] } | null {
  const g = groupNotice({ units: d.units, rounds: d.rounds, houseTypes: d.houseTypes, files: d.files });
  if (!g) return null;
  const first = (x: Group) => Math.min(Number.MAX_SAFE_INTEGER, ...x.rounds.map((r) => r.sort_order));
  return { ...g, groups: ([...g.groups] as Group[]).sort((a, b) => first(a) - first(b)) };
}

export default function NoticeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, data, retry } = useNoticeDetail(id);
  const { c } = useTokens();
  const [now] = useState(() => new Date());

  if (status === 'loading') {
    return (
      <View style={[styles.state, { backgroundColor: c.surface }]}>
        <TopBar title={null} />
        <ActivityIndicator color={c.textSecondary} />
      </View>
    );
  }
  if (status !== 'ready' || !data) {
    return (
      <View style={[styles.state, { backgroundColor: c.surface }]}>
        <TopBar title={null} />
        <AppText variant="headline">{status === 'missing' ? '공고를 찾을 수 없어요' : '공고를 불러오지 못했어요'}</AppText>
        <AppText variant="subhead" tone="textSecondary" style={styles.center}>
          {status === 'missing' ? '정정되었거나 삭제된 공고일 수 있어요' : '인터넷 연결을 확인하고 다시 시도해 주세요'}
        </AppText>
        {status === 'error' ? <Button variant="secondary" compact label="다시 시도" onPress={retry} /> : null}
      </View>
    );
  }
  return <Detail d={data} now={now} />;
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** 그림 위에 떠 있는 버튼 줄. title이 있으면(그림을 지나 내려오면) 바탕과 이름을 깐다 */
function TopBar({ title, id, shareText }: { title: string | null; id?: string; shareText?: string }) {
  const { c } = useTokens();
  const insets = useSafeAreaInsets();
  const like = useLikes()(id ?? '');
  return (
    <View
      pointerEvents="box-none"
      style={[styles.topBar, { paddingTop: insets.top + spacing.xs }, title !== null && { backgroundColor: c.surface, borderBottomColor: c.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <RoundButton icon="chevron.left" label="뒤로" onPress={goBack} />
      <View pointerEvents="none" style={styles.grow}>
        {title ? (
          <AppText variant="headline" numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {title}
          </AppText>
        ) : null}
      </View>
      {shareText ? <RoundButton icon="square.and.arrow.up" label="공유하기" onPress={() => void Share.share({ message: shareText }).catch(() => undefined)} /> : null}
      {id ? <RoundButton icon={like.on ? 'heart.fill' : 'heart'} selected={like.on} label={like.on ? '관심에서 빼기' : '관심에 담기'} onPress={like.onToggle} /> : null}
    </View>
  );
}

/** 핵심 숫자: 월세(또는 분양가) · 보증금 · 평수. 모르는 칸은 뺀다 */
function figures(card: ReturnType<typeof toCard>): { value: string; label: string }[] {
  const money = (min: number, max: number | null | undefined, name: string) => ({
    value: `${compactWon(min)}원`,
    label: max != null && max > min ? `${name}부터` : name,
  });
  const area = areaView(card.area, card.areaMax);
  return [
    card.sale != null ? money(card.sale, card.saleMax, '분양가') : null,
    card.rent !== null ? (card.rent === 0 && !card.rentMax ? { value: '없음', label: '월세' } : money(card.rent, card.rentMax, '월세')) : null,
    card.deposit !== null ? money(card.deposit, card.depositMax, '보증금') : null,
    area ? { value: `${area.value}평`, label: '전용 면적' } : null,
  ]
    .filter((x): x is { value: string; label: string } => x !== null)
    .slice(0, 3);
}

function Detail({ d, now }: { d: NoticeDetail; now: Date }) {
  const { c, scheme } = useTokens();
  const insets = useSafeAreaInsets();
  // 그림을 다 지나 올라왔는지 (한 번 넘을 때만 다시 그린다)
  const [past, setPast] = useState(false);
  const { compare, dismissed } = useCollections();
  const isDismissed = dismissed.includes(d.card.id);
  const inCompare = compare.includes(d.card.id);
  useEffect(() => recordView(d.card.id), [d.card.id]);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [groupIdx, setGroupIdx] = useState(0);
  const card = toCard(d.card);
  const info = ddayInfo({ startsAt: card.startsAt, endsAt: card.endsAt }, now);
  const split = groupsOf(d);
  const group = split ? (split.groups[groupIdx] ?? split.groups[0] ?? null) : null;
  const houseTypes = group ? group.houseTypes : d.houseTypes;
  const rounds = split && group ? [...split.commonRounds, ...group.rounds] : d.rounds;
  const commonFiles = split ? split.commonFiles : d.files;
  const type = houseTypes.find((h) => h.id === typeId) ?? null;
  const own = priceView(type, d.pdfAmounts, overallOf(d, group));
  // 고른 단지의 금액을 모르면 비워 두지 않고, 카드에 보인 공고 전체 금액을 그렇다고 밝혀 보여 준다
  const fromNotice = group !== null && own.basis === 'none';
  const price = fromNotice ? priceView(null, [], overallOf(d, null)) : own;
  const typeName = type ? typeLabel(type, houseTypes.indexOf(type)) : null;
  // 고른 주택형의 금액을 모르면 공고 전체 금액을 그대로 두고, 제목도 전체 금액으로 둔다
  const typeUnknown = typeName !== null && price.basis !== 'type';
  const anyTypeAmount = d.pdfAmounts.length > 0 || houseTypes.some((h) => h.deposit !== null || h.sale_price !== null);
  // 금액이 있을 때만 설명을 붙인다 (청약홈 임대: 최고 보증금)
  const amountNote = (type ? [type] : houseTypes).find((h) => h.deposit !== null && h.amount_note !== null && !/^공고문 (확인|참조)$/.test(h.amount_note))?.amount_note ?? null;
  const timeline = steps(d, rounds, !!split);
  const meta = [card.region, card.houseType, d.supplyCount ? `${d.supplyCount.toLocaleString('ko-KR')}세대` : null]
    .filter(Boolean)
    .join(' · ');
  const sourceUrl = d.mobileUrl ?? d.card.detail_url;
  const surface = [styles.card, { backgroundColor: c.bg }];
  const name = noticeName(card.title);
  const facts = figures(card);
  const hasStrip = periodWeeks(card.startsAt, card.endsAt) !== null;

  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
    <StatusBar style={past && scheme === 'dark' ? 'light' : 'dark'} />
    <ScrollView
      contentInsetAdjustmentBehavior="never"
      scrollEventThrottle={16}
      onScroll={(e) => {
        const next = e.nativeEvent.contentOffset.y > size.hero - insets.top - spacing['4xl'] * 2;
        if (next !== past) setPast(next);
      }}>
      <HomeArt notice={card} style={styles.art} />
      <View style={[styles.content, { backgroundColor: c.surface }]}>
      <View style={styles.head}>
        <AppText variant="title1" accessibilityRole="header">
          {name}
        </AppText>
        <AppText variant="callout" tone="textSecondary">
          {[meta, card.agency].filter(Boolean).join(' · ')}
        </AppText>
        {name !== card.title ? (
          <AppText variant="footnote" tone="textTertiary">
            {card.title}
          </AppText>
        ) : null}
      </View>

      {facts.length ? (
        <View style={[styles.facts, { borderColor: c.separator }]}>
          {facts.map((f, i) => (
            <View key={f.label} style={[styles.fact, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth * 2, borderLeftColor: c.separator }]} accessible accessibilityLabel={`${f.label} ${f.value}`}>
              <AppText variant="cardTitle" numeric style={styles.center}>
                {f.value}
              </AppText>
              <AppText variant="footnote" tone="textSecondary">
                {f.label}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      <Match d={d} now={now} />

      <View style={styles.section}>
        <AppText variant="title3" accessibilityRole="header">
          {hasStrip && card.startsAt && card.endsAt ? periodText(card.startsAt, card.endsAt) : '일정'}
        </AppText>
        <PeriodStrip startsAt={card.startsAt} endsAt={card.endsAt} />
        {d.earlyClosePossible ? (
          <AppText variant="subhead" tone="urgent">
            선착순이라 일찍 마감될 수 있어요
          </AppText>
        ) : null}
        <View style={surface}>
          {timeline.length ? (
            <Timeline rounds={timeline} now={now} />
          ) : (
            <AppText variant="subhead" tone="textTertiary">
              일정이 나오면 알려 드릴게요
            </AppText>
          )}
        </View>
      </View>

      {split && group ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            {`단지 ${split.groups.length}곳`}
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
            {split.groups.map((g, i) => (
              <Chip
                key={g.unit.id}
                label={g.name}
                selected={g === group}
                onPress={() => {
                  setGroupIdx(i);
                  setTypeId(null);
                }}
              />
            ))}
          </ScrollView>
          <AppText variant="subhead" tone="textSecondary">
            {[group.unit.region_sigungu, group.unit.supply_count ? `${group.unit.supply_count.toLocaleString('ko-KR')}세대 공급` : null]
              .filter(Boolean)
              .join(' · ') || '단지마다 일정·금액·자료가 달라요'}
          </AppText>
        </View>
      ) : null}

      <View style={styles.section}>
        <AppText variant="title3" accessibilityRole="header">
          {typeName !== null && price.basis === 'type' ? `${typeName} 금액` : '금액'}
        </AppText>
        <View style={surface}>
          {price.lines.length ? (
            <View style={styles.prices}>
              {price.lines.map((p) => (
                <Money key={p.label} {...p} big={false} />
              ))}
            </View>
          ) : (
            <AppText variant="subhead" tone="textTertiary">
              금액은 공고문에서 확인해 주세요
            </AppText>
          )}
          {typeUnknown && price.basis === 'overall' ? (
            <AppText variant="footnote" tone="textSecondary" accessibilityLiveRegion="polite">
              {`${typeName} 금액은 공고문에서 확인해 주세요. 위 금액은 ${group && !fromNotice ? '단지' : '공고'} 전체 기준이에요`}
            </AppText>
          ) : fromNotice && price.lines.length ? (
            <AppText variant="footnote" tone="textSecondary">
              이 단지만의 금액은 아직 몰라요. 위 금액은 공고에 나온 단지 전체 기준이에요
            </AppText>
          ) : null}
          {!type && houseTypes.length > 1 && anyTypeAmount && price.lines.some((p) => p.max !== null && p.max > p.min) ? (
            <AppText variant="footnote" tone="textTertiary">
              주택형마다 달라요. 아래에서 주택형을 고르면 그 금액을 보여 드려요
            </AppText>
          ) : null}
          {amountNote ? (
            <AppText variant="footnote" tone="textTertiary">
              {amountNote}
            </AppText>
          ) : null}
          {d.webAmounts && price.lines.length ? (
            <AppText variant="footnote" tone="textTertiary">
              금액 출처: 마이홈포털
            </AppText>
          ) : null}
          {!type && houseTypes.length === 0 && d.pdfAmounts.length ? <PdfAmounts rows={d.pdfAmounts} /> : null}
        </View>
      </View>

      {houseTypes.length ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            주택형
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
            {houseTypes.map((h, i) => (
              <Chip key={h.id} label={typeLabel(h, i)} selected={h.id === typeId} onPress={() => setTypeId(h.id === typeId ? null : h.id)} />
            ))}
          </ScrollView>
          {type ? (
            <AppText variant="subhead" tone="textSecondary">
              {[type.exclusive_area !== null && `전용 ${areaLabel(type)} (${toPyeong(type.exclusive_area)}평)`, type.supply_households !== null && `${type.supply_households}세대 공급`]
                .filter(Boolean)
                .join(' · ') || '면적·세대수는 공고문에서 확인해 주세요'}
            </AppText>
          ) : null}
        </View>
      ) : null}

      <Chance d={d} now={now} />

      {info.phase === 'closed' ? null : <Alerts id={d.card.id} startsAt={card.startsAt} endsAt={card.endsAt} now={now} />}

      <Files title={null} files={commonFiles} />
      {group ? <Files title={group.name} files={group.files} /> : null}

      {d.contact ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            문의
          </AppText>
          <View style={[surface, styles.list]}>
            <View style={styles.fileRow}>
              <Icon name="phone" size={textStyle('body').fontSize} tintColor={c.textSecondary} />
              <AppText variant="body" tone="textSecondary" selectable style={styles.grow}>
                {d.contact}
              </AppText>
            </View>
          </View>
        </View>
      ) : null}

      <Button
        variant="secondary"
        icon={inCompare ? 'checkmark' : 'square.split.2x1'}
        label={inCompare ? `비교에 담았어요 (${compare.length}/${COMPARE_MAX})` : '비교에 담기'}
        onPress={() => {
          if (!toggleCompare(d.card.id)) {
            Alert.alert(`비교는 ${COMPARE_MAX}개까지예요`, '관심 탭에서 하나를 빼고 다시 담아 주세요.');
            return;
          }
          void Haptics.selectionAsync();
        }}
      />
      <Button
        variant="plain"
        compact
        label={isDismissed ? '추천에 다시 보이기' : '관심 없어요'}
        accessibilityHint={isDismissed ? '추천 홈에 다시 보여 줘요' : '추천에서 숨기고, 비슷한 공고는 덜 보여 드려요'}
        onPress={() => {
          if (isDismissed) undoDismiss(d.card.id);
          else dismissNotice(d.card.id);
          void Haptics.selectionAsync();
        }}
      />
      {isDismissed ? (
        <AppText variant="footnote" tone="textSecondary" style={styles.center} accessibilityLiveRegion="polite">
          추천에서 숨긴 공고예요
        </AppText>
      ) : null}
      <AppText variant="caption" tone="textTertiary" style={styles.center}>
        정확한 자격·금액·일정은 기관 공고문이 기준이에요
      </AppText>
      </View>
    </ScrollView>
    <TopBar title={past ? name : null} id={d.card.id} shareText={[name, sourceUrl].filter(Boolean).join('\n')} />
    <ActionBar id={d.card.id} info={info} startsAt={card.startsAt} endsAt={card.endsAt} sourceUrl={sourceUrl} />
    </View>
  );
}

/** 아래에 늘 보이는 바: 언제까지인지 한 줄, 그 아래 [알림 받기][신청하러 가기]. 접수 전에는 알림이, 그 뒤에는 신청이 주 행동(파랑) */
function ActionBar({ id, info, startsAt, endsAt, sourceUrl }: { id: string; info: DdayInfo; startsAt: string | null; endsAt: string | null; sourceUrl: string | null }) {
  const { c } = useTokens();
  const insets = useSafeAreaInsets();
  const { on, busy, error, turnOn } = useAlerts(id);
  const status = statusText(info, startsAt);
  const canAlert = info.phase !== 'closed' && !PUSH_UNAVAILABLE;
  const alertFirst = canAlert && !on && (info.phase === 'upcoming' || !sourceUrl);
  const when = info.phase === 'upcoming' && info.days ? `${info.days}일 뒤 시작` : status.text;
  if (!canAlert && !sourceUrl) return null;
  return (
    <View style={[styles.action, { backgroundColor: c.surface, borderTopColor: c.separator, paddingBottom: insets.bottom + spacing.md }]}>
      <View style={styles.actionText}>
        <AppText variant="headline" tone={status.tone === 'urgent' ? 'urgent' : 'text'} numeric maxFontSizeMultiplier={1.3}>
          {when}
        </AppText>
        {endsAt && info.phase !== 'closed' && info.days !== 0 ? (
          <AppText variant="footnote" tone="textSecondary" numeric maxFontSizeMultiplier={1.3}>
            {`${shortDate(endsAt)} 마감`}
          </AppText>
        ) : null}
      </View>
      {error ? (
        <AppText variant="footnote" tone="urgent" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <View style={styles.actionButtons}>
        {canAlert ? (
          <View style={styles.grow}>
            <Button
              variant={alertFirst ? 'primary' : 'secondary'}
              icon={on ? 'bell.fill' : 'bell'}
              label={busy ? '켜는 중…' : on ? '알림 켜짐' : '알림 받기'}
              accessibilityHint={on ? '알림 시점을 고르거나 꺼요' : undefined}
              disabled={busy}
              onPress={() => (on ? router.push({ pathname: '/alerts', params: { id } }) : void turnOn())}
            />
          </View>
        ) : null}
        {sourceUrl ? (
          <View style={styles.grow}>
            <Button
              variant={alertFirst ? 'secondary' : 'primary'}
              label={info.phase === 'open' || info.phase === 'urgent' ? '신청하러 가기' : '공고 원문 보기'}
              accessibilityHint="기관 사이트에서 열려요"
              onPress={() => {
                open(sourceUrl);
                void logEvent(id, 'apply_click');
              }}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** 처음에 보여 줄 파일 수. 사진·양식이 많은 공고가 화면을 다 차지하지 않게 */
const FILES_SHOWN = 3;

/** 첨부: 모집공고문을 따로 앞에 두고 나머지는 종류별로 묶는다. title은 여러 단지 공고의 단지 이름 */
function Files({ title, files }: { title: string | null; files: readonly FileRow[] }) {
  if (!files.length) return null;
  const by = splitFiles(files);
  const extras = EXTRA_FILE_GROUPS.filter((g) => by[g].length > 0);
  return (
    <>
      {by.notice.length ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            {title ? `${title} 공고문` : FILE_GROUP_LABEL.notice}
          </AppText>
          <FileCard files={by.notice} />
        </View>
      ) : null}
      {extras.length ? (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            {title ? `${title} 자료` : '첨부 자료'}
          </AppText>
          {extras.map((g) => (
            <View key={g} style={styles.fileGroup}>
              <AppText variant="footnote" tone="textSecondary" numeric>
                {`${FILE_GROUP_LABEL[g]} ${by[g].length}개`}
              </AppText>
              <FileCard files={by[g]} />
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

function FileCard({ files }: { files: readonly FileRow[] }) {
  const { c } = useTokens();
  const [all, setAll] = useState(false);
  // 하나만 남기고 접지 않는다
  const collapsed = !all && files.length > FILES_SHOWN + 1;
  const list = collapsed ? files.slice(0, FILES_SHOWN) : files;
  return (
    <View style={[styles.card, { backgroundColor: c.bg }, styles.list]}>
      {list.map((f, i) => (
        <FileLink key={f.id} f={f} first={i === 0} />
      ))}
      {collapsed ? (
        <PressableScale
          onPress={() => setAll(true)}
          accessibilityRole="button"
          accessibilityLabel={`${files.length - FILES_SHOWN}개 더 보기`}
          style={[styles.fileRow, styles.more, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator }]}>
          <AppText variant="subhead" tone="accentText" numeric>
            {`${files.length - FILES_SHOWN}개 더 보기`}
          </AppText>
        </PressableScale>
      ) : null}
    </View>
  );
}

/** 첨부 한 줄: 누르면 브라우저로 연다. 사진은 사진 아이콘 */
function FileLink({ f, first }: { f: FileRow; first: boolean }) {
  const { c } = useTokens();
  const { title, type } = fileLabel(f);
  return (
    <PressableScale
      onPress={() => open(f.url)}
      accessibilityRole="link"
      accessibilityLabel={`${[title, type].filter(Boolean).join(', ')} 열기`}
      style={[styles.fileRow, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator }]}>
      <Icon name={f.kind === 'image' ? 'photo' : 'doc.text'} size={textStyle('body').fontSize} tintColor={c.accentText} />
      <AppText variant="body" numberOfLines={2} style={styles.grow}>
        {title}
      </AppText>
      {type ? (
        <AppText variant="footnote" tone="textTertiary">
          {type}
        </AppText>
      ) : null}
      <Icon name="arrow.up.right" size={textStyle('footnote').fontSize} tintColor={c.textTertiary} />
    </PressableScale>
  );
}

/** 알림 켜기 (M7): 권한이 없으면 먼저 안내 시트, 거절했으면 설정으로 */
function useAlerts(id: string) {
  const push = usePush();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnOn = async () => {
    setBusy(true);
    setError(null);
    try {
      const p = await getPermission();
      if (p === 'undetermined') {
        router.push({ pathname: '/push-primer', params: { id } });
        return;
      }
      if (p === 'denied') {
        Alert.alert('알림이 꺼져 있어요', '설정에서 집알림의 알림을 허용해 주세요.', [
          { text: '취소', style: 'cancel' },
          { text: '설정 열기', onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      await enableAlerts(id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError(e instanceof Error ? e.message : '알림을 켜지 못했어요');
    } finally {
      setBusy(false);
    }
  };
  return { on: push.subs.has(id), push, busy, error, turnOn };
}

function Alerts({ id, startsAt, endsAt, now }: { id: string; startsAt: string | null; endsAt: string | null; now: Date }) {
  const { on, push, busy, error, turnOn } = useAlerts(id);
  const left = remainingOffsets(effectiveOffsets(push, id), startsAt, endsAt, now);
  return (
    <AlertCard
      on={on}
      summary={left.length ? `${offsetSummary(left)}에 알려 드려요` : '접수 일정이 바뀌면 알려 드려요'}
      unavailable={PUSH_UNAVAILABLE}
      busy={busy}
      error={error}
      onTurnOn={() => void turnOn()}
      onChange={() => router.push({ pathname: '/alerts', params: { id } })}
    />
  );
}

/** 나와 맞는지: 프로필이 있으면 계층별 조건과 비교, 없으면 온보딩으로 안내 */
function Match({ d, now }: { d: NoticeDetail; now: Date }) {
  const { c } = useTokens();
  const state = useProfile();
  const profile = state.status === 'ready' ? state.profile : null;
  if (state.status === 'loading') return null;
  const surface = [styles.card, { backgroundColor: c.bg }];
  const result = profile ? evaluateNotice(toRecoProfile(profile), { title: d.card.title, eligibility: d.eligibility.length ? d.eligibility : null }, now) : null;
  return (
    <View style={styles.section}>
      <View style={[!result && surface, styles.match]}>
        {result ? (
          <>
            <EligibilityList
              status={result.status}
              reasons={result.reasons}
              basis={result.group && result.group !== 'general' ? `${GROUP_LABEL[result.group]} 계층 기준` : null}
            />
            <AppText variant="footnote" tone="textTertiary">
              {RECO_DISCLAIMER}
            </AppText>
          </>
        ) : (
          <>
            <AppText variant="title3" accessibilityRole="header">
              내가 넣을 수 있는 집일까요?
            </AppText>
            <AppText variant="subhead" tone="textSecondary">
              조건을 알려 주면 이 공고가 나와 맞는지 확인해 드려요
            </AppText>
            <Button variant="secondary" compact label="내 조건 알려 주기" onPress={() => router.push('/onboarding')} />
          </>
        )}
      </View>
    </View>
  );
}

const CHANCE_TONE: Record<ChanceLevel, 'open' | 'upcoming' | 'accentText' | 'urgent'> = {
  high: 'open',
  medium: 'upcoming',
  low: 'accentText',
  very_low: 'urgent',
};
const CHANCE_STEPS: ChanceLevel[] = ['very_low', 'low', 'medium', 'high'];

const fmtRate = (r: number) => `${r < 10 ? Math.round(r * 10) / 10 : Math.round(r)}:1`;
const fmtYm = (d: string) => `${Number(d.slice(2, 4))}년 ${Number(d.slice(5, 7))}월`;

function chanceBasis(r: ChanceResult): string {
  if (r.basis === 'self') return `이 공고의 실제 접수 결과예요 · ${r.kind} 공급 ${fmtRate(r.rate)}`;
  const span = r.minRate !== null && r.maxRate !== null && r.maxRate > r.minRate ? ` (${fmtRate(r.minRate)}~${fmtRate(r.maxRate)})` : '';
  const when = r.fromDate && r.toDate ? ` · ${fmtYm(r.fromDate)}${fmtYm(r.toDate) !== fmtYm(r.fromDate) ? `~${fmtYm(r.toDate)}` : ''}` : '';
  return `${r.areaLabel ?? '같은 지역'} 비슷한 지난 공고 ${r.notices}건의 ${r.kind} 공급 경쟁률 ${fmtRate(r.rate)}${span}${when}`;
}

/** 당첨 가능성: 청약홈 경쟁률(이 공고의 실제 결과 또는 같은 지역 비슷한 지난 공고)로 어림한다. 자료가 없으면 그리지 않는다 */
function Chance({ d, now }: { d: NoticeDetail; now: Date }) {
  const { c } = useTokens();
  const state = useProfile();
  if (state.status === 'loading' || !d.chance.length) return null;
  const profile = state.status === 'ready' && state.profile ? toRecoProfile(state.profile) : null;
  const r = estimateChance(d.chance, profile, now);
  if (!r) return null;
  const tone = CHANCE_TONE[r.level];
  const step = CHANCE_STEPS.indexOf(r.level);
  const surface = [styles.card, { backgroundColor: c.bg }];
  const headline =
    r.oneIn !== null ? `대략 ${r.oneIn.toLocaleString('ko-KR')}명 중 1명` : r.rate < 1 ? '신청자가 공급보다 적었어요' : '신청자와 공급 세대 수가 비슷했어요';
  const knowsKinds = userKinds(profile, now).length > 0;
  return (
    <View style={styles.section}>
      <AppText variant="title3" accessibilityRole="header">
        당첨 가능성
      </AppText>
      <View style={[surface, styles.match]} accessible accessibilityLabel={`당첨 가능성 ${CHANCE_LABEL[r.level]}. ${headline}. ${chanceBasis(r)}`}>
        <View style={styles.chanceHead}>
          <View style={styles.grow}>
            <AppText variant="title2" tone={tone}>
              {CHANCE_LABEL[r.level]}
            </AppText>
            <AppText variant="subhead" numeric>
              {headline}
            </AppText>
          </View>
          <View style={[styles.pill, { backgroundColor: c.accentSoft }]}>
            <AppText variant="caption" tone="accentText">
              {r.personal ? `내 조건 · ${r.kind}` : `${r.kind} 공급 기준`}
            </AppText>
          </View>
        </View>
        <View style={styles.meter}>
          {CHANCE_STEPS.map((s, i) => (
            <View key={s} style={[styles.meterStep, { backgroundColor: i <= step ? c[tone] : c.separator }]} />
          ))}
        </View>
        <AppText variant="footnote" tone="textSecondary" numeric>
          {chanceBasis(r)}
        </AppText>
        {r.others.length ? (
          <AppText variant="footnote" tone="textTertiary" numeric>
            {`다른 공급 · ${r.others
              .slice(0, 3)
              .map((o) => `${o.kind} ${fmtRate(o.rate)}`)
              .join(' · ')}`}
          </AppText>
        ) : null}
        {!knowsKinds && r.others.length ? (
          <AppText variant="footnote" tone="textTertiary">
            나이·결혼 여부를 알려 주면 청년·신혼부부 공급 기준으로 보여 드려요
          </AppText>
        ) : null}
        <AppText variant="footnote" tone="textTertiary">
          지난 경쟁률로 어림한 참고 값이에요. 가점·순위·추첨 방식에 따라 실제와 달라요
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chanceHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  meter: { flexDirection: 'row', gap: spacing.xs },
  meterStep: { flex: 1, height: spacing.xs, borderRadius: radius.pill },
  match: { gap: spacing.lg },
  fill: { flex: 1 },
  art: { width: '100%', height: size.hero },
  // 그림 위로 둥근 시트가 겹쳐 올라온다
  content: {
    marginTop: -spacing['3xl'],
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderCurve: 'continuous',
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing['3xl'],
    gap: spacing['3xl'],
  },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  facts: { flexDirection: 'row', paddingVertical: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  fact: { flex: 1, alignItems: 'center', gap: spacing.xs / 2, paddingHorizontal: spacing.xs },
  action: { gap: spacing.sm, paddingHorizontal: layout.screenPadding, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  actionText: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  actionButtons: { flexDirection: 'row', gap: spacing.md },
  head: { gap: spacing.sm },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: radius.pill, borderCurve: 'continuous' },
  card: { borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.xl, gap: spacing.sm },
  section: { gap: spacing.md },
  prices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing['2xl'], rowGap: spacing.md },
  bleed: { marginHorizontal: -layout.screenPadding },
  chips: { gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  list: { paddingVertical: 0, gap: 0 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: layout.minTouch, paddingVertical: spacing.md },
  grow: { flex: 1 },
  fileGroup: { gap: spacing.sm },
  more: { justifyContent: 'center' },
  pdfRows: { marginTop: spacing.md, gap: spacing.xs },
  pdfRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm },
  pdfMoney: { flexShrink: 1, textAlign: 'right' },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: layout.screenPadding },
  center: { textAlign: 'center' },
});
