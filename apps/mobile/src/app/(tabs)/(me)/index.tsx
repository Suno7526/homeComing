// 내 정보 (M6·M7): 답한 조건 요약 → 하나씩 고치기(온보딩 한 질문만), 처음부터 다시, 알림 기본 시점, 내 정보 모두 지우기.
// iOS 설정 앱처럼 묶음 카드 + 오른쪽 값·꺾쇠. 표·테두리 없이 구분선만 아주 옅게.
import {
  answeredCount,
  ASSET_OPTIONS,
  CAR_OPTIONS,
  CHILDREN_OPTIONS,
  DEPOSIT_OPTIONS,
  formatWon,
  HOMELESS_OPTIONS,
  HOUSEHOLD_OPTIONS,
  incomeOptions,
  layout,
  MARITAL_OPTIONS,
  offsetSummary,
  ONBOARDING_STEPS,
  optionLabel,
  radius,
  RENT_OPTIONS,
  SIDO_OPTIONS,
  sidoShort,
  size,
  spacing,
  SUBSCRIPTION_OPTIONS,
  TYPE_OPTIONS,
  type ProfileAnswers,
  type StepId,
} from '@homecoming/shared';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { recoConfig, urbanWorkerIncome } from '@homecoming/reco';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { APPEARANCE_OPTIONS, setAppearance, useAppearanceMode } from '@/data/appearance';
import { COLD_START_EVENTS, setPersonalize, useBehavior, usePersonalize } from '@/data/behavior';
import { clearDismissed, useCollections } from '@/data/collections';
import { deleteMyData, useProfile } from '@/data/profile';
import { PUSH_UNAVAILABLE, usePush } from '@/data/push';
import { AppText, Button, Chip, PressableScale, useTokens, Icon } from '@/ui';

const SHORT_TITLE: Record<StepId, string> = {
  birth: '출생연도',
  marital: '결혼',
  children: '자녀',
  household: '가구원',
  homeless: '주택 소유',
  income: '소득',
  assets: '총자산',
  car: '자동차',
  subscription: '청약통장',
  residence: '사는 곳',
  regions: '살고 싶은 곳',
  types: '관심 주택',
  budget: '예산',
};

function valueOf(id: StepId, a: ProfileAnswers): string | null {
  switch (id) {
    case 'birth':
      return a.birth_year ? `${a.birth_year}년생` : null;
    case 'marital': {
      const m = optionLabel(MARITAL_OPTIONS, a.marital_status);
      return m && a.marital_status === 'married' && a.marriage_years ? `기혼 · ${a.marriage_years > 7 ? '7년 넘음' : `${a.marriage_years}년 이내`}` : m;
    }
    case 'children':
      return [optionLabel(CHILDREN_OPTIONS, a.children_count), a.children_count && a.recent_births ? '2023.3.28 이후 출생 있음' : null].filter(Boolean).join(' · ') || null;
    case 'household':
      return optionLabel(HOUSEHOLD_OPTIONS, a.household_size);
    case 'homeless':
      return optionLabel(HOMELESS_OPTIONS, a.is_homeless);
    case 'income':
      return [a.dual_income ? '맞벌이' : null, optionLabel(incomeOptions(a.household_size === null ? null : urbanWorkerIncome(a.household_size)), a.monthly_income_bracket)].filter(Boolean).join(' · ') || null;
    case 'assets':
      // 예전 구간(2억 5,400만 원)으로 저장한 프로필은 금액으로 보여 준다
      return optionLabel(ASSET_OPTIONS, a.total_assets_bracket) ?? (a.total_assets_bracket === null ? null : `${formatWon(a.total_assets_bracket * 10_000)} 이하`);
    case 'car':
      return optionLabel(CAR_OPTIONS, a.car_value_bracket);
    case 'subscription':
      return a.has_subscription_account === false ? '없어요' : optionLabel(SUBSCRIPTION_OPTIONS, a.subscription_months);
    case 'residence':
      return optionLabel(SIDO_OPTIONS, a.residence_sido);
    case 'regions':
      return a.preferred_regions.length ? a.preferred_regions.map((r) => sidoShort(r)).join(', ') : null;
    case 'types':
      return a.preferred_types.length ? a.preferred_types.map((t) => optionLabel(TYPE_OPTIONS, t) ?? t).join(', ') : null;
    case 'budget': {
      const d = a.budget_deposit_max === null ? null : (optionLabel(DEPOSIT_OPTIONS, a.budget_deposit_max) ?? formatWon(a.budget_deposit_max));
      const r = a.budget_rent_max === null ? null : (optionLabel(RENT_OPTIONS, a.budget_rent_max) ?? formatWon(a.budget_rent_max));
      return [d && `보증금 ${d}`, r && `월세 ${r}`].filter(Boolean).join(' · ') || null;
    }
  }
}

