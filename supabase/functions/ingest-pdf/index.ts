// GH 공고문 PDF → 자격 조건, 지방공사(울산·대전) 공고문 PDF → 접수 기간·자격 조건. pg_cron이 매시 40분에 POST로 부른다 (migrations/20261219000800_eligibility_groups.sql).
// PDF 글자 추출은 CPU를 많이 써서 수집 함수(ingest)와 나눴다. 한 번에 1건, 앞 16쪽만 읽는다.
// 인증: Authorization: Bearer <service_role 키>. 요청 body(선택): limit(GH 1~3), locorp_limit(지방공사 0~3, 기본 1)
// 그다음 당첨자 발표일이 빈 공고의 공고문 PDF에서 발표 일시를 읽는다(body winner_limit 0~5, 기본 1, 앞 40쪽).
// 마지막으로 위치(시군구)가 없는 공고의 주택목록 엑셀·공고문 PDF에서 단지 시군구를 읽는다(body area_limit 0~5, 기본 1).
// 그다음 금액이 없는 청년안심주택·GH·지방공사 공고문 PDF에서 공급 금액표를 읽는다(body amount_limit 0~5, 기본 1 — CPU 한도).
// 맨 먼저 접수가 끝난 청약홈 공고의 경쟁률을 받는다(청약홈 경쟁률 API, body competition_limit 0~40, 기본 20, DATA_GO_KR_KEY 없으면 건너뜀) — 지난 회차 경쟁률용.
// 경쟁률 다음에 마이홈포털 상세 화면에서 주택형별 금액을 읽는다(body myhome_limit 0~10, 기본 3, 화면 사이 2초).
// 이어서 LH 건설임대 지난 경쟁률·합격선을 시도별로 받는다(body lh_score_limit 0~20, 기본 2. 시도마다 하루 한 번).
// 그다음 LH 매입임대 공고 상세에서 모집 인원·신청 수를 읽는다(body lh_demand_limit 0~10, 기본 2) — 지난 회차 경쟁률.
// PDF 파일과 글자는 저장하지 않는다. 받는 호스트는 client.ts BYTE_HOSTS(GH CDN·울산·대전·인천 공사·청년안심주택)만, 15MB 상한.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { extractText, getDocumentProxy } from 'npm:unpdf@3.1.0';
import { intIn, safeEqual } from '../_shared/ingest/auth.ts';
import {
  createApiClient,
  err,
  ok,
  runAmountPdf,
  runAreaFile,
  runWinnerPdf,
  xlsxCells,
  xlsxRows,
  runCompetition,
  runLhDemand,
  runLhScores,
  runMyhomeAmounts,
  runGhPdf,
  runLocorpPdf,
  type AmountPdfCandidate,
  type AreaFileCandidate,
  type CompetitionCandidate,
  type CompetitionStats,
  type PdfStats,
  type IngestStore,
  type LhDemandCandidate,
  type LogEvent,
  type MyhomeAmountCandidate,
  type PdfCandidate,
} from '../_shared/ingest/index.ts';

/** 소득 문장은 실측 10건에서 늦어도 15쪽 안에 나왔다 */
const MAX_PDF_PAGES = 16;
/** 당첨자 발표는 공고문 뒤쪽(대구 29쪽 중 20쪽)에 있어 더 읽는다. 29쪽 글자 추출 ≈ 0.3초 (2026-12-22 실측) */
const MAX_WINNER_PDF_PAGES = 40;

