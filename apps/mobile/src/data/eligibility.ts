// 공고별 자격 조건 읽기. 추천 홈과 찾기 목록이 함께 쓴다. 판정은 기기에서 한다 (@homecoming/reco).
import { isStrongMatch, matchReasons, rankNotices, type NoticeEligibility, type RankedNotice } from '@homecoming/reco';
import type { ProfileAnswers } from '@homecoming/shared';
import { useEffect, useMemo, useState } from 'react';

import type { ListItem } from './notices';
import { toRecoProfile } from './reco-profile';
import { supabase, supabaseConfigured } from './supabase';

/** 자격 조건을 id 몇 개씩 묶어 읽을지 (URL 길이) */
const ID_CHUNK = 80;

const COLUMNS =
  'notice_id, target_group, age_min, age_max, income_limit_pct, income_basis, income_small_plus, income_dual_plus, income_birth_plus, unmarried_required, asset_limit, car_asset_limit, homeless_required, subscription_account_required, subscription_months_min, residence_region_required, marriage_years_max, children_min, parse_confidence';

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

/** 이 공고가 나와 맞는지. strong이면 "잘 맞아요" 표시와 이유를 붙인다 (홈과 같은 기준) */
export interface Fit {
  eligible: boolean;
  strong: boolean;
  reasons: string[];
}
export const toFit = (r: RankedNotice): Fit => ({ eligible: r.eligibility.status === 'eligible', strong: isStrongMatch(r), reasons: matchReasons(r) });
const NONE: ReadonlyMap<string, Fit> = new Map();

/** 목록에 보이는 공고가 나와 맞는지. 프로필이 없거나 못 읽으면 비어 있다 (카드는 그대로 보인다). 마감된 공고는 뺀다 */
export function useFits(items: readonly ListItem[], profile: ProfileAnswers | null, now: Date): ReadonlyMap<string, Fit> {
  const key = profile ? items.map((n) => n.id).join(',') : '';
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
    const ranked = rankNotices(
      toRecoProfile(profile),
      null,
      items.map((n) => ({ ...n.reco, eligibility: rules.get(n.id) ?? null })),
      { now },
    );
    return new Map(ranked.map((r) => [r.notice.id, toFit(r)]));
  }, [profile, rules, items, now]);
}

/** 카드에 넘길 값: 잘 맞으면 표시와 이유, 자격만 맞으면 한 마디 */
export function fitProps(fit: Fit | undefined): { match: { reasons: string[] } | null; tags: { label: string; kind: 'status' }[] } {
  if (fit?.strong) return { match: { reasons: fit.reasons }, tags: [] };
  return { match: null, tags: fit?.eligible ? [{ label: '조건이 맞아 보여요', kind: 'status' }] : [] };
}
