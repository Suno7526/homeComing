// 관심·최근 본·비교 (M8) · 숨긴 공고 (M9 후속 "관심 없어요").
// 관심은 서버(bookmarks, 본인만)에 두어 기기를 바꿔도 남는다. 최근 본·비교·숨긴 공고는 기기에만 둔다.
// 보기·관심·숨김 기록은 user_events에 남겨 M9 행동 보정에 쓴다 (로그인 세션이 있을 때만, 보기만으로 계정을 만들지 않는다).
// 숨김을 되돌리면 그 공고의 dismiss 기록도 지운다 (감점이 남지 않게).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { logEvent } from './behavior';
import { withChances } from './chance';
import { toCard, type ListItem, type NoticeCardRow } from './notices';
import { ensureSession, supabase, supabaseConfigured } from './supabase';

const RECENT_KEY = 'jibalim.recent';
const COMPARE_KEY = 'jibalim.compare';
const DISMISSED_KEY = 'jibalim.dismissed';
/** 최근 본 공고 보관 수 */
const RECENT_MAX = 30;
/** 숨긴 공고 보관 수 (오래된 것부터 잊는다. 마감된 공고는 어차피 추천에 나오지 않는다) */
const DISMISSED_MAX = 300;
/** 비교는 최대 3개 (작은 화면에서 열 3개가 한계) */
export const COMPARE_MAX = 3;

export interface Collections {
  status: 'idle' | 'loading' | 'ready';
  /** 관심 공고 id (최근 추가 순) */
  bookmarks: readonly string[];
  /** 최근 본 공고 id (최근 순) */
  recent: readonly string[];
  /** 비교할 공고 id (고른 순) */
  compare: readonly string[];
  /** "관심 없어요"로 추천에서 숨긴 공고 id (최근 숨긴 순) */
  dismissed: readonly string[];
}

