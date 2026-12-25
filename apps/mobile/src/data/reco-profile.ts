// 저장한 답 → 추천·자격 판정에 넣는 모양
import type { RecoProfile } from '@homecoming/reco';
import type { ProfileAnswers } from '@homecoming/shared';

export function toRecoProfile(a: ProfileAnswers | null): RecoProfile {
  return {
    birth_year: a?.birth_year ?? null,
    household_size: a?.household_size ?? null,
    monthly_income_bracket: a?.monthly_income_bracket ?? null,
    total_assets_bracket: a?.total_assets_bracket ?? null,
    car_value_bracket: a?.car_value_bracket ?? null,
    is_homeless: a?.is_homeless ?? null,
    marital_status: a?.marital_status ?? null,
    marriage_years: a?.marriage_years ?? null,
    children_count: a?.children_count ?? null,
    dual_income: a?.dual_income ?? null,
    recent_births: a?.recent_births ?? null,
    has_subscription_account: a?.has_subscription_account ?? null,
    subscription_months: a?.subscription_months ?? null,
    residence_sido: a?.residence_sido ?? null,
    residence_sigungu: null,
    preferred_regions: a?.preferred_regions ?? [],
    preferred_types: a?.preferred_types ?? [],
    budget_deposit_max: a?.budget_deposit_max ?? null,
    budget_rent_max: a?.budget_rent_max ?? null,
    area_min: null,
    area_max: null,
  };
}