export default function Me() {
  const state = useProfile();
  const push = usePush();
  const { c } = useTokens();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator color={c.textSecondary} />
      </View>
    );
  }
  const profile = state.status === 'ready' ? state.profile : null;

  const remove = async () => {
    setDeleting(true);
    setError(null);
    try {
      await deleteMyData();
    } catch (e) {
      setError(e instanceof Error ? e.message : '지우지 못했어요');
    } finally {
      setDeleting(false);
    }
  };
  const confirmRemove = () => {
    const title = '내 정보를 모두 지울까요?';
    const body = '답한 조건과 관심·알림 설정이 서버에서 지워지고 되돌릴 수 없어요.';
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`${title}\n${body}`)) void remove();
      return;
    }
    Alert.alert(title, body, [
      { text: '취소', style: 'cancel' },
      { text: '모두 지우기', style: 'destructive', onPress: () => void remove() },
    ]);
  };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      {profile ? (
        <>
          <AppText variant="subhead" tone="textSecondary">
            {`질문 ${ONBOARDING_STEPS.length}개 중 ${answeredCount(profile)}개에 답했어요. 눌러서 고칠 수 있어요.`}
          </AppText>
          <View style={[styles.group, { backgroundColor: c.surface }]}>
            {ONBOARDING_STEPS.map((s, i) => (
              <Row
                key={s.id}
                title={SHORT_TITLE[s.id]}
                value={valueOf(s.id, profile)}
                last={i === ONBOARDING_STEPS.length - 1}
                onPress={() => router.push({ pathname: '/onboarding', params: { step: s.id, edit: '1' } })}
              />
            ))}
          </View>
          <Button variant="secondary" label="처음부터 다시 답하기" onPress={() => router.push('/onboarding')} />
        </>
      ) : (
        <View style={[styles.empty, { backgroundColor: c.accentSoft }]}>
          <AppText variant="title2">아직 알려 준 조건이 없어요</AppText>
          <AppText variant="subhead" tone="textSecondary">
            조건을 알려 주면 신청할 수 있어 보이는 공고만 골라 드려요. 이름이나 연락처는 묻지 않아요.
          </AppText>
          <Button label="내 조건 알려 주기" onPress={() => router.push('/onboarding')} />
        </View>
      )}

      <Personalize />

      <ScreenMode />

      <View style={styles.section}>
        <AppText variant="title3" accessibilityRole="header">
          알림
        </AppText>
        <View style={[styles.group, { backgroundColor: c.surface }]}>
          <Row title="기본 알림 시점" value={offsetSummary(push.defaults)} last={false} onPress={() => router.push('/alerts')} />
          <View style={styles.row} accessible accessibilityLabel={`알림 받는 공고 ${push.subs.size}개`}>
            <AppText variant="body">알림 받는 공고</AppText>
            <AppText variant="body" tone="textSecondary" style={styles.count}>
              {`${push.subs.size}개`}
            </AppText>
          </View>
        </View>
        {PUSH_UNAVAILABLE ? (
          <AppText variant="footnote" tone="textTertiary">
            {PUSH_UNAVAILABLE}
          </AppText>
        ) : null}
      </View>

      <View style={styles.section}>
        <AppText variant="footnote" tone="textSecondary">
          소득·자산은 구간만 저장해요. 조건은 추천에만 쓰고, 언제든 모두 지울 수 있어요.
        </AppText>
        {/* 프로필이 없어도 알림 설정·이벤트가 남아 있을 수 있어 늘 보인다 */}
        <Button variant="plain" label={deleting ? '지우는 중…' : '내 정보 모두 지우기'} onPress={confirmRemove} disabled={deleting} />

        {error ? (
          <AppText variant="footnote" tone="urgent" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
      </View>

      <AppInfo />

      {__DEV__ ? <Button variant="plain" compact label="디자인 미리보기 (개발용)" onPress={() => router.push('/design')} /> : null}
    </ScrollView>
  );
}