let state: Collections = { status: 'idle', bookmarks: [], recent: [], compare: [], dismissed: [] };
const listeners = new Set<() => void>();
const set = (patch: Partial<Collections>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

const readList = async (key: string) => {
  try {
    const v: unknown = JSON.parse((await AsyncStorage.getItem(key)) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

async function load() {
  set({ status: 'loading' });
  const [recent, compare, dismissed] = await Promise.all([readList(RECENT_KEY), readList(COMPARE_KEY), readList(DISMISSED_KEY)]);
  let bookmarks: string[] = [];
  if (supabaseConfigured) {
    const { data: s } = await supabase.auth.getSession();
    if (s.session) {
      const { data } = await supabase.from('bookmarks').select('notice_id').order('created_at', { ascending: false });
      bookmarks = (data ?? []).map((r) => r.notice_id as string);
    }
  }
  // 불러오는 사이(앱을 알림·링크로 바로 상세에서 연 경우)에 생긴 기록을 덮어쓰지 않게 합친다
  const merge = (now: readonly string[], stored: string[], max: number) => [...new Set([...now, ...stored])].slice(0, max);
  set({
    status: 'ready',
    bookmarks: merge(state.bookmarks, bookmarks, Number.MAX_SAFE_INTEGER),
    recent: merge(state.recent, recent, RECENT_MAX),
    compare: merge(state.compare, compare, COMPARE_MAX),
    dismissed: merge(state.dismissed, dismissed, DISMISSED_MAX),
  });
  void AsyncStorage.setItem(RECENT_KEY, JSON.stringify(state.recent));
}

export function useCollections(): Collections {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
  useEffect(() => {
    if (state.status === 'idle') void load();
  }, []);
  return snap;
}


// ───────── 관심 ─────────

/** 관심을 켜고 끈다. 화면에 바로 반영하고, 저장에 실패하면 되돌린 뒤 예외를 던진다 */
export async function toggleBookmark(noticeId: string): Promise<boolean> {
  const on = !state.bookmarks.includes(noticeId);
  const before = state.bookmarks;
  set({ bookmarks: on ? [noticeId, ...before] : before.filter((x) => x !== noticeId) });
  try {
    const userId = await ensureSession();
    const { error } = on
      ? await supabase.from('bookmarks').upsert({ user_id: userId, notice_id: noticeId }, { onConflict: 'user_id,notice_id', ignoreDuplicates: true })
      : await supabase.from('bookmarks').delete().eq('notice_id', noticeId);
    if (error) throw new Error(error.message);
    void logEvent(noticeId, on ? 'bookmark' : 'unbookmark');
    return on;
  } catch (e) {
    set({ bookmarks: before });
    throw e;
  }
}

// ───────── 최근 본 ─────────

export function recordView(noticeId: string) {
  const recent = [noticeId, ...state.recent.filter((x) => x !== noticeId)].slice(0, RECENT_MAX);
  set({ recent });
  void AsyncStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  void logEvent(noticeId, 'view');
}

export function clearRecent() {
  set({ recent: [] });
  void AsyncStorage.removeItem(RECENT_KEY);
}

// ───────── 비교 ─────────

/** 비교 목록에 넣거나 뺀다. 꽉 찼으면 false */
export function toggleCompare(noticeId: string): boolean {
  const has = state.compare.includes(noticeId);
  if (!has && state.compare.length >= COMPARE_MAX) return false;
  const compare = has ? state.compare.filter((x) => x !== noticeId) : [...state.compare, noticeId];
  set({ compare });
  void AsyncStorage.setItem(COMPARE_KEY, JSON.stringify(compare));
  if (!has) void logEvent(noticeId, 'compare');
  return true;
}

export function clearCompare() {
  set({ compare: [] });
  void AsyncStorage.removeItem(COMPARE_KEY);
}

// ───────── 숨긴 공고 ("관심 없어요") ─────────

const saveDismissed = (dismissed: readonly string[]) => {
  set({ dismissed });
  void AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed));
};

/** 서버의 dismiss 기록을 지운다 (ids가 없으면 전부). 세션이 없거나 실패해도 화면 동작은 막지 않는다 */
async function deleteDismissEvents(ids?: readonly string[]) {
  if (!supabaseConfigured) return;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return;
  let q = supabase.from('user_events').delete().eq('type', 'dismiss');
  if (ids) q = q.in('notice_id', [...ids]);
  await q;
}

/** 추천에서 숨긴다 ("관심 없어요"). 비슷한 공고는 추천 순서가 내려간다 (내 활동 반영이 켜져 있을 때) */
export function dismissNotice(noticeId: string) {
  if (state.dismissed.includes(noticeId)) return;
  saveDismissed([noticeId, ...state.dismissed].slice(0, DISMISSED_MAX));
  void logEvent(noticeId, 'dismiss');
}

/** 숨김을 되돌린다. 감점이 남지 않게 dismiss 기록도 지운다 */
export function undoDismiss(noticeId: string) {
  if (!state.dismissed.includes(noticeId)) return;
  saveDismissed(state.dismissed.filter((x) => x !== noticeId));
  void deleteDismissEvents([noticeId]);
}

/** 숨긴 공고를 모두 다시 보인다 */
export function clearDismissed() {
  saveDismissed([]);
  void deleteDismissEvents();
}

/** 내 정보 삭제 뒤: 서버 관심은 delete_my_data가 지운다. 기기의 최근 본·비교·숨긴 공고도 비운다 */
export async function resetCollections() {
  await AsyncStorage.multiRemove([RECENT_KEY, COMPARE_KEY, DISMISSED_KEY]);
  set({ status: 'ready', bookmarks: [], recent: [], compare: [], dismissed: [] });
}

// ───────── 카드 불러오기 ─────────

async function fetchCards(ids: readonly string[]): Promise<ListItem[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from('notice_cards').select('*').in('id', [...ids]);
  if (error) throw new Error(error.message);
  const byId = new Map((await withChances((data as NoticeCardRow[]).map(toCard))).map((n) => [n.id, n]));
  // 정정되어 사라진 원공고는 빠진다. 순서는 ids 순서
  return ids.map((id) => byId.get(id)).filter((x): x is ListItem => !!x);
}

/** id 목록의 카드. ids가 바뀌면 다시 불러온다 */
export function useCards(ids: readonly string[]) {
  const key = ids.join(',');
  const [result, setResult] = useState<{ key: string; items: ListItem[]; error: string | null } | null>(null);
  useEffect(() => {
    if (!supabaseConfigured) return;
    let alive = true;
    fetchCards(key ? key.split(',') : [])
      .then((items) => alive && setResult({ key, items, error: null }))
      .catch((e: unknown) => alive && setResult({ key, items: [], error: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
  }, [key]);
  // 이미 받은 카드만 남는 변화(하트를 끔, 순서 바뀜)는 다시 기다리지 않고 바로 보여 준다
  const have = new Map((result && !result.error ? result.items : []).map((n) => [n.id, n]));
  const local = key !== '' && ids.every((id) => have.has(id)) ? { items: ids.map((id) => have.get(id)!), error: null } : null;
  const current = result?.key === key ? result : local;
  const status: 'loading' | 'ready' | 'error' = !supabaseConfigured ? 'error' : !current ? 'loading' : current.error ? 'error' : 'ready';
  return { items: current?.items ?? [], status };
}
