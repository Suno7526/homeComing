// 계정 삭제 Edge Function (M6 후속). 앱의 "내 정보 모두 지우기"가 delete_my_data 다음에 부른다.
// 인증: Authorization: Bearer <사용자 access token>. 그 사용자 자신만 지운다 (다른 사용자 id는 받지 않는다).
// 환경 변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (자동 주입)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { runDeleteAccount } from '../_shared/account/delete.ts';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST만 받습니다' });
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json(500, { error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 없음' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const r = await runDeleteAccount(req.headers.get('Authorization'), {
    async userIdFromJwt(jwt) {
      const { data, error } = await admin.auth.getUser(jwt);
      return error || !data.user ? null : data.user.id;
    },
    async deleteUser(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw new Error(error.message);
    },
  });
  console.log(JSON.stringify({ ts: new Date().toISOString(), fn: 'delete-account', status: r.status }));
  return json(r.status, r.body);
});