/** 앱 정보 (M10): 처리방침, 공식 앱이 아니라는 안내와 정보 출처, 버전 */
function AppInfo() {
  const { c } = useTokens();
  const version = Constants.expoConfig?.version;
  return (
    <View style={styles.section}>
      <AppText variant="title3" accessibilityRole="header">
        앱 정보
      </AppText>
      <View style={[styles.group, { backgroundColor: c.surface }]}>
        <PressableScale onPress={() => router.push('/privacy')} accessibilityRole="link" style={styles.row}>
          <AppText variant="body" style={styles.grow}>
            개인정보 처리방침
          </AppText>
          <Icon name="chevron.right" size={size.dot * 2} tintColor={c.textTertiary} weight="semibold" />
        </PressableScale>
      </View>
      <AppText variant="footnote" tone="textSecondary">
        집알림은 정부·공공기관의 공식 앱이 아니에요. 공고는 공공데이터포털(마이홈·LH)과 SH·GH·서울 청년안심주택 등 기관이 공개한 정보를 모아 보여 줘요. 신청 전에는 기관
        공고문 원문을 꼭 확인해 주세요.
      </AppText>
      {version ? (
        <AppText variant="footnote" tone="textTertiary">
          {`버전 ${version}`}
        </AppText>
      ) : null}
    </View>
  );
}