const log = (e: LogEvent) => console.log(JSON.stringify({ ts: new Date().toISOString(), fn: 'ingest-pdf', ...e }));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function pdfText(bytes: Uint8Array, maxPages = MAX_PDF_PAGES): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const pages = Array.from({ length: Math.min(maxPages, pdf.numPages) }, (_, i) => i + 1);
  const { text } = await extractText(pdf, { pages, mergePages: false });
  return text.join('\n');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST만 받습니다' });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json(500, { error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 없음' });
  if (!safeEqual(req.headers.get('Authorization') ?? '', `Bearer ${serviceKey}`)) return json(401, { error: 'unauthorized' });

  const body: Record<string, unknown> = await req.json().catch(() => ({}));
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const store: IngestStore = {
    async lhDetailedPanIds() {
      return ok(new Set<string>());
    },
    async upsert() {
      return err({ code: 'api', source: 'db', message: 'ingest-pdf는 공고를 저장하지 않는다' });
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
    async ghPdfCandidates(limit) {
      const r = await db.rpc('ingest_gh_pdf_candidates', { p_limit: limit });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as PdfCandidate[]);
    },
    async locorpPdfCandidates(limit) {
      const r = await db.rpc('ingest_locorp_pdf_candidates', { p_limit: limit });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as PdfCandidate[]);
    },
    async amountPdfCandidates(limit) {
      const r = await db.rpc('ingest_amount_pdf_candidates', { p_limit: limit });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as AmountPdfCandidate[]);
    },
    async setPdfAmounts(input) {
      const r = await db.rpc('ingest_set_pdf_amounts', { p: input });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
    },
    async areaFileCandidates(limit) {
      const r = await db.rpc('ingest_area_file_candidates', { p_limit: limit });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as AreaFileCandidate[]);
    },
    async setFileAreas(input) {
      const r = await db.rpc('ingest_set_file_areas', { p: input });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
    },
    async winnerPdfCandidates(limit) {
      const r = await db.rpc('ingest_winner_pdf_candidates', { p_limit: limit });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as AmountPdfCandidate[]);
    },
    async setPdfWinner(input) {
      const r = await db.rpc('ingest_set_pdf_winner', { p: input });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
    },
    async setLocorpPeriod(input) {
      const r = await db.rpc('ingest_set_locorp_period', { p: input });
      return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
    },
  };

  const startedAt = Date.now();
  const board = createApiClient({
    serviceKey: '',
    log,
    minIntervalMs: 2_000,
    retries: 1,
    timeoutMs: 30_000,
    userAgent: 'jibalim-ingest/0.1 (public housing notice alerts; low frequency; honors robots.txt)',
  });
  try {
    const deadline = startedAt + 100_000;
    // 경쟁률은 PDF처럼 CPU를 쓰지 않으니 먼저 (PDF가 CPU 한도에 걸려도 남는다)
    const apiKey = Deno.env.get('DATA_GO_KR_KEY');
    let competition: CompetitionStats | null = null;
    let lhScores: PdfStats | null = null;
    if (apiKey) {
      const api = createApiClient({ serviceKey: apiKey, log });
      competition = await runCompetition(
        api,
        {
          async competitionCandidates(limit) {
            const r = await db.rpc('ingest_competition_candidates', { p_limit: limit });
            return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as CompetitionCandidate[]);
          },
          async setCompetition(input) {
            const r = await db.rpc('ingest_set_competition', { p: input });
            return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
          },
        },
        log,
        { limit: intIn(body.competition_limit, 0, 40, 20), deadline: startedAt + 40_000 },
      );
      log({ level: competition.errors.length ? 'warn' : 'info', event: 'competition_done', ...competition, errors: competition.errors.length });
      lhScores = await runLhScores(
        api,
        {
          async lhScoreCandidates(limit) {
            const r = await db.rpc('ingest_lh_score_candidates', { p_limit: limit });
            return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as { sido: string }[]);
          },
          async setLhScores(input) {
            const r = await db.rpc('ingest_set_lh_scores', { p: input });
            return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
          },
        },
        log,
        { limit: intIn(body.lh_score_limit, 0, 20, 2), deadline: startedAt + 45_000 },
      );
      log({ level: lhScores.errors.length ? 'warn' : 'info', event: 'lh_scores_done', ...lhScores, errors: lhScores.errors.length });
    }
    const myhome = await runMyhomeAmounts(
      board,
      {
        async myhomeAmountCandidates(limit) {
          const r = await db.rpc('ingest_myhome_amount_candidates', { p_limit: limit });
          return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as MyhomeAmountCandidate[]);
        },
        async setMyhomeAmounts(input) {
          const r = await db.rpc('ingest_set_myhome_amounts', { p: input });
          return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
        },
      },
      log,
      { limit: intIn(body.myhome_limit, 0, 10, 3), deadline: startedAt + 60_000 },
    );
    log({ level: myhome.errors.length ? 'warn' : 'info', event: 'myhome_web_done', ...myhome, errors: myhome.errors.length });
    const lhDemand = await runLhDemand(
      board,
      {
        async lhDemandCandidates(limit) {
          const r = await db.rpc('ingest_lh_demand_candidates', { p_limit: limit });
          return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok((r.data ?? []) as LhDemandCandidate[]);
        },
        async setLhDemand(input) {
          const r = await db.rpc('ingest_set_lh_demand', { p: input });
          return r.error ? err({ code: 'api', source: 'db', message: r.error.message }) : ok(String(r.data));
        },
      },
      log,
      { limit: intIn(body.lh_demand_limit, 0, 10, 2), deadline: startedAt + 70_000 },
    );
    log({ level: lhDemand.errors.length ? 'warn' : 'info', event: 'lh_demand_done', ...lhDemand, errors: lhDemand.errors.length });
    const stats = await runGhPdf(board, store, log, { pdfText, limit: intIn(body.limit, 1, 3, 1), deadline });
    log({ level: stats.errors.length ? 'warn' : 'info', event: 'pdf_done', ...stats, errors: stats.errors.length });
    const locorp = await runLocorpPdf(board, store, log, { pdfText, limit: intIn(body.locorp_limit, 0, 3, 1), deadline });
    log({ level: locorp.errors.length ? 'warn' : 'info', event: 'locorp_pdf_done', ...locorp, errors: locorp.errors.length });
    const amounts = await runAmountPdf(board, store, log, { pdfText, xlsxRows, limit: intIn(body.amount_limit, 0, 5, 1), deadline });
    log({ level: amounts.errors.length ? 'warn' : 'info', event: 'amount_pdf_done', ...amounts, errors: amounts.errors.length });
    const areas = await runAreaFile(board, store, log, { pdfText, xlsxCells, limit: intIn(body.area_limit, 0, 5, 1), deadline });
    log({ level: areas.errors.length ? 'warn' : 'info', event: 'area_file_done', ...areas, errors: areas.errors.length });
    const winner = await runWinnerPdf(board, store, log, { pdfText: (b) => pdfText(b, MAX_WINNER_PDF_PAGES), limit: intIn(body.winner_limit, 0, 5, 1), deadline });
    log({ level: winner.errors.length ? 'warn' : 'info', event: 'winner_pdf_done', ...winner, errors: winner.errors.length });
    return json(200, { ...stats, locorp, amounts, areas, winner, competition, lhScores, myhome, lhDemand });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log({ level: 'error', event: 'pdf_crashed', message });
    return json(500, { error: message });
  }
});
