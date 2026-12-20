// 행동 기반 보정 (M9): 활동 기록(user_events)과 그 기록으로 만든 선호 벡터.
// 기록은 로그인 세션이 있을 때만 남긴다 (보기만으로 계정을 만들지 않는다).
// "내 활동 반영"을 끄면 새 활동을 기록하지 않고, 추천 순서에도 쓰지 않는다. 설정은 기기에 둔다.
import { buildPreferences, recoConfig, type FeatureSource, type PreferenceVector, type RecoEvent, type UserEventType } from '@homecoming/reco';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { supabase, supabaseConfigured } from './supabase';

const KEY = 'jibalim.personalize';
/** 이만큼 활동이 쌓여야 순서에 반영한다 */
export const COLD_START_EVENTS = recoConfig.behavior.coldStartEvents;

// ───────── 켜고 끄기 (기본 켬) ─────────

let enabled: boolean | null = null;
let loading: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

function loadEnabled(): Promise<boolean> {
  if (enabled !== null) return Promise.resolve(enabled);
  loading ??= AsyncStorage.getItem(KEY)
    .then((v) => v !== 'off')
    .catch(() => true)
    .then((v) => {
      enabled ??= v;
      listeners.forEach((l) => l());
      return enabled;
    });
  return loading;
}

export async function setPersonalize(on: boolean): Promise<void> {
  enabled = on;
  listeners.forEach((l) => l());
  await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
}

/** null: 아직 읽는 중 */
export function usePersonalize(): boolean | null {
  const v = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => enabled,
    () => enabled,
  );
  useEffect(() => {
    void loadEnabled();
  }, []);
  return v;
}

// ───────── 기록 ─────────

/** 활동 하나를 남긴다. 끈 상태거나 세션이 없으면 아무것도 하지 않는다. 실패는 조용히 넘긴다 (화면 동작과 무관) */
export async function logEvent(noticeId: string, type: UserEventType): Promise<void> {
  if (!supabaseConfigured || !(await loadEnabled())) return;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return;
  await supabase.from('user_events').insert({ user_id: s.session.user.id, notice_id: noticeId, type });
}

// ───────── 선호 벡터 ─────────

interface EventRow {
  notice_id: string;
  type: UserEventType;
  created_at: string;
  category: 'rent' | 'sale';
  house_type: string | null;
  region_sido: string | null;
  region_sigungu: string | null;
  deposit_min: number | string | null;
  sale_min: number | string | null;
  area_min: number | string | null;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

async function fetchPreferences(now: Date): Promise<PreferenceVector | null> {
  if (!supabaseConfigured) return null;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return null;
  const { data, error } = await supabase.rpc('my_behavior_events');
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as EventRow[];
  const events: RecoEvent[] = rows.map((r) => ({ notice_id: r.notice_id, type: r.type, created_at: r.created_at }));
  const features = new Map<string, FeatureSource>();
  for (const r of rows) {
    if (features.has(r.notice_id)) continue;
    features.set(r.notice_id, {
      category: r.category,
      house_type: r.house_type,
      region_sido: r.region_sido,
      region_sigungu: r.region_sigungu,
      price_deposit_min: num(r.deposit_min),
      price_sale_min: num(r.sale_min),
      area_min: num(r.area_min),
    });
  }
  return buildPreferences(events, features, now);
}

export type BehaviorState =
  /** 설정·기록을 읽는 중 (추천은 순서가 바뀌어 보이지 않게 기다린다) */
  | { status: 'loading' }
  /** prefs가 null이면 보정 없음 (끔·세션 없음·읽기 실패) */
  | { status: 'ready'; enabled: boolean; prefs: PreferenceVector | null; eventCount: number };

/** 추천 순서에 쓸 선호. 읽기에 실패해도 추천은 막지 않는다 (보정 없이 보여 준다) */
export function useBehavior(now: Date): BehaviorState & { reload: () => void } {
  const on = usePersonalize();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<PreferenceVector | null | undefined>(undefined);

  useEffect(() => {
    if (on !== true) return;
    let alive = true;
    fetchPreferences(now).then(
      (prefs) => alive && setResult(prefs),
      () => alive && setResult(null),
    );
    return () => {
      alive = false;
    };
  }, [on, now, attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  if (on === null) return { status: 'loading', reload };
  if (!on) return { status: 'ready', enabled: false, prefs: null, eventCount: 0, reload };
  // 다시 읽는 동안에는 이전 값을 그대로 쓴다 (새로고침할 때 목록이 비지 않게)
  if (result === undefined) return { status: 'loading', reload };
  return { status: 'ready', enabled: true, prefs: result, eventCount: result?.eventCount ?? 0, reload };
}
