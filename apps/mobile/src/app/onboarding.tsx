// 온보딩 (M6): 한 화면에 질문 하나, 큰 선택 버튼, 언제든 건너뛰기, 진행 바 (DESIGN.md 4절).
// "내 정보"에서 질문 하나만 고칠 때도 이 화면을 쓴다 (?step=income&edit=1).
//
// 모션: 질문 넘김은 처음·가끔 보는 화면이라 표준 모션 (목적: 공간 일관성 — 앞으로는 오른쪽에서, 뒤로는 왼쪽에서).
// Reanimated 레이아웃 애니메이션, 등장 240ms·퇴장 180ms ease.out, transform·opacity만. 동작 줄이기면 페이드만.
import {
  ASSET_OPTIONS,
  CAR_OPTIONS,
  CHILDREN_OPTIONS,
  DEPOSIT_OPTIONS,
  DUAL_INCOME_OPTIONS,
  duration,
  EMPTY_ANSWERS,
  ease,
  HOMELESS_OPTIONS,
  HOUSEHOLD_OPTIONS,
  incomeOptions,
  isCouple,
  layout,
  MARITAL_OPTIONS,
  MARRIAGE_YEARS_OPTIONS,
  ONBOARDING_STEPS,
  parseBirthYear,
  RECENT_BIRTH_OPTIONS,
  RENT_OPTIONS,
  SIDO_OPTIONS,
  spacing,
  SUBSCRIPTION_OPTIONS,
  TYPE_OPTIONS,
  type Option,
  type ProfileAnswers,
  type StepId,
} from '@homecoming/shared';
import { urbanWorkerIncome } from '@homecoming/reco';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInLeft, FadeInRight, FadeOut, FadeOutLeft, FadeOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { saveProfile, skipOnboarding, useProfile } from '@/data/profile';
import { AppText, Button, Chip, Choice, NumberField, PressableScale, ProgressBar, useTokens } from '@/ui';

const easeOut = Easing.bezier(...ease.out);

function answered(id: StepId, a: ProfileAnswers): boolean {
  switch (id) {
    case 'birth':
      return a.birth_year !== null;
    case 'marital':
      return a.marital_status !== null && (a.marital_status !== 'married' || a.marriage_years !== null);
    case 'children':
      return a.children_count !== null;
    case 'household':
      return a.household_size !== null;
    case 'homeless':
      return a.is_homeless !== null;
    case 'income':
      return a.monthly_income_bracket !== null;
    case 'assets':
      return a.total_assets_bracket !== null;
    case 'car':
      return a.car_value_bracket !== null;
    case 'subscription':
      return a.subscription_months !== null || a.has_subscription_account !== null;
    case 'residence':
      return a.residence_sido !== null;
    case 'regions':
      return a.preferred_regions.length > 0;
    case 'types':
      return a.preferred_types.length > 0;
    case 'budget':
      return a.budget_deposit_max !== null || a.budget_rent_max !== null;
  }
}

/** 저장된 답을 다 불러온 뒤에만 질문을 연다. 먼저 열면 저장할 때 다른 답이 빈칸으로 덮인다 */
export default function Onboarding() {
  const state = useProfile();
  const { c } = useTokens();
  if (state.status === 'ready') return <Questions initial={state.profile ?? EMPTY_ANSWERS} />;
  return (
    <View style={[styles.waiting, { backgroundColor: c.bg }]}>
      {state.status === 'loading' ? (
        <ActivityIndicator color={c.textSecondary} />
      ) : (
        <>
          <AppText variant="headline">내 조건을 불러오지 못했어요</AppText>
          <Button variant="secondary" compact label="다시 시도" onPress={state.reload} />
          <Button variant="plain" label="닫기" onPress={() => router.back()} />
        </>
      )}
    </View>
  );
}

