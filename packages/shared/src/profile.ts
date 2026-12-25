// 온보딩 질문과 선택지 (M6). 값은 public.user_profiles 칸과 @homecoming/reco 설정(구간 상한)에 맞춘다.
// 소득·자산은 정확한 금액 대신 구간만 받는다 (민감 정보 최소화). 모든 질문은 건너뛸 수 있다.

/** 프로필 중 온보딩이 채우는 칸 (DB 칸 이름 그대로) */
export interface ProfileAnswers {
  birth_year: number | null;
  marital_status: 'single' | 'engaged' | 'married' | null;
  marriage_years: number | null;
  children_count: number | null;
  /** 본인과 배우자 모두 소득이 있는지 */
  dual_income: boolean | null;
  /** 2023.3.28. 이후 태어난 자녀 수 (태아 포함). 2는 2명 이상 */
  recent_births: number | null;
  household_size: number | null;
  is_homeless: boolean | null;
  monthly_income_bracket: number | null;
  total_assets_bracket: number | null;
  /** 만 원. 0은 자동차 없음 */
  car_value_bracket: number | null;
  has_subscription_account: boolean | null;
  subscription_months: number | null;
  residence_sido: string | null;
  preferred_regions: string[];
  preferred_types: string[];
  /** 원 */
  budget_deposit_max: number | null;
  /** 원/월 */
  budget_rent_max: number | null;
}

export const EMPTY_ANSWERS: ProfileAnswers = {
  birth_year: null,
  marital_status: null,
  marriage_years: null,
  children_count: null,
  dual_income: null,
  recent_births: null,
  household_size: null,
  is_homeless: null,
  monthly_income_bracket: null,
  total_assets_bracket: null,
  car_value_bracket: null,
  has_subscription_account: null,
  subscription_months: null,
  residence_sido: null,
  preferred_regions: [],
  preferred_types: [],
  budget_deposit_max: null,
  budget_rent_max: null,
};

export interface Option<V> {
  value: V;
  label: string;
  hint?: string;
}

/** 시·도: 칩에는 짧은 이름, 저장은 DB에 들어 있는 이름 */
export const SIDO_OPTIONS: Option<string>[] = [
  { value: '서울특별시', label: '서울' },
  { value: '경기도', label: '경기' },
  { value: '인천광역시', label: '인천' },
  { value: '부산광역시', label: '부산' },
  { value: '대구광역시', label: '대구' },
  { value: '대전광역시', label: '대전' },
  { value: '울산광역시', label: '울산' },
  { value: '세종특별자치시', label: '세종' },
  { value: '전남광주통합특별시', label: '광주·전남' },
  { value: '강원특별자치도', label: '강원' },
  { value: '충청북도', label: '충북' },
  { value: '충청남도', label: '충남' },
  { value: '전북특별자치도', label: '전북' },
  { value: '경상북도', label: '경북' },
  { value: '경상남도', label: '경남' },
  { value: '제주특별자치도', label: '제주' },
];

export const MARITAL_OPTIONS: Option<NonNullable<ProfileAnswers['marital_status']>>[] = [
  { value: 'single', label: '아직 미혼이에요' },
  { value: 'engaged', label: '결혼 예정이에요', hint: '예비 신혼부부' },
  { value: 'married', label: '결혼했어요' },
];

/** 혼인 기간. 값은 연수 (자격 조건 "혼인 7년 이내"와 비교) */
export const MARRIAGE_YEARS_OPTIONS: Option<number>[] = [
  { value: 2, label: '2년 이내' },
  { value: 7, label: '7년 이내' },
  { value: 8, label: '7년 넘었어요' },
];

export const CHILDREN_OPTIONS: Option<number>[] = [
  { value: 0, label: '없어요' },
  { value: 1, label: '1명' },
  { value: 2, label: '2명' },
  { value: 3, label: '3명 이상' },
];

/** 소득·자산 기준이 올라가는 출생일 기준 (공공주택 특별법 시행규칙 별표 4 등) */
export const RECENT_BIRTH_OPTIONS: Option<number>[] = [
  { value: 0, label: '없어요' },
  { value: 1, label: '1명' },
  { value: 2, label: '2명 이상' },
];

export const DUAL_INCOME_OPTIONS: Option<boolean>[] = [
  { value: true, label: '둘 다 벌어요' },
  { value: false, label: '한 명만 벌어요' },
];

/** 배우자(예비 포함)가 있는지 */
export const isCouple = (a: Pick<ProfileAnswers, 'marital_status'>): boolean => a.marital_status === 'married' || a.marital_status === 'engaged';

