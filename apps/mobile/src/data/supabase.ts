// 앱의 Supabase 클라이언트. 공고는 공개 읽기라 로그인 없이 읽고,
// 프로필을 저장할 때만 익명 로그인한다 (ensureSession). 세션은 기기 저장소(AsyncStorage)에 둔다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey);

export const supabase = createClient(url ?? 'http://127.0.0.1:54321', anonKey ?? 'missing', {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

// 앱이 앞에 있을 때만 토큰을 갱신한다 (Supabase RN 권장)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}

/** 지금 세션의 사용자 id. 없으면 익명으로 로그인한다 (이름·이메일을 묻지 않는다) */
export async function ensureSession(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signed, error } = await supabase.auth.signInAnonymously();
  if (error || !signed.user) throw new Error(error?.message ?? '익명 로그인에 실패했어요');
  return signed.user.id;
}

export type SessionState = { status: 'loading' } | { status: 'ready'; session: Session | null };

/** 세션 상태. 로그인·로그아웃·삭제 때 바로 바뀐다 */
export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) setState({ status: 'ready', session: data.session });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) setState({ status: 'ready', session });
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return state;
}
