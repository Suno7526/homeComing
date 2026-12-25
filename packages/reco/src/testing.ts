// 테스트 전용 픽스처 (Jest에서만 import)
import type { NoticeEligibility, RecoEvent, RecoNotice, RecoProfile } from './types';

/** 2026-12-19 12:00 KST */
export const NOW = new Date('2026-12-19T03:00:00Z');

export function profile(over: Partial<RecoProfile> = {}): RecoProfile {
  return {
    birth_year: null,
    household_size: null,
    monthly_income_bracket: null,
    total_assets_bracket: null,
    car_value_bracket: null,
    is_homeless: null,
    marital_status: null,
    marriage_years: null,
    children_count: null,
    dual_income: null,
    recent_births: null,
    has_subscription_account: null,
    subscription_months: null,
    residence_sido: null,
    residence_sigungu: null,
    preferred_regions: [],
    preferred_types: [],
    budget_deposit_max: null,
    budget_rent_max: null,
    area_min: null,
    area_max: null,
    ...over,
  };
}

export function eligibility(over: Partial<NoticeEligibility> = {}): NoticeEligibility {
  return {
    target_group: 'general',
    age_min: null,
    age_max: null,
    income_limit_pct: null,
    income_basis: 'urban_worker',
    income_small_plus: null,
    income_dual_plus: null,
    income_birth_plus: null,
    unmarried_required: null,
    asset_limit: null,
    car_asset_limit: null,
    homeless_required: null,
    subscription_account_required: null,
    subscription_months_min: null,
    residence_region_required: null,
    marriage_years_max: null,
    children_min: null,
    parse_confidence: 0.9,
    ...over,
  };
}

export function notice(over: Partial<RecoNotice> = {}): RecoNotice {
  return {
    id: 'n1',
    title: '테스트 공고',
    category: 'rent',
    house_type: '행복주택',
    region_sido: '서울특별시',
    region_sigungu: '강남구',
    price_deposit_min: 30_000_000,
    price_rent_min: 200_000,
    price_sale_min: null,
    area_min: 26,
    area_max: 36,
    subscription_starts_at: '2026-12-22T10:00:00+09:00',
    subscription_ends_at: '2026-12-24T17:00:00+09:00',
    announce_date: '2026-12-18',
    eligibility: [eligibility()],
    ...over,
  };
}

/** 청년: 2001년생(만 24~25세), 1인 가구, 소득 70% 이하, 자산 1억 이하, 무주택, 청약통장 24개월, 서울 거주 */
export const youth = profile({
  birth_year: 2001,
  household_size: 1,
  monthly_income_bracket: 70,
  total_assets_bracket: 10_000,
  car_value_bracket: 0,
  is_homeless: true,
  marital_status: 'single',
  children_count: 0,
  has_subscription_account: true,
  subscription_months: 24,
  residence_sido: '서울특별시',
  residence_sigungu: '관악구',
});

/** 청년 대상 행복주택 조건 */
export const youthRule = eligibility({
  target_group: 'youth',
  age_min: 19,
  age_max: 39,
  income_limit_pct: 100,
  asset_limit: 254_000_000,
  car_asset_limit: 37_080_000,
  homeless_required: true,
  residence_region_required: ['서울특별시'],
});

export function events(noticeId: string, type: RecoEvent['type'], count: number, daysAgo = 1): RecoEvent[] {
  const at = new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();
  return Array.from({ length: count }, () => ({ notice_id: noticeId, type, created_at: at }));
}
