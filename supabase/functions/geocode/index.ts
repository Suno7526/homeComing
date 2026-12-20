// 단지 주소 → 좌표 Edge Function (M8 지도). pg_cron이 수집 20분 뒤에 POST로 부른다 (migrations/20261220000500_geo_points.sql).
// 인증: Authorization: Bearer <service_role 키>. 요청 body(선택): limit(1~200, 기본 40)
// 환경 변수: JUSO_SEARCH_KEY(도로명주소 검색 API 승인키), JUSO_COORD_KEY(좌표제공 검색 API 승인키). `supabase secrets set`으로 등록.
//   둘 중 하나라도 없으면 아무것도 하지 않고 200 { skipped: true }를 돌려준다 (키 승인 전에도 cron이 실패로 쌓이지 않게).
// 이용 조건: 키 신청서의 활용 목적에 "좌표를 자체 DB에 저장해 지도에 표시"를 밝힌 키만 쓴다.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { err, intIn, ok, safeEqual, type LogEvent } from '../_shared/ingest/index.ts';
import { createJusoGeocoder } from '../_shared/geo/juso.ts';
import { runGeocode, type GeoStore } from '../_shared/geo/run.ts';

const log = (e: LogEvent) => console.log(JSON.stringify({ ts: new Date().toISOString(), fn: 'geocode', ...e }));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST만 받습니다' });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json(500, { error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 없음' });
  if (!safeEqual(req.headers.get('Authorization') ?? '', `Bearer ${serviceKey}`)) return json(401, { error: 'unauthorized' });

  const searchKey = Deno.env.get('JUSO_SEARCH_KEY');
  const coordKey = Deno.env.get('JUSO_COORD_KEY');
  if (!searchKey || !coordKey) {
    log({ level: 'info', event: 'geo_skipped_no_key' });
    return json(200, { skipped: true, reason: 'JUSO_SEARCH_KEY / JUSO_COORD_KEY 없음' });
  }

  const body: Record<string, unknown> = await req.json().catch(() => ({}));
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const store: GeoStore = {
    async pending(limit) {
      const r = await db.rpc('geo_pending_addresses', { p_limit: limit });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as string[]);
    },
    async save(rows) {
      const r = await db.rpc('geo_save_points', { p: rows });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(Number(r.data ?? 0));
    },
  };

  const startedAt = Date.now();
  const geocoder = createJusoGeocoder({ searchKey, coordKey, log });
  // 주소 하나에 호출 2번 × 간격 0.3초. 40건이면 약 25초. 실행 제한(150초) 안에서 100초에 끊는다
  const stats = await runGeocode(store, geocoder, log, { limit: intIn(body.limit, 1, 200, 40), deadline: startedAt + 100_000 });
  return json(200, { stats });
});
