// 푸시 알림 (M7): 권한·기기 토큰 등록, 공고별 구독, 기본 시점, 알림을 눌렀을 때 상세로 이동.
// 예약 시각 계산과 발송은 서버가 한다 (구독을 쓰면 DB 트리거가 scheduled_pushes를 다시 만든다).
// 웹은 푸시를 받을 수 없어 PUSH_SUPPORTED=false로 켜는 버튼을 막는다.
import { DEFAULT_PUSH_OFFSETS, normalizeOffsets, type PushOffset } from '@homecoming/shared';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { logEvent } from './behavior';
import { ensureSession, supabase, supabaseConfigured } from './supabase';

export const PUSH_SUPPORTED = Platform.OS === 'ios' || Platform.OS === 'android';
/** 이 앱으로는 알림을 받을 수 없는 이유. 받을 수 있으면 null. 안드로이드 Expo Go(시험용 앱)는 원격 푸시가 빠져 있다 */
export const PUSH_UNAVAILABLE: string | null = !PUSH_SUPPORTED
  ? '알림은 iPhone·Android 앱에서 받을 수 있어요'
  : Platform.OS === 'android' && Constants.executionEnvironment === 'storeClient'
    ? '지금 쓰는 Expo Go에서는 알림을 받을 수 없어요. 집알림 설치용 앱에서 켤 수 있어요'
    : // Firebase(FCM) 설정 전의 설치용 앱은 기기 토큰을 받지 못한다 (app.json extra.androidPush)
      Platform.OS === 'android' && Constants.expoConfig?.extra?.androidPush !== true
      ? '알림은 준비하고 있어요. 다음 버전에서 켤 수 있어요'
      : null;
/** 서버 발송 함수와 같은 이름 (supabase/functions/_shared/push/send.ts ANDROID_CHANNEL) */
const ANDROID_CHANNEL = 'notices';

export type Permission = 'granted' | 'denied' | 'undetermined';

export interface PushState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** 공고 id → 그 공고만의 시점 (null이면 기본 시점) */
  subs: ReadonlyMap<string, readonly PushOffset[] | null>;
  defaults: readonly PushOffset[];
  error?: string;
}

const EMPTY: PushState = { status: 'idle', subs: new Map(), defaults: DEFAULT_PUSH_OFFSETS };
let state: PushState = EMPTY;
const listeners = new Set<() => void>();
const set = (next: PushState) => {
  state = next;
  listeners.forEach((l) => l());
};

async function load(): Promise<void> {
  if (!supabaseConfigured) return set({ ...EMPTY, status: 'ready' });
  set({ ...state, status: 'loading' });
  try {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return set({ ...EMPTY, status: 'ready' });
    const [subs, prefs] = await Promise.all([
      supabase.from('push_subscriptions').select('notice_id, offsets'),
      supabase.from('push_preferences').select('default_offsets').maybeSingle(),
    ]);
    if (subs.error) throw new Error(subs.error.message);
    if (prefs.error) throw new Error(prefs.error.message);
    const map = new Map<string, readonly PushOffset[] | null>();
    for (const r of (subs.data ?? []) as { notice_id: string; offsets: string[] | null }[]) {
      map.set(r.notice_id, r.offsets ? normalizeOffsets(r.offsets) : null);
    }
    const raw = (prefs.data as { default_offsets?: string[] } | null)?.default_offsets;
    set({ status: 'ready', subs: map, defaults: raw ? normalizeOffsets(raw) : DEFAULT_PUSH_OFFSETS });
  } catch (e) {
    set({ ...state, status: 'error', error: e instanceof Error ? e.message : String(e) });
  }
}

/** 구독·기본 시점. 처음 쓸 때 한 번 불러온다 */
export function usePush(): PushState & { reload: () => void } {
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
  return { ...snap, reload: () => void load() };
}

/** 내 정보 삭제 뒤 비운다 (data/profile.ts) */
export function resetPush() {
  set({ ...EMPTY, status: 'ready' });
}

/** 공고에 실제로 쓰이는 시점 */
export function effectiveOffsets(s: PushState, noticeId: string): readonly PushOffset[] {
  return s.subs.get(noticeId) ?? s.defaults;
}

// ───────── 권한·토큰 ─────────