function Questions({ initial }: { initial: ProfileAnswers }) {
  const params = useLocalSearchParams<{ step?: string; edit?: string }>();
  const edit = params.edit === '1';
  const startIndex = Math.max(0, ONBOARDING_STEPS.findIndex((s) => s.id === params.step));
  const steps = edit ? [ONBOARDING_STEPS[startIndex]!] : ONBOARDING_STEPS;

  const [answers, setAnswers] = useState<ProfileAnswers>(initial);
  const [index, setIndex] = useState(0);
  const [forward, setForward] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { c, reduceMotion } = useTokens();
  const insets = useSafeAreaInsets();

  const step = steps[index]!;
  const last = index === steps.length - 1;
  const patch = (p: Partial<ProfileAnswers>) => setAnswers((a) => ({ ...a, ...p }));

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveProfile(answers);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요');
      setSaving(false);
    }
  };
  const next = () => {
    if (last) return void finish();
    setForward(true);
    setIndex((i) => i + 1);
  };
  const back = () => {
    setForward(false);
    setIndex((i) => Math.max(0, i - 1));
  };
  const later = async () => {
    if (!edit) await skipOnboarding();
    router.back();
  };

  const entering = reduceMotion
    ? FadeIn.duration(duration.small)
    : (forward ? FadeInRight : FadeInLeft).duration(duration.medium).easing(easeOut);
  const exiting = reduceMotion
    ? FadeOut.duration(duration.exit)
    : (forward ? FadeOutLeft : FadeOutRight).duration(duration.exit).easing(easeOut);

  const done = answered(step.id, answers);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.lg }]}>
      <View style={styles.top}>
        {index > 0 ? (
          <PressableScale onPress={back} accessibilityLabel="이전 질문" hitSlop={spacing.md} style={styles.topButton}>
            <AppText variant="callout" tone="accentText">
              이전
            </AppText>
          </PressableScale>
        ) : (
          <View style={styles.topButton} />
        )}
        <View style={styles.progress}>
          {edit ? null : <ProgressBar value={(index + 1) / steps.length} label={`질문 ${steps.length}개 중 ${index + 1}번째`} />}
        </View>
        <PressableScale onPress={() => void later()} accessibilityLabel={edit ? '닫기' : '나중에 할게요'} hitSlop={spacing.md} style={styles.topButton}>
          <AppText variant="callout" tone="textSecondary">
            {edit ? '닫기' : '나중에'}
          </AppText>
        </PressableScale>
      </View>

      <View style={styles.stage}>
        <Animated.View key={step.id} entering={entering} exiting={exiting} style={StyleSheet.absoluteFill}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.heading}>
              <AppText variant="title1" accessibilityRole="header">
                {step.title}
              </AppText>
              {step.caption ? (
                <AppText variant="subhead" tone="textSecondary">
                  {step.caption}
                </AppText>
              ) : null}
            </View>
            <StepBody id={step.id} answers={answers} patch={patch} onSubmit={done ? next : undefined} />
          </ScrollView>
        </Animated.View>
      </View>

      <View style={styles.bottom}>
        {error ? (
          <AppText variant="footnote" tone="urgent" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        <Button
          label={saving ? '저장하는 중…' : last ? (edit ? '저장' : '다 됐어요') : '다음'}
          onPress={next}
          disabled={saving || (!done && !last)}
        />
        {!last && !done ? (
          <Button label="이 질문 건너뛰기" variant="plain" onPress={next} />
        ) : (
          <View style={styles.plainSpacer} />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function StepBody({
  id,
  answers: a,
  patch,
  onSubmit,
}: {
  id: StepId;
  answers: ProfileAnswers;
  patch: (p: Partial<ProfileAnswers>) => void;
  onSubmit?: () => void;
}) {
  switch (id) {
    case 'birth':
      return <BirthStep value={a.birth_year} onChange={(y) => patch({ birth_year: y })} onSubmit={onSubmit} />;
    case 'marital':
      return (
        <View style={styles.group}>
          <Choices options={MARITAL_OPTIONS} value={a.marital_status} onChange={(v) => patch({ marital_status: v })} />
          {a.marital_status === 'married' ? (
            <View style={styles.sub}>
              <AppText variant="headline">결혼한 지 얼마나 됐어요?</AppText>
              <ChipGrid options={MARRIAGE_YEARS_OPTIONS} isOn={(v) => a.marriage_years === v} onToggle={(v) => patch({ marriage_years: v })} />
            </View>
          ) : null}
        </View>
      );
    case 'children':
      return (
        <View style={styles.group}>
          <Choices options={CHILDREN_OPTIONS} value={a.children_count} onChange={(v) => patch({ children_count: v, recent_births: v === 0 ? 0 : a.recent_births })} />
          {a.children_count ? (
            <View style={styles.sub}>
              <View style={styles.subHead}>
                <AppText variant="headline">2023년 3월 28일 이후에 태어난 아이는요?</AppText>
                <AppText variant="footnote" tone="textSecondary">
                  있으면 소득·자산 기준이 올라가요
                </AppText>
              </View>
              <ChipGrid
                options={RECENT_BIRTH_OPTIONS.filter((o) => o.value <= (a.children_count ?? 0))}
                isOn={(v) => a.recent_births === v}
                onToggle={(v) => patch({ recent_births: v })}
              />
            </View>
          ) : null}
        </View>
      );
    case 'household':
      return <Choices options={HOUSEHOLD_OPTIONS} value={a.household_size} onChange={(v) => patch({ household_size: v })} />;
    case 'homeless':
      return <Choices options={HOMELESS_OPTIONS} value={a.is_homeless} onChange={(v) => patch({ is_homeless: v })} />;
    case 'income':
      return (
        <View style={styles.group}>
          {isCouple(a) ? (
            <View style={styles.sub}>
              <View style={styles.subHead}>
                <AppText variant="headline">두 분 다 소득이 있어요?</AppText>
                <AppText variant="footnote" tone="textSecondary">
                  맞벌이면 신혼부부 소득 기준이 올라가요
                </AppText>
              </View>
              <ChipGrid options={DUAL_INCOME_OPTIONS} isOn={(v) => a.dual_income === v} onToggle={(v) => patch({ dual_income: v })} />
            </View>
          ) : null}
          <Choices
            options={incomeOptions(a.household_size === null ? null : urbanWorkerIncome(a.household_size))}
            value={a.monthly_income_bracket}
            onChange={(v) => patch({ monthly_income_bracket: v })}
          />
        </View>
      );
    case 'assets':
      return <Choices options={ASSET_OPTIONS} value={a.total_assets_bracket} onChange={(v) => patch({ total_assets_bracket: v })} />;
    case 'car':
      return <Choices options={CAR_OPTIONS} value={a.car_value_bracket} onChange={(v) => patch({ car_value_bracket: v })} />;
    case 'subscription': {
      const value = a.subscription_months ?? (a.has_subscription_account === false ? 0 : null);
      return (
        <Choices
          options={SUBSCRIPTION_OPTIONS}
          value={value}
          onChange={(v) => patch({ subscription_months: v, has_subscription_account: v > 0 })}
        />
      );
    }
    case 'residence':
      return <ChipGrid options={SIDO_OPTIONS} isOn={(v) => a.residence_sido === v} onToggle={(v) => patch({ residence_sido: v })} />;
    case 'regions':
      return (
        <ChipGrid
          options={SIDO_OPTIONS}
          isOn={(v) => a.preferred_regions.includes(v)}
          onToggle={(v) => patch({ preferred_regions: toggle(a.preferred_regions, v) })}
        />
      );
    case 'types':
      return (
        <ChipGrid
          options={TYPE_OPTIONS}
          isOn={(v) => a.preferred_types.includes(v)}
          onToggle={(v) => patch({ preferred_types: toggle(a.preferred_types, v) })}
        />
      );
    case 'budget':
      return (
        <View style={styles.group}>
          <View style={styles.sub}>
            <AppText variant="headline">보증금</AppText>
            <ChipGrid options={DEPOSIT_OPTIONS} isOn={(v) => a.budget_deposit_max === v} onToggle={(v) => patch({ budget_deposit_max: v })} />
          </View>
          <View style={styles.sub}>
            <AppText variant="headline">월세</AppText>
            <ChipGrid options={RENT_OPTIONS} isOn={(v) => a.budget_rent_max === v} onToggle={(v) => patch({ budget_rent_max: v })} />
          </View>
        </View>
      );
  }
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Choices<V>({ options, value, onChange }: { options: readonly Option<V>[]; value: V | null; onChange: (v: V) => void }) {
  return (
    <View style={styles.choices} accessibilityRole="radiogroup">
      {options.map((o) => (
        <Choice
          key={String(o.value)}
          label={o.label}
          hint={o.hint}
          selected={value === o.value}
          onPress={() => {
            void Haptics.selectionAsync();
            onChange(o.value);
          }}
        />
      ))}
    </View>
  );
}

function ChipGrid<V>({ options, isOn, onToggle }: { options: readonly Option<V>[]; isOn: (v: V) => boolean; onToggle: (v: V) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Chip key={String(o.value)} label={o.label} selected={isOn(o.value)} onPress={() => onToggle(o.value)} />
      ))}
    </View>
  );
}

function BirthStep({ value, onChange, onSubmit }: { value: number | null; onChange: (y: number | null) => void; onSubmit?: () => void }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const invalid = text.length === 4 && parseBirthYear(text, new Date()) === null;
  return (
    <NumberField
      value={text}
      onChangeText={(t) => {
        setText(t);
        onChange(parseBirthYear(t, new Date()));
      }}
      placeholder="1998"
      suffix="년생"
      maxLength={4}
      accessibilityLabel="출생연도 네 자리"
      error={invalid}
      message={invalid ? '태어난 해를 네 자리로 다시 확인해 주세요' : '만 나이는 생일에 따라 한 살 차이가 날 수 있어요'}
      onSubmitEditing={onSubmit}
    />
  );
}

const styles = StyleSheet.create({
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingHorizontal: layout.screenPadding, minHeight: layout.minTouch },
  topButton: { minWidth: layout.minTouch, minHeight: layout.minTouch, justifyContent: 'center' },
  progress: { flex: 1 },
  stage: { flex: 1 },
  content: { paddingHorizontal: layout.screenPadding, paddingTop: spacing['3xl'], paddingBottom: spacing['3xl'], gap: spacing['2xl'] },
  heading: { gap: spacing.sm },
  group: { gap: spacing['2xl'] },
  sub: { gap: spacing.md },
  subHead: { gap: spacing.xs },
  choices: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  bottom: { paddingHorizontal: layout.screenPadding, gap: spacing.xs },
  plainSpacer: { minHeight: layout.minTouch },
});
