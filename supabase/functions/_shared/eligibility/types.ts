// 자격 조건 한 줄 = 공고 × 공급 계층. public.notice_eligibility 행과 같은 snake_case.

export type TargetGroup = 'student' | 'youth' | 'newlywed' | 'elderly' | 'general';
/** urban_worker: 전년도 도시근로자 가구원수별 월평균소득 대비 %, median: 기준 중위소득 대비 % */
export type IncomeBasis = 'urban_worker' | 'median';
/** law: 유형별 법정 기준만, text: 게시판 본문, pdf: 공고문 PDF */
export type EligibilitySource = 'law' | 'text' | 'pdf';

export interface EligibilityRule {
  age_min?: number | null;
  age_max?: number | null;
  income_limit_pct?: number | null;
  income_basis?: IncomeBasis | null;
  /** 1인 가구 +20%p, 2인 가구 +10%p를 income_limit_pct에 더하는 공고 */
  income_small_plus?: boolean | null;
  /** 맞벌이면 더하는 %p. null은 가산이 없거나 공고문에서만 알 수 있다 */
  income_dual_plus?: number | null;
  /** 2023.3.28. 이후 태어난 자녀 가산(1명 +10%p, 2명 이상 +20%p)이 있다 */
  income_birth_plus?: boolean | null;
  /** 원 */
  asset_limit?: number | null;
  /** 원 */
  car_asset_limit?: number | null;
  homeless_required?: boolean | null;
  unmarried_required?: boolean | null;
  subscription_account_required?: boolean | null;
  subscription_months_min?: number | null;
  residence_region_required?: string[] | null;
  marriage_years_max?: number | null;
  children_min?: number | null;
}

export interface EligibilityPayload extends Required<EligibilityRule> {
  target_group: TargetGroup;
  source: EligibilitySource;
  /** 근거: 법령 조항, 공고문 파일 이름 등 */
  source_ref: string | null;
  parse_confidence: number;
}
