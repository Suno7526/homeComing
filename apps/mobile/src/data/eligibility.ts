// 공고별 자격 조건 읽기. 추천 홈과 찾기 목록이 함께 쓴다. 판정은 기기에서 한다 (@homecoming/reco).
import { evaluateEligibility, type EligibilityStatus, type NoticeEligibility } from '@homecoming/reco';
import type { ProfileAnswers } from '@homecoming/shared';
import { useEffect, useMemo, useState } from 'react';

import { toRecoProfile } from './reco-profile';
import { supabase, supabaseConfigured } from './supabase';

/** 자격 조건을 id 몇 개씩 묶어 읽을지 (URL 길이) */
const ID_CHUNK = 80;

const COLUMNS =
  'notice_id, target_group, age_min, age_max, income_limit_pct, income_basis, income_small_plus, unmarried_required, asset_limit, car_asset_limit, homeless_required, subscription_account_required, subscription_months_min, residence_region_required, marriage_years_max, children_min, parse_confidence';

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function fetchEligibility(ids: readonly string[]): Promise<Map<string, NoticeEligibility[]>> {
  const out = new Map<string, NoticeEligibility[]>();
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const { data, error } = await supabase
      .from('notice_eligibility')
      .select(COLUMNS)
      .in('notice_id', ids.slice(i, i + ID_CHUNK));
    if (error) throw new Error(error.message);
    for (const raw of (data ?? []) as unknown as (NoticeEligibility & { notice_id: string })[]) {
      const { notice_id, ...rule } = raw;
      const e: NoticeEligibility = {
        ...rule,
        asset_limit: num(rule.asset_limit),
        car_asset_limit: num(rule.car_asset_limit),
        parse_confidence: num(rule.parse_confidence),
      };
      out.set(notice_id, [...(out.get(notice_id) ?? []), e]);
    }
  }
  return out;
}

const NONE: ReadonlyMap<string, EligibilityStatus> = new Map();

/** 목록에 보이는 공고가 내 조건에 맞는지. 프로필이 없거나 못 읽으면 비어 있다 (카드는 그대로 보인다) */
export function useFits(ids: readonly string[], profile: ProfileAnswers | null, now: Date): ReadonlyMap<string, EligibilityStatus> {
  const key = profile ? ids.join(',') : '';
  const [rules, setRules] = useState<ReadonlyMap<string, NoticeEligibility[]> | null>(null);
  useEffect(() => {
    if (!key || !supabaseConfigured) return;
    let alive = true;
    fetchEligibility(key.split(',')).then(
      (r) => alive && setRules(r),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [key]);
  return useMemo(() => {
    if (!profile || !rules) return NONE;
    const p = toRecoProfile(profile);
    return new Map([...rules].map(([id, list]) => [id, evaluateEligibility(p, list, now).status]));
  }, [profile, rules, now]);
}
