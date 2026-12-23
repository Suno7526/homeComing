// 추천 홈 (M6·M9) 데이터. 접수가 끝나지 않은 공고와 계층별 자격 조건을 읽고, 순위는 기기에서 매긴다 (@homecoming/reco).
// 행동 보정 선호(M9)는 data/behavior가 만들어 넘긴다.
// 프로필은 서버에서 다시 읽지 않고 profile 모듈의 값을 그대로 쓴다 → 프로필을 고치면 다시 받지 않고 순위만 바뀐다.
import {
  rankNotices,
  type PreferenceVector,
  type RankedNotice,
  type RecoNotice,
} from '@homecoming/reco';
import { openNoticesFilter, type ProfileAnswers } from '@homecoming/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { fetchChances } from './chance';
import { fetchEligibility } from './eligibility';
import { toCard, type ListItem, type NoticeCardRow } from './notices';
import { toRecoProfile } from './reco-profile';
import { supabase, supabaseConfigured } from './supabase';

/** 한 번에 순위를 매길 공고 수 (마감 가까운 순) */
const CANDIDATES = 500;
export interface RecoItem extends RecoNotice {
  card: ListItem;
  /** 공급 세대 합계 (비교 화면) */
  supply_count: number | null;
}

export type Row = NoticeCardRow & {
  announce_date: string | null;
  area_min: number | null;
  area_max: number | null;
  supply_count_total: number | null;
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export { toRecoProfile } from './reco-profile';

async function fetchCandidates(now: Date): Promise<RecoItem[]> {
  const { data, error } = await supabase
    .from('notice_cards')
    .select('*')
    .or(openNoticesFilter(now))
    .order('subscription_ends_at', { ascending: true, nullsFirst: false })
    .order('id')
    .limit(CANDIDATES);
  if (error) throw new Error(error.message);
  return withEligibility((data ?? []) as Row[]);
}

/** 공고 몇 개를 추천과 같은 모양으로 (비교 화면). 순서는 ids 순서, 없는 공고는 뺀다 */
export async function fetchRecoItems(ids: readonly string[]): Promise<RecoItem[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from('notice_cards').select('*').in('id', [...ids]);
  if (error) throw new Error(error.message);
  const items = await withEligibility((data ?? []) as Row[]);
  const byId = new Map(items.map((x) => [x.id, x]));
  return ids.map((id) => byId.get(id)).filter((x): x is RecoItem => !!x);
}

async function withEligibility(rows: Row[]): Promise<RecoItem[]> {
  const pending = fetchChances(rows.map((r) => r.id));
  const byNotice = await fetchEligibility(rows.map((r) => r.id));
  const chances = await pending;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    // 추천의 "희망 유형"은 공급 유형(행복주택·매입임대…)과 맞춘다
    house_type: r.supply_type ?? r.house_type,
    region_sido: r.region_sido,
    region_sigungu: r.region_sigungu,
    region_areas: r.region_areas ?? null,
    price_deposit_min: num(r.deposit_min),
    price_rent_min: num(r.rent_min),
    price_sale_min: num(r.sale_min),
    area_min: num(r.area_min),
    area_max: num(r.area_max),
    subscription_starts_at: r.subscription_starts_at,
    subscription_ends_at: r.subscription_ends_at,
    announce_date: r.announce_date,
    eligibility: byNotice.get(r.id) ?? null,
    card: { ...toCard(r), chance: chances.get(r.id) },
    supply_count: num(r.supply_count_total),
  }));
}

export type RecoState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; ranked: RankedNotice<RecoItem>[]; total: number };

/**
 * 프로필로 순위를 매긴 공고. 부적합 공고는 뺀다.
 * prefs: 행동 보정 선호 (null이면 보정 없음, undefined면 아직 읽는 중 → 순서가 바뀌어 보이지 않게 기다린다)
 */
export function useRecommendations(
  profile: ProfileAnswers | null,
  now: Date,
  prefs: PreferenceVector | null | undefined,
): RecoState & { reload: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; items: RecoItem[] } | { attempt: number; error: string } | null>(null);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let alive = true;
    fetchCandidates(now).then(
      (items) => alive && setResult({ attempt, items }),
      (e: unknown) => alive && setResult({ attempt, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      alive = false;
    };
  }, [now, attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  const state = useMemo<RecoState>(() => {
    if (!supabaseConfigured) return { status: 'error', message: 'Supabase 주소가 설정되지 않았어요 (.env.local)' };
    if (!result || prefs === undefined) return { status: 'loading' };
    if ('error' in result) return { status: 'error', message: result.error };
    const ranked = rankNotices(toRecoProfile(profile), prefs, result.items, { now });
    return { status: 'ready', ranked, total: result.items.length };
  }, [result, profile, now, prefs]);

  return { ...state, reload };
}
