// 추천 입력 타입. DB 행(public.user_profiles, notice_eligibility, user_events)과 같은 snake_case 이름을 써서
// 앱·Edge Function이 Supabase 응답을 그대로 넘길 수 있게 한다. 모든 값은 선택 입력이라 null일 수 있다.

export type MaritalStatus = 'single' | 'married' | 'engaged' | 'other';

export interface RecoProfile {
  birth_year: number | null;
  household_size: number | null;
  /** 도시근로자 월평균소득 대비 % 구간 상한 (50, 70, 100, 120, 150, 999=초과) */
  monthly_income_bracket: number | null;
  /** 총자산 구간 상한, 만 원 */
  total_assets_bracket: number | null;
  /** 자동차가액 구간 상한, 만 원 */
  car_value_bracket: number | null;
  is_homeless: boolean | null;
  marital_status: MaritalStatus | null;
  marriage_years: number | null;
  children_count: number | null;
  /** 본인과 배우자 모두 소득이 있는지 */
  dual_income: boolean | null;
  /** 2023.3.28. 이후 태어난 자녀 수 (태아 포함) */
  recent_births: number | null;
  has_subscription_account: boolean | null;
  subscription_months: number | null;
  residence_sido: string | null;
  residence_sigungu: string | null;
  /** "서울특별시" 또는 "서울특별시 강남구" */
  preferred_regions: string[];
  /** 주택 유형 이름 (행복주택, 국민임대, 매입임대 …) 또는 'rent'·'sale' */
  preferred_types: string[];
  /** 원 */
  budget_deposit_max: number | null;
  /** 원/월 */
  budget_rent_max: number | null;
  /** ㎡ */
  area_min: number | null;
  area_max: number | null;
}

/** 공급 계층. 공고 하나에 계층마다 자격 조건 한 줄 (public.notice_eligibility) */
export type TargetGroup = 'student' | 'youth' | 'newlywed' | 'elderly' | 'general';

export interface NoticeEligibility {
  target_group: TargetGroup;
  age_min: number | null;
  age_max: number | null;
  income_limit_pct: number | null;
  /** urban_worker: 도시근로자 월평균소득 대비, median: 기준 중위소득 대비 (프로필 구간은 도시근로자 기준) */
  income_basis: 'urban_worker' | 'median' | null;
  /** 1인 가구 +20%p, 2인 가구 +10%p를 income_limit_pct에 더한다 */
  income_small_plus: boolean | null;
  /** 맞벌이면 더하는 %p. null은 가산이 없거나 공고문에서만 알 수 있다 */
  income_dual_plus: number | null;
  /** 2023.3.28. 이후 태어난 자녀 1명 +10%p, 2명 이상 +20%p */
  income_birth_plus: boolean | null;
  /** 혼인 중이 아닐 것 (행복주택·통합공공임대 청년, 대학생) */
  unmarried_required: boolean | null;
  /** 원 */
  asset_limit: number | null;
  car_asset_limit: number | null;
  homeless_required: boolean | null;
  subscription_account_required: boolean | null;
  subscription_months_min: number | null;
  /** "서울특별시" 또는 "서울특별시 강남구" */
  residence_region_required: string[] | null;
  marriage_years_max: number | null;
  children_min: number | null;
  /** 0~1. 추출 확신도 */
  parse_confidence: number | null;
}

/** 추천에 쓰는 공고 요약 (notices + 단지·주택형·접수 회차에서 모은 값) */
export interface RecoNotice {
  id: string;
  title: string;
  category: 'rent' | 'sale';
  house_type: string | null;
  region_sido: string | null;
  region_sigungu: string | null;
  /** 여러 단지 공고의 단지 시군구들. region_sigungu가 비어 있을 때 대신 비교한다 */
  region_areas?: readonly string[] | null;
  /** 원 */
  price_deposit_min: number | null;
  price_rent_min: number | null;
  /** 방별 (보증금, 월세). 최저 보증금과 최저 월세가 서로 다른 방일 수 있어 예산은 짝으로 견준다. 모르면 null */
  price_pairs?: readonly (readonly [number, number])[] | null;
  price_sale_min: number | null;
  /** 주택형 전용면적 범위, ㎡ */
  area_min: number | null;
  area_max: number | null;
  /** 접수 시작·마감 (ISO 8601) */
  subscription_starts_at: string | null;
  subscription_ends_at: string | null;
  /** YYYY-MM-DD */
  announce_date: string | null;
  /** 계층별 자격 조건. 비어 있거나 null이면 아직 모른다 */
  eligibility: readonly NoticeEligibility[] | null;
}

export type UserEventType = 'view' | 'bookmark' | 'unbookmark' | 'dismiss' | 'push_open' | 'apply_click' | 'compare';

export interface RecoEvent {
  notice_id: string;
  type: UserEventType;
  created_at: string;
}

export type EligibilityStatus = 'eligible' | 'maybe' | 'ineligible';

/** ok: 충족, check: 확인 필요, fail: 미충족 */
/** info: 알려만 주고 판정에는 넣지 않는다 */
export type ReasonLevel = 'ok' | 'check' | 'fail' | 'info';

export type ReasonField =
  | 'notice'
  | 'confidence'
  | 'age'
  | 'income'
  | 'assets'
  | 'car'
  | 'homeless'
  | 'subscription_account'
  | 'subscription_months'
  | 'residence'
  | 'marriage'
  | 'unmarried'
  | 'children';

export interface EligibilityReason {
  field: ReasonField;
  level: ReasonLevel;
  message: string;
}

export interface EligibilityResult {
  status: EligibilityStatus;
  reasons: EligibilityReason[];
  /** 판정에 쓴 계층 (계층이 여럿이면 가장 유리한 것). 자격 정보가 없으면 null */
  group: TargetGroup | null;
}

export type ScorePart = 'region' | 'type' | 'budget' | 'area' | 'urgency' | 'freshness';

export interface ScoreResult {
  /** 0~100 */
  score: number;
  /** 항목별 점수 (가중치를 곱한 값) */
  parts: Record<ScorePart, number>;
  /** 희망 지역 밖이거나 가장 싼 방도 예산을 넘는다 (값을 모르면 false) */
  mismatch: boolean;
  explanations: string[];
}

/** 차원별 특징값 → 감쇠 가중 합 */
export interface PreferenceVector {
  eventCount: number;
  dims: Record<FeatureDim, Record<string, number>>;
}

export type FeatureDim = 'region' | 'type' | 'price' | 'area';

export interface RankedNotice<N extends RecoNotice = RecoNotice> {
  notice: N;
  /** 순서를 정하는 점수 (행동 보정 포함) */
  score: number;
  /** 희망 조건만 본 점수 (행동 보정 없음). "잘 맞아요" 표시가 어느 화면에서나 같게 이것으로 정한다 */
  match: number;
  /** 희망 지역 밖이거나 예산 초과. 점수가 높아도 "잘 맞아요"라고 하지 않는다 */
  mismatch: boolean;
  eligibility: EligibilityResult;
  explanations: string[];
}
