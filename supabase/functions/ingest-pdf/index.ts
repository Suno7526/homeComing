// GH 공고문 PDF → 자격 조건, 지방공사(울산·대전) 공고문 PDF → 접수 기간·자격 조건. pg_cron이 매시 40분에 POST로 부른다 (migrations/20261219000800_eligibility_groups.sql).
// PDF 글자 추출은 CPU를 많이 써서 수집 함수(ingest)와 나눴다. 한 번에 1건, 앞 16쪽만 읽는다.
// 인증: Authorization: Bearer <service_role 키>. 요청 body(선택): limit(GH 1~3), locorp_limit(지방공사 0~3, 기본 1)
// 그다음 금액이 없는 청년안심주택·GH·지방공사 공고문 PDF에서 공급 금액표를 읽는다(body amount_limit 0~5, 기본 1 — CPU 한도).
// PDF 파일과 글자는 저장하지 않는다. 받는 호스트는 client.ts BYTE_HOSTS(GH CDN·울산·대전·인천 공사·청년안심주택)만, 15MB 상한.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { extractText, getDocumentProxy } from 'npm:unpdf@3.1.0';
import { intIn, safeEqual } from '../_shared/ingest/auth.ts';
import {
  createApiClient,
  err,
  ok,
  runAmountPdf,
  runGhPdf,
  runLocorpPdf,
  type AmountPdfCandidate,
  type IngestStore,
  type LogEvent,
  type PdfCandidate,
} from '../_shared/ingest/index.ts';

/** 소득 문장은 실측 10건에서 늦어도 15쪽 안에 나왔다 */
const MAX_PDF_PAGES = 16;

const log = (e: LogEvent) => console.log(JSON.stringify({ ts: new Date().toISOString(), fn: 'ingest-pdf', ...e }));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const pages = Array.from({ length: MAX_PDF_PAGES }, (_, i) => i + 1);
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
    const stats = await runGhPdf(board, store, log, { pdfText, limit: intIn(body.limit, 1, 3, 1), deadline });
    log({ level: stats.errors.length ? 'warn' : 'info', event: 'pdf_done', ...stats, errors: stats.errors.length });
    const locorp = await runLocorpPdf(board, store, log, { pdfText, limit: intIn(body.locorp_limit, 0, 3, 1), deadline });
    log({ level: locorp.errors.length ? 'warn' : 'info', event: 'locorp_pdf_done', ...locorp, errors: locorp.errors.length });
    const amounts = await runAmountPdf(board, store, log, { pdfText, limit: intIn(body.amount_limit, 0, 5, 1), deadline });
    log({ level: amounts.errors.length ? 'warn' : 'info', event: 'amount_pdf_done', ...amounts, errors: amounts.errors.length });
    return json(200, { ...stats, locorp, amounts });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log({ level: 'error', event: 'pdf_crashed', message });
    return json(500, { error: message });
  }
});
