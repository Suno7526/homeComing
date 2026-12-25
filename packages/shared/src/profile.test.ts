import { urbanWorkerIncome } from '../../reco/src/income';
import { recoConfig } from '../../reco/src/reco.config';
import {
  answeredCount,
  ASSET_OPTIONS,
  CAR_OPTIONS,
  EMPTY_ANSWERS,
  INCOME_OPTIONS,
  incomeOptions,
  normalizeAnswers,
  ONBOARDING_STEPS,
  optionLabel,
  parseBirthYear,
  SIDO_OPTIONS,
} from './profile';

const NOW = new Date('2026-12-20T03:00:00Z');

describe('온보딩 선택지', () => {
  it('소득·자산 구간 값이 추천 설정의 구간 상한과 같다', () => {
    expect(INCOME_OPTIONS.map((o) => o.value)).toEqual([...recoConfig.eligibility.incomeBrackets]);
    expect(ASSET_OPTIONS.map((o) => o.value)).toEqual([...recoConfig.eligibility.assetBrackets]);
    expect(CAR_OPTIONS.map((o) => o.value)).toEqual([...recoConfig.eligibility.carBrackets]);
  });
  it('소득 선택지: 가구원 수를 알면 금액, 값은 % 구간 그대로', () => {
    const one = incomeOptions(urbanWorkerIncome(1));
    expect(one.map((o) => o.value)).toEqual(INCOME_OPTIONS.map((o) => o.value));
    expect(one.find((o) => o.value === 100)).toMatchObject({ label: '월 381만 원 이하', hint: '월평균소득 100% 이하' });
    expect(one.find((o) => o.value === 999)?.label).toBe('월 572만 원보다 많아요');
    expect(incomeOptions(null)).toBe(INCOME_OPTIONS);
  });
  it('시·도 값은 겹치지 않는다', () => {
    expect(new Set(SIDO_OPTIONS.map((o) => o.value)).size).toBe(SIDO_OPTIONS.length);
  });
  it('질문은 13개, id가 겹치지 않는다', () => {
    expect(new Set(ONBOARDING_STEPS.map((s) => s.id)).size).toBe(13);
  });
});

describe('parseBirthYear', () => {
  it.each([
    ['1998', 1998],
    [' 2011 ', 2011],
    ['2012', null],
    ['1926', 1926],
    ['1925', null],
    ['98', null],
    ['abcd', null],
  ])('%s → %s', (t, want) => expect(parseBirthYear(t, NOW)).toBe(want));
});

describe('normalizeAnswers', () => {
  it('기혼이 아니면 혼인 기간을 지운다', () => {
    expect(normalizeAnswers({ ...EMPTY_ANSWERS, marital_status: 'single', marriage_years: 2 }).marriage_years).toBeNull();
    expect(normalizeAnswers({ ...EMPTY_ANSWERS, marital_status: 'married', marriage_years: 2 }).marriage_years).toBe(2);
  });
  it('맞벌이는 배우자가 있을 때만, 최근 태어난 자녀는 자녀 수를 넘지 않게', () => {
    expect(normalizeAnswers({ ...EMPTY_ANSWERS, marital_status: 'single', dual_income: true }).dual_income).toBeNull();
    expect(normalizeAnswers({ ...EMPTY_ANSWERS, marital_status: 'engaged', dual_income: true }).dual_income).toBe(true);
    expect(normalizeAnswers({ ...EMPTY_ANSWERS, children_count: 1, recent_births: 2 }).recent_births).toBe(1);
    expect(normalizeAnswers({ ...EMPTY_ANSWERS, children_count: null, recent_births: 1 }).recent_births).toBeNull();
  });
  it('통장 기간 0은 통장 없음', () => {
    expect(normalizeAnswers({ ...EMPTY_ANSWERS, subscription_months: 0 })).toMatchObject({ has_subscription_account: false, subscription_months: null });
    expect(normalizeAnswers({ ...EMPTY_ANSWERS, subscription_months: 24 })).toMatchObject({ has_subscription_account: true, subscription_months: 24 });
  });
});

describe('요약', () => {
  it('답한 질문 수', () => {
    expect(answeredCount(EMPTY_ANSWERS)).toBe(0);
    expect(answeredCount({ ...EMPTY_ANSWERS, birth_year: 1998, preferred_regions: ['서울특별시'], budget_rent_max: 300_000 })).toBe(3);
  });
  it('선택지 글자', () => {
    expect(optionLabel(INCOME_OPTIONS, 100)).toBe('100% 이하');
    expect(optionLabel(INCOME_OPTIONS, null)).toBeNull();
  });
});