/** 행동 기반 보정 켜고 끄기 + 지금 몇 건이 쌓였는지 (M9) */
function Personalize() {
  const { c } = useTokens();
  const [now] = useState(() => new Date());
  const on = usePersonalize();
  const behavior = useBehavior(now);
  const { dismissed } = useCollections();
  const confirmShowAll = () => {
    const title = `숨긴 공고 ${dismissed.length}개를 다시 보여 줄까요?`;
    const body = '추천 홈에 다시 나오고, 숨겨서 내려갔던 비슷한 공고의 순서도 돌아와요.';
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`${title}\n${body}`)) clearDismissed();
      return;
    }
    Alert.alert(title, body, [
      { text: '취소', style: 'cancel' },
      { text: '모두 다시 보기', onPress: clearDismissed },
    ]);
  };
  const pct = Math.round(recoConfig.behavior.maxAdjust * 100);
  const count = behavior.status === 'ready' ? behavior.eventCount : null;
  const note =
    on === false
      ? '꺼져 있어요. 새 활동을 기록하지 않고, 추천 순서에도 쓰지 않아요.'
      : count !== null && count >= COLD_START_EVENTS
        ? `본 공고·관심·비교·숨김을 바탕으로 추천 순서를 최대 ${pct}%까지 조정하고 있어요. 최근 활동 ${count}건.`
        : `본 공고·관심·비교·숨김이 ${COLD_START_EVENTS}건 넘게 쌓이면 추천 순서를 최대 ${pct}%까지 조정해요.${count !== null ? ` 지금 ${count}건.` : ''}`;

  return (
    <View style={styles.section}>
      <AppText variant="title3" accessibilityRole="header">
        추천
      </AppText>
      <View style={[styles.group, { backgroundColor: c.surface }]}>
        <View style={[styles.row, { borderBottomColor: c.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
          <AppText variant="body" style={styles.grow}>
            내 활동 반영
          </AppText>
          <Switch
            value={on ?? true}
            disabled={on === null}
            onValueChange={(v) => void setPersonalize(v)}
            trackColor={{ true: c.accent, false: Platform.OS === 'ios' ? undefined : c.muted }}
            // iOS는 기본 흰 손잡이 그대로, Android·웹 기본(청록)은 토큰 색으로.
            // 웹은 켜진 손잡이 색이 activeThumbColor(react-native-web 전용, RN 타입에 없음)
            thumbColor={Platform.OS === 'ios' ? undefined : c.onAccent}
            {...(Platform.OS === 'web' ? ({ activeThumbColor: c.onAccent } as object) : null)}
            testID="personalize-switch"
            accessibilityLabel="내 활동 반영"
            accessibilityHint="본 공고와 관심 기록으로 추천 순서를 조정해요"
          />
        </View>
        <PressableScale
          onPress={confirmShowAll}
          disabled={dismissed.length === 0}
          accessibilityLabel={`숨긴 공고 ${dismissed.length}개`}
          accessibilityHint={dismissed.length > 0 ? '눌러서 모두 다시 보여요' : undefined}
          style={styles.row}>
          <AppText variant="body" style={styles.grow}>
            숨긴 공고
          </AppText>
          <AppText variant="body" tone={dismissed.length > 0 ? 'accentText' : 'textTertiary'}>
            {dismissed.length > 0 ? `${dismissed.length}개 · 모두 다시 보기` : '없음'}
          </AppText>
        </PressableScale>
      </View>
      <AppText variant="footnote" tone="textSecondary" accessibilityLiveRegion="polite">
        {note}
      </AppText>
    </View>
  );
}

/** 화면 모드: 기기 설정을 따르거나 라이트·다크로 고정. 기기에만 저장 */
function ScreenMode() {
  const mode = useAppearanceMode();
  return (
    <View style={styles.section}>
      <AppText variant="title3" accessibilityRole="header">
        화면
      </AppText>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {APPEARANCE_OPTIONS.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            selected={mode === o.value}
            onPress={() => {
              if (mode === o.value) return;
              void Haptics.selectionAsync();
              void setAppearance(o.value);
            }}
          />
        ))}
      </View>
      <AppText variant="footnote" tone="textSecondary">
        {mode === 'system' ? '휴대폰의 라이트·다크 설정을 따라가요.' : `휴대폰 설정과 상관없이 늘 ${mode === 'dark' ? '다크' : '라이트'} 모드로 보여요.`}
      </AppText>
    </View>
  );
}

function Row({ title, value, last, onPress }: { title: string; value: string | null; last: boolean; onPress: () => void }) {
  const { c } = useTokens();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={`${title}, ${value ?? '답하지 않음'}`}
      accessibilityHint="눌러서 고쳐요"
      style={[styles.row, !last && { borderBottomColor: c.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <AppText variant="body">{title}</AppText>
      <View style={styles.value}>
        <AppText variant="body" tone={value ? 'textSecondary' : 'textTertiary'} numberOfLines={1} style={styles.valueText}>
          {value ?? '답하지 않음'}
        </AppText>
        <Icon name="chevron.right" size={size.dot * 2} tintColor={c.textTertiary} weight="semibold" />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm, paddingBottom: spacing['4xl'], gap: spacing.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  group: { borderRadius: radius.lg, borderCurve: 'continuous', paddingLeft: spacing.lg, overflow: 'hidden' },
  row: {
    minHeight: layout.minTouch + spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingRight: spacing.lg,
    paddingVertical: spacing.md,
  },
  value: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm },
  valueText: { flexShrink: 1, textAlign: 'right' },
  count: { flex: 1, textAlign: 'right' },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', gap: spacing.sm },
  empty: { padding: spacing['2xl'], borderRadius: radius.xl, borderCurve: 'continuous', gap: spacing.md },
  section: { gap: spacing.sm, marginTop: spacing.lg },
});