export const HOUSEHOLD_OPTIONS: Option<number>[] = [
  { value: 1, label: '혼자 살아요' },
  { value: 2, label: '2명' },
  { value: 3, label: '3명' },
  { value: 4, label: '4명' },
  { value: 5, label: '5명 이상' },
];

export const HOMELESS_OPTIONS: Option<boolean>[] = [
  { value: true, label: '집이 없어요', hint: '세대원 모두 무주택' },
  { value: false, label: '집이 있어요' },
];

/** 도시근로자 월평균소득 대비 % 구간 상한 (reco incomeBrackets와 같다) */
export const INCOME_OPTIONS: Option<number>[] = [
  { value: 50, label: '50% 이하' },
  { value: 70, label: '70% 이하' },
  { value: 100, label: '100% 이하' },
  { value: 120, label: '120% 이하' },
  { value: 150, label: '150% 이하' },
  { value: 999, label: '150%보다 많아요' },
];

/**
 * 소득 선택지를 금액으로 (M6 후속). base100은 가구원 수에 맞는 도시근로자 월평균소득 100%(원/월),
 * 앱에서 @homecoming/reco의 urbanWorkerIncome(가구원 수)로 구한다. 모르면 % 선택지 그대로.
 * 저장 값은 % 구간 그대로라 정확한 소득은 받지 않는다.
 */
export function incomeOptions(base100: number | null): Option<number>[] {
  if (base100 === null) return INCOME_OPTIONS;
  const manwon = (pct: number) => `${Math.floor((base100 * pct) / 100 / 10_000).toLocaleString('ko-KR')}만 원`;
  const top = 150;
  return INCOME_OPTIONS.map((o) =>
    o.value >= 999
      ? { value: o.value, label: `월 ${manwon(top)}보다 많아요`, hint: `월평균소득 ${top}% 초과` }
      : { value: o.value, label: `월 ${manwon(o.value)} 이하`, hint: `월평균소득 ${o.value}% 이하` },
  );
}

/** 총자산 구간 상한, 만 원 (reco assetBrackets와 같다) */
export const ASSET_OPTIONS: Option<number>[] = [
  { value: 5_000, label: '5천만 원 이하' },
  { value: 10_000, label: '1억 원 이하' },
  { value: 20_000, label: '2억 원 이하' },
  { value: 24_500, label: '2억 4,500만 원 이하' },
  { value: 34_500, label: '3억 4,500만 원 이하' },
  { value: 50_000, label: '5억 원 이하' },
  { value: 99_999_999, label: '5억 원보다 많아요' },
];

/** 자동차 가액 구간 상한, 만 원 (reco carBrackets와 같다). 4,542만 원은 2026년 공공임대 공통 한도 */
export const CAR_OPTIONS: Option<number>[] = [
  { value: 0, label: '차가 없어요' },
  { value: 4_542, label: '4,542만 원 이하예요' },
  { value: 99_999_999, label: '4,542만 원보다 비싸요' },
];

/** 청약통장 가입 기간. 0은 통장 없음, 나머지는 구간 하한(개월)이라 조건 비교가 보수적이다 */
export const SUBSCRIPTION_OPTIONS: Option<number>[] = [
  { value: 0, label: '통장이 없어요' },
  { value: 1, label: '6개월 미만' },
  { value: 6, label: '6개월 ~ 1년' },
  { value: 12, label: '1년 ~ 2년' },
  { value: 24, label: '2년 넘었어요' },
];

/** 관심 유형. 값은 공고 유형 이름에 들어 있는 낱말 (reco typeFit은 포함 여부로 맞춘다) */
export const TYPE_OPTIONS: Option<string>[] = [
  { value: '행복주택', label: '행복주택' },
  { value: '청년안심', label: '청년안심주택' },
  { value: '매입임대', label: '매입임대' },
  { value: '전세임대', label: '전세임대' },
  { value: '국민임대', label: '국민임대' },
  { value: '장기전세', label: '장기전세' },
  { value: '민간임대', label: '민간임대' },
  { value: '공공분양', label: '공공분양' },
  { value: '신혼희망타운', label: '신혼희망타운' },
];

/** 보증금 상한, 원. null은 상관없음 */
export const DEPOSIT_OPTIONS: Option<number | null>[] = [
  { value: 10_000_000, label: '1천만 원까지' },
  { value: 30_000_000, label: '3천만 원까지' },
  { value: 50_000_000, label: '5천만 원까지' },
  { value: 100_000_000, label: '1억 원까지' },
  { value: 200_000_000, label: '2억 원까지' },
  { value: null, label: '상관없어요' },
];

