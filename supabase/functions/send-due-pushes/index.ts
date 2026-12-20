// 예약 푸시 발송 Edge Function (M7). pg_cron이 5분마다 POST로 부른다 (migrations/20261220000300_push.sql).
// 인증: Authorization: Bearer <service_role 키>. 앱 사용자는 부를 수 없다.
// 환경 변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (자동 주입), EXPO_ACCESS_TOKEN (선택: Expo 푸시 보안을 켰을 때)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { safeEqual } from '../_shared/ingest/auth.ts';
import { runSendPushes, type DuePush, type ExpoClient, type ExpoReceipt, type ExpoTicket, type PushStore, type Ticket } from '../_shared/push/send.ts';

const EXPO = 'https://exp.host/--/api/v2/push';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function expoClient(accessToken: string | undefined): ExpoClient {
  const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const post = async (path: string, body: unknown) => {
    const res = await fetch(`${EXPO}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`expo ${path} ${res.status}`);
    return (await res.json()) as { data: unknown };
  };
  return {
    send: async (messages) => (await post('send', messages)).data as ExpoTicket[],
    receipts: async (ids) => (await post('getReceipts', { ids })).data as Record<string, ExpoReceipt>,
  };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST만 받습니다' });
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json(500, { error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 없음' });
  if (!safeEqual(req.headers.get('Authorization') ?? '', `Bearer ${serviceKey}`)) return json(401, { error: 'unauthorized' });

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = () => new Date().toISOString();
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };

  const store: PushStore = {
    claim: async (limit) => {
      const r = await db.rpc('claim_due_pushes', { p_limit: limit });
      check(r);
      return (r.data ?? []) as DuePush[];
    },
    markSent: async (id, tickets) =>
      check(await db.from('scheduled_pushes').update({ status: 'sent', sent_at: now(), tickets, claimed_at: null }).eq('id', id)),
    markFailed: async (id, error, tickets) =>
      check(await db.from('scheduled_pushes').update({ status: 'failed', error, tickets: tickets ?? null, claimed_at: null }).eq('id', id)),
    unreceipted: async (limit) => {
      // Expo는 영수증을 24시간만 보관한다 → 그보다 오래된 것은 확인을 포기한다
      const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();
      check(await db.from('scheduled_pushes').update({ receipt_status: 'expired' }).eq('status', 'sent').is('receipt_status', null).lt('sent_at', dayAgo));
      const r = await db
        .from('scheduled_pushes')
        .select('id, tickets')
        .eq('status', 'sent')
        .is('receipt_status', null)
        .lt('sent_at', new Date(Date.now() - 15 * 60_000).toISOString())
        .order('sent_at')
        .limit(limit);
      check(r);
      return (r.data ?? []).map((x) => ({ id: x.id as string, tickets: (x.tickets ?? []) as Ticket[] }));
    },
    saveReceipt: async (id, status) => check(await db.from('scheduled_pushes').update({ receipt_status: status }).eq('id', id)),
    disableTokens: async (tokens) => check(await db.from('push_tokens').update({ disabled_at: now() }).in('expo_token', tokens)),
  };

  try {
    const stats = await runSendPushes(store, expoClient(Deno.env.get('EXPO_ACCESS_TOKEN')));
    console.log(JSON.stringify({ ts: now(), fn: 'send-due-pushes', event: 'done', ...stats }));
    return json(200, stats);
  } catch (e) {
    console.error(JSON.stringify({ ts: now(), fn: 'send-due-pushes', event: 'error', error: String(e) }));
    return json(500, { error: String(e) });
  }
});