export async function getPermission(): Promise<Permission> {
  if (!PUSH_SUPPORTED) return 'denied';
  const p = await Notifications.getPermissionsAsync();
  if (p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(): Promise<Permission> {
  if (!PUSH_SUPPORTED) return 'denied';
  const p = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true } });
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** 이 기기의 Expo 푸시 토큰을 서버에 등록한다. 시뮬레이터·EAS 프로젝트 없음은 이유를 담아 실패한다 */
export async function registerDevice(): Promise<void> {
  if (PUSH_UNAVAILABLE) throw new Error(PUSH_UNAVAILABLE);
  if (!Device.isDevice) throw new Error('시뮬레이터에서는 푸시 토큰을 받을 수 없어요');
  const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error('EAS 프로젝트가 아직 연결되지 않았어요 (eas init)');
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await ensureSession();
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw new Error(error.message);
}

// ───────── 구독 ─────────

/** 공고 알림 켜기. offsets를 주지 않으면 기본 시점을 따른다 */
export async function subscribe(noticeId: string, offsets: readonly PushOffset[] | null = null): Promise<void> {
  const userId = await ensureSession();
  const clean = offsets ? normalizeOffsets(offsets) : null;
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ user_id: userId, notice_id: noticeId, offsets: clean }, { onConflict: 'user_id,notice_id' });
  if (error) throw new Error(error.message);
  const subs = new Map(state.subs);
  subs.set(noticeId, clean);
  set({ ...state, status: 'ready', subs });
}

export async function unsubscribe(noticeId: string): Promise<void> {
  const { error } = await supabase.from('push_subscriptions').delete().eq('notice_id', noticeId);
  if (error) throw new Error(error.message);
  const subs = new Map(state.subs);
  subs.delete(noticeId);
  set({ ...state, subs });
}

export async function setDefaultOffsets(offsets: readonly PushOffset[]): Promise<void> {
  const userId = await ensureSession();
  const clean = normalizeOffsets(offsets);
  const { error } = await supabase.from('push_preferences').upsert({ user_id: userId, default_offsets: clean }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
  set({ ...state, status: 'ready', defaults: clean });
}

/** 권한을 받은 뒤 알림 켜기: 이 기기 토큰을 등록하고 공고를 구독한다 */
export async function enableAlerts(noticeId: string): Promise<void> {
  await registerDevice();
  await subscribe(noticeId);
}

// ───────── 알림 표시·열기 ─────────

/** 앱 시작 때 한 번: 앱이 켜져 있을 때도 배너를 보이고, 안드로이드 채널을 만든다 */
export function setupNotifications() {
  if (!PUSH_SUPPORTED) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
  // Expo Go(안드로이드)는 원격 푸시가 없고, 채널을 만들면 NullPointerException으로 거절된다. 개발 빌드·스토어 빌드에서만 만든다
  if (Platform.OS === 'android' && Constants.executionEnvironment !== 'storeClient') {
    Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
      name: '공고 알림',
      importance: AndroidImportance.HIGH,
    }).catch(() => undefined);
  }
}

const handled = new Set<string>();

/** 알림을 누르면 공고 상세로 (앱이 꺼져 있다가 열린 경우 포함). 같은 알림은 한 번만 */
function useNativeNotificationRouting() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response) return;
    const id = response.notification.request.identifier;
    if (handled.has(id)) return;
    handled.add(id);
    const data = response.notification.request.content.data as { notice_id?: unknown } | undefined;
    const noticeId = typeof data?.notice_id === 'string' ? data.notice_id : null;
    if (!noticeId) return;
    router.push({ pathname: '/notice/[id]', params: { id: noticeId } });
    void logPushOpen(noticeId);
  }, [response]);

  // 권한이 있으면 시작할 때마다 토큰을 다시 등록한다 (토큰이 바뀌거나 사용자가 바뀐 경우)
  useEffect(() => {
    void getPermission().then((p) => (p === 'granted' ? registerDevice().catch(() => {}) : undefined));
  }, []);
}

/** 웹에는 알림 응답 API가 없다 (부르면 예외) → 아무것도 하지 않는 훅 */
export const useNotificationRouting: () => void = PUSH_SUPPORTED ? useNativeNotificationRouting : () => {};

const logPushOpen = (noticeId: string) => logEvent(noticeId, 'push_open');
