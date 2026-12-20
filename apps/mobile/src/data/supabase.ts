// 앱의 Supabase 클라이언트. 공고는 공개 읽기라 로그인 없이 anon 키로 읽는다 (익명 Auth는 M6).
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey);

export const supabase = createClient(url ?? 'http://127.0.0.1:54321', anonKey ?? 'missing', {
  auth: { persistSession: false, autoRefreshToken: false },
});
