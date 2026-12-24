// 공고 수집 Edge Function. pg_cron이 4시간마다 POST로 부른다 (migrations/20261219000400_ingest_cron.sql).
// 인증: Authorization: Bearer <service_role 키>. anon 키·앱 사용자는 부를 수 없다.
// 요청 body(선택): detail_budget, lh_types, applyhome(false면 끔), boards(false면 게시판 끔), soco_pages(1~60), elyes_pages(1~25),
//   gh_pages(1~30), gh_detail_budget(0~40), sh_pages(1~50), sh_detail_budget(0~40)
// 공고문 PDF → 자격 조건은 CPU를 많이 써서 별도 함수 ingest-pdf가 한다.
// 환경 변수: DATA_GO_KR_KEY (공공데이터포털 인증키, `supabase secrets set`으로 등록), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (자동 주입)
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  createApiClient,
  err,
  intIn,
  ok,
  relayFetch,
  safeEqual,
  runIngest,
  type IngestStore,
  type LogEvent,
  type UpsertStatus,
} from '../_shared/ingest/index.ts';

const log = (e: LogEvent) => console.log(JSON.stringify({ ts: new Date().toISOString(), fn: 'ingest', ...e }));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST만 받습니다' });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('DATA_GO_KR_KEY');
  if (!url || !serviceKey) return json(500, { error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 없음' });
  if (!safeEqual(req.headers.get('Authorization') ?? '', `Bearer ${serviceKey}`)) return json(401, { error: 'unauthorized' });
  if (!apiKey) return json(500, { error: 'DATA_GO_KR_KEY가 설정되지 않았습니다' });

  const body: Record<string, unknown> = await req.json().catch(() => ({}));
  const lhTypes = Array.isArray(body.lh_types)
    ? body.lh_types.filter((t): t is string => typeof t === 'string' && /^(05|06|13|39)$/.test(t))
    : undefined;

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // 실행 제한에 걸려 끝을 못 적은 회차는 실패로 닫고, 진행 중인 회차가 있으면 겹쳐 돌지 않는다
  const tenMinutesAgo = new Date(Date.now() - 10 * 60_000).toISOString();
  await db
    .from('ingest_runs')
    .update({ status: 'failed', error: '실행 시간 초과로 종료됨', finished_at: new Date().toISOString() })
    .eq('status', 'running')
    .lt('started_at', tenMinutesAgo);
  const active = await db
    .from('ingest_runs')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'running')
    .gte('started_at', new Date(Date.now() - 5 * 60_000).toISOString());
  if ((active.count ?? 0) > 0) return json(409, { error: '이미 수집 중입니다' });

  const run = await db.from('ingest_runs').insert({}).select('id').single();
  if (run.error) {
    log({ level: 'error', event: 'run_start_failed', message: run.error.message });
    return json(500, { error: 'ingest_runs 기록 실패' });
  }
  const runId: number = run.data.id;

  const store: IngestStore = {
    async lhDetailedPanIds() {
      const r = await db.rpc('ingest_lh_detailed_ids');
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(new Set<string>(r.data ?? []));
    },
    async ghDetailedIds() {
      const r = await db.rpc('ingest_gh_detailed_ids');
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(new Set<string>(r.data ?? []));
    },
    async locorpDetailedIds() {
      const r = await db.rpc('ingest_locorp_detailed_ids');
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(new Set<string>(r.data ?? []));
    },
    async linkLocorp() {
      const r = await db.rpc('ingest_link_locorp');
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(Number(r.data ?? 0));
    },
    async shDetailedIds() {
      const r = await db.rpc('ingest_sh_detailed_ids');
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(new Set<string>(r.data ?? []));
    },
    async upsert(notice) {
      const r = await db.rpc('ingest_upsert_notice', { p: notice });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(r.data as UpsertStatus);
    },
    async setEligibility(w) {
      const p = {
        source: w.source,
        source_notice_id: w.source_notice_id,
        rows: w.rows,
        only_if_empty: w.onlyIfEmpty === true,
        ...(w.pdf ? { pdf_url: w.pdf.url, pdf_ok: w.pdf.ok } : {}),
      };
      const r = await db.rpc('ingest_set_eligibility', { p });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
    },
  };

  try {
    const startedAt = Date.now();
    const client = createApiClient({ serviceKey: apiKey, log });
    // 공개 게시판(청년안심주택·GH·SH)은 인증키 없이, 요청 사이 2초 이상·재시도 1회·식별 User-Agent로 읽는다
    const boardClient = body.boards === false
      ? undefined
      : createApiClient({
          serviceKey: '',
          log,
          minIntervalMs: 2_000,
          retries: 1,
          timeoutMs: 20_000,
          // 옛 암호 방식만 받는 사이트(전북개발공사)는 DB가 미리 받아 둔 것을 쓴다
          fetch: relayFetch(async (target, userAgent) => {
            const r = await db.rpc('ingest_relay_get', { p_url: target, p_user_agent: userAgent });
            if (r.error) throw new Error(r.error.message);
            return r.data as { status: number; content: string } | null;
          }),
          userAgent: 'jibalim-ingest/0.1 (public housing notice alerts; low frequency; honors robots.txt)',
        });
    const { status, stats } = await runIngest(client, store, log, {
      now: new Date(startedAt),
      lhTypes: lhTypes?.length ? lhTypes : undefined,
      detailBudget: intIn(body.detail_budget, 0, 400, 120),
      detailConcurrency: 3,
      // 호스팅 Edge Function 실행 제한(150초) 안에 저장까지 끝내도록 LH 상세는 75초, 게시판 상세는 115초에서 끊는다
      detailDeadline: startedAt + 75_000,
      boardDeadline: startedAt + 115_000,
      applyhome: body.applyhome !== false,
      boardClient,
      // 평소에는 최근 2쪽(20건). 처음 채울 때만 body.soco_pages로 늘린다 (최대 60쪽)
      socoPages: intIn(body.soco_pages, 1, 60, 2),
      // 롯데 엘리스: 3쪽(약 6주). 처음 채울 때만 elyes_pages로 늘린다 (최대 25쪽)
      elyesPages: intIn(body.elyes_pages, 1, 25, 3),
      // 광역 지방공사 임대 게시판: 게시판별 기본(대개 1쪽, 충남 3쪽). 처음 채울 때만 locorp_pages로 늘린다 (최대 10쪽)
      locorpPages: body.locorp_pages === undefined ? undefined : intIn(body.locorp_pages, 1, 10, 1),
      // 지방공사 상세(접수 기간·첨부): 회차당 6건 (요청 간격 2초 → 약 12초)
      locorpDetailBudget: intIn(body.locorp_detail_budget, 0, 30, 6),
      // GH 청약·임대센터: 게시판별 2쪽, 상세는 회차당 10건 (요청 간격 2초 → 약 30초)
      ghPages: intIn(body.gh_pages, 1, 30, 2),
      ghDetailBudget: intIn(body.gh_detail_budget, 0, 40, 10),
      // SH 모집공고: 2쪽, 상세는 회차당 8건 (요청 간격 2초 → 약 20초). 처음 채울 때만 sh_pages로 늘린다 (최대 50쪽)
      shPages: intIn(body.sh_pages, 1, 50, 2),
      shDetailBudget: intIn(body.sh_detail_budget, 0, 40, 8),
    });
    await db.from('ingest_runs').update({ status, stats, finished_at: new Date().toISOString() }).eq('id', runId);
    return json(200, { run_id: runId, status, stats });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log({ level: 'error', event: 'ingest_crashed', message });
    await db.from('ingest_runs').update({ status: 'failed', error: message, finished_at: new Date().toISOString() }).eq('id', runId);
    return json(500, { run_id: runId, status: 'failed' });
  }
});