/** 월세 상한, 원. null은 상관없음 */
export const RENT_OPTIONS: Option<number | null>[] = [
  { value: 200_000, label: '20만 원까지' },
  { value: 300_000, label: '30만 원까지' },
  { value: 500_000, label: '50만 원까지' },
  { value: 700_000, label: '70만 원까지' },
  { value: null, label: '상관없어요' },
];

/** 출생연도 입력 검사: 만 15세 이상, 100세 이하 */
export function parseBirthYear(text: string, now: Date): number | null {
  const s = text.trim();
  if (!/^\d{4}$/.test(s)) return null;
  const y = Number(s);
  const thisYear = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Seoul', year: 'numeric' }).format(now));
  return y >= thisYear - 100 && y <= thisYear - 15 ? y : null;
}

export type StepId =
  | 'birth'
  | 'marital'
  | 'children'
  | 'household'
  | 'homeless'
  | 'income'
  | 'assets'
  | 'car'
  | 'subscription'
  | 'residence'
  | 'regions'
  | 'types'
  | 'budget';

export interface Step {
  id: StepId;
  title: string;
  /** 제목 아래 한 줄 */
  caption?: string;
}

/** 질문 순서. 한 화면에 질문 하나 (DESIGN.md 4절) */
export const ONBOARDING_STEPS: readonly Step[] = [
  { id: 'birth', title: '몇 년생이에요?', caption: '나이 조건을 확인할 때만 써요' },
  { id: 'marital', title: '결혼은 하셨어요?', caption: '신혼부부·청년 공고를 나눠 볼게요' },
  { id: 'children', title: '자녀가 있나요?', caption: '배 속 아기도 세어 주세요' },
  { id: 'household', title: '함께 사는 가족은 몇 명이에요?', caption: '본인을 포함해서 세어 주세요' },
  { id: 'homeless', title: '지금 집이 있나요?', caption: '대부분 공공주택은 무주택이어야 해요' },
  { id: 'income', title: '가구 소득은 어느 정도예요?', caption: '함께 사는 가족 모두의 세전 월 소득을 더한 금액이에요. 잘 모르면 건너뛰어도 돼요' },
  { id: 'assets', title: '총자산은 어느 정도예요?', caption: '부동산·예금·자동차 등을 합친 금액이에요' },
  { id: 'car', title: '자동차가 있어요?', caption: '가족이 가진 차 중 가장 비싼 차의 지금 가격으로 골라요' },
  { id: 'subscription', title: '청약통장은 얼마나 됐어요?' },
  { id: 'residence', title: '지금 어디에 살아요?', caption: '거주지 조건을 확인할 때 써요' },
  { id: 'regions', title: '어디에서 살고 싶어요?', caption: '여러 곳을 골라도 돼요' },
  { id: 'types', title: '관심 있는 주택은요?', caption: '여러 개를 골라도 돼요' },
  { id: 'budget', title: '예산은 어느 정도예요?' },
];

/** 혼인 기간·통장 기간처럼 앞 답에 따라 정리할 값 */
export function normalizeAnswers(a: ProfileAnswers): ProfileAnswers {
  const married = a.marital_status === 'married';
  const months = a.subscription_months;
  return {
    ...a,
    marriage_years: married ? a.marriage_years : null,
    dual_income: isCouple(a) ? a.dual_income : null,
    recent_births: a.children_count === null || a.recent_births === null ? null : Math.min(a.recent_births, a.children_count),
    has_subscription_account: months === null ? a.has_subscription_account : months > 0,
    subscription_months: months === null || months === 0 ? null : months,
  };
}

/** 답한 질문 수 (요약·진행 표시용) */
export function answeredCount(a: ProfileAnswers): number {
  const filled: boolean[] = [
    a.birth_year !== null,
    a.marital_status !== null,
    a.children_count !== null,
    a.household_size !== null,
    a.is_homeless !== null,
    a.monthly_income_bracket !== null,
    a.total_assets_bracket !== null,
    a.car_value_bracket !== null,
    a.has_subscription_account !== null,
    a.residence_sido !== null,
    a.preferred_regions.length > 0,
    a.preferred_types.length > 0,
    a.budget_deposit_max !== null || a.budget_rent_max !== null,
  ];
  return filled.filter(Boolean).length;
}

/** 선택지 값 → 글자 (내 정보 요약) */
export function optionLabel<V>(options: readonly Option<V>[], value: V | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return options.find((o) => o.value === value)?.label ?? null;
}
