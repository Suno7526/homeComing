// 내 프로필 (M6). 서버(user_profiles, RLS로 본인만)에 두고, 화면들은 이 모듈의 저장소 하나를 함께 본다.
// 프로필을 저장할 때 처음으로 익명 로그인한다. 소득·자산은 구간 값만 저장한다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EMPTY_ANSWERS, normalizeAnswers, type ProfileAnswers } from '@homecoming/shared';
import { useEffect, useSyncExternalStore } from 'react';

import { resetCollections } from './collections';
import { resetPush } from './push';
import { ensureSession, supabase, supabaseConfigured } from './supabase';

/** 온보딩을 끝냈거나 건너뛴 기기 (다시 묻지 않는다) */
const ONBOARDED_KEY = 'jibalim.onboarded';

const COLUMNS = Object.keys(EMPTY_ANSWERS).join(', ');

export type ProfileState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: ProfileAnswers | null; onboarded: boolean };

let state: ProfileState = { status: 'loading' };
let started = false;
const listeners = new Set<() => void>();

function set(next: ProfileState) {
  state = next;
  for (const l of listeners) l();
}

function fromRow(row: Record<string, unknown>): ProfileAnswers {
  const out: Record<string, unknown> = { ...EMPTY_ANSWERS };
  for (const k of Object.keys(EMPTY_ANSWERS)) if (row[k] !== undefined && row[k] !== null) out[k] = row[k];
  // bigint(보증금)·numeric은 문자열로 올 수 있다
  for (const k of ['budget_deposit_max', 'budget_rent_max'] as const) if (out[k] !== null) out[k] = Number(out[k]);
  return out as unknown as ProfileAnswers;
}

async function load() {
  try {
    const onboarded = (await AsyncStorage.getItem(ONBOARDED_KEY)) !== null;
    if (!supabaseConfigured) return set({ status: 'ready', profile: null, onboarded });
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return set({ status: 'ready', profile: null, onboarded });
    const { data, error } = await supabase.from('user_profiles').select(COLUMNS).eq('user_id', s.session.user.id).maybeSingle();
    if (error) throw new Error(error.message);
    set({ status: 'ready', profile: data ? fromRow(data as unknown as Record<string, unknown>) : null, onboarded });
  } catch (e) {
    set({ status: 'error', message: e instanceof Error ? e.message : '프로필을 불러오지 못했어요' });
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** 프로필과 온보딩 여부. 처음 쓰는 화면이 한 번 불러온다 */
export function useProfile(): ProfileState & { reload: () => void } {
  const snap = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => {
    if (!started) {
      started = true;
      void load();
    }
  }, []);
  return { ...snap, reload: () => void load() };
}

/** 답을 저장한다 (없으면 익명 로그인 후 새로 만든다). 온보딩 완료로 표시한다 */
export async function saveProfile(answers: ProfileAnswers): Promise<void> {
  const clean = normalizeAnswers(answers);
  const userId = await ensureSession();
  const { error } = await supabase.from('user_profiles').upsert({ user_id: userId, ...clean }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
  await AsyncStorage.setItem(ONBOARDED_KEY, 'done');
  set({ status: 'ready', profile: clean, onboarded: true });
}

/** 온보딩을 건너뛴다 (서버에는 아무것도 만들지 않는다) */
export async function skipOnboarding(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDED_KEY, 'skipped');
  set({ status: 'ready', profile: state.status === 'ready' ? state.profile : null, onboarded: true });
}

/**
 * 서버의 내 데이터(프로필·이벤트·관심·알림)를 지우고, 익명 계정도 지운 뒤 로그아웃한다.
 * 데이터는 delete_my_data로 먼저 확실히 지운다. 계정 삭제(delete-account Edge Function)가 실패해도
 * 남는 것은 빈 익명 계정뿐이라 사용자에게 오류로 보이지 않는다.
 */
export async function deleteMyData(): Promise<void> {
  const { data: s } = await supabase.auth.getSession();
  if (s.session) {
    const { error } = await supabase.rpc('delete_my_data');
    if (error) throw new Error(error.message);
    const { error: accountError } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (accountError) console.warn('delete-account', accountError.message);
    // 계정이 이미 지워졌으면 서버 로그아웃이 실패하므로 기기의 세션만 지운다
    await supabase.auth.signOut({ scope: 'local' });
  }
  // 온보딩은 이미 본 기기라 다시 자동으로 띄우지 않는다 (홈의 안내 카드에서 다시 시작할 수 있다)
  await AsyncStorage.setItem(ONBOARDED_KEY, 'skipped');
  resetPush();
  await resetCollections();
  set({ status: 'ready', profile: null, onboarded: true });
}
