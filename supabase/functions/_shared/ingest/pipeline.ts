// 수집 한 회차: 마이홈(임대·분양) + LH 목록 → LH 상세·공급(호출 예산 안에서) → 합치기
//   + 청약홈(공공지원민간임대·민간임대) + 서울 청년안심주택·GH·SH 게시판(boardClient가 있을 때) → 저장.
// 소스 하나가 실패해도 나머지는 저장하고 partial로 끝낸다.
import { extractEligibility } from '../eligibility/extract.ts';
import type { EligibilityPayload } from '../eligibility/types.ts';
import { isApplyhomeRental, normalizeApplyhome, parseApplyhomeResponse, type ApplyhomeItem } from './applyhome.ts';
import {
  dropCoveredByLh,
  isPublicSupply,
  normalizeApplyhomeSale,
  parseApplyhomeModels,
  type ApplyhomeModel,
  type ApplyhomeSaleOp,
} from './applyhome-sale.ts';
import type { ApiClient } from './client.ts';
import { contentHash } from './hash.ts';
import { lhCorrections, lhDetailParams, lhRankText, normalizeLh, parseLhBlocks, parseLhList, type LhBlocks, type LhListItem } from './lh.ts';
import { mergeNotices } from './merge.ts';
import { kstEnd, kstStart, parseDate } from './parse.ts';
import { GH_BOARDS, normalizeGh, parseGhDetail, parseGhList, pickGhForDetail, type GhBoard, type GhDetail, type GhListItem } from './gh.ts';
import { normalizeMyhome, parseMyhomeResponse, type MyhomeItem } from './myhome.ts';
import { parseMyhomeAmounts, type WebAmountRow } from './myhome-web.ts';
import { isShRecruit, normalizeSh, parseShDetail, parseShList, pickShForDetail, SH_LIST_FORM, type ShDetail, type ShListItem } from './sh.ts';
import { normalizeSoco, parseSocoList, type SocoItem } from './soco.ts';
import { normalizeElyes, parseElyesList, type ElyesItem } from './elyes.ts';
import { LOCORP_BOARDS, LOCORP_IDS, locorpKey, normalizeLocorpAll, parseLocorpDetail, parseLocorpPeriod, parseLocorpHtml, parseLocorpJson, pickLocorpForDetail, type LocorpDetail, type LocorpItem } from './locorp.ts';
import { parseListAmounts, parsePdfAmounts, type PdfAmountRow } from './pdf-amounts.ts';
import { supplyFromNoticeText } from './pdf-supply.ts';
import { areasFromListCells, areasFromNoticeText } from './pdf-areas.ts';
import { winnerFromNoticeText } from './pdf-schedule.ts';
import { ok, type IngestError, type Logger, type NoticeCategory, type NoticePayload, type Result, type UpsertStatus } from './types.ts';

export interface IngestStore {
  /** 이미 LH 상세까지 저장된 공고의 PAN_ID */
  lhDetailedPanIds(): Promise<Result<Set<string>>>;
  upsert(notice: NoticePayload & { content_hash: string }): Promise<Result<UpsertStatus>>;
  /** 이미 GH 상세까지 저장된 공고 키(sr7150-931 꼴). 없으면 모두 미상세로 본다 */
  ghDetailedIds?(): Promise<Result<Set<string>>>;
  /** 이미 SH 상세까지 저장된 공고 seq */
  shDetailedIds?(): Promise<Result<Set<string>>>;
  /** 지방공사 상세를 이미 읽은 source_notice_id (`daegu-9089`) */
  locorpDetailedIds?(): Promise<Result<Set<string>>>;
  /** 마이홈·청약홈으로도 들어온 지방공사 공고를 하나로 잇고 접수기간은 기관 원문을 쓴다 (ingest_link_locorp). 이은 수 */
  linkLocorp?(): Promise<Result<number>>;
  /** 자격 조건 저장 (ingest_set_eligibility). pdf가 있으면 공고문 PDF 시도도 기록한다 */
  setEligibility?(input: EligibilityWrite): Promise<Result<string>>;
  /** 공고문 PDF를 아직 읽지 않은 GH 공고 (ingest_gh_pdf_candidates) */
  ghPdfCandidates?(limit: number): Promise<Result<PdfCandidate[]>>;
  /** 접수 일정이 없고 공고문 PDF를 아직 안 읽은 지방공사 공고 (ingest_locorp_pdf_candidates) */
  locorpPdfCandidates?(limit: number): Promise<Result<PdfCandidate[]>>;
  /** 공고문 PDF에서 읽은 접수 기간 저장 (ingest_set_locorp_period). 이후 목록만 읽은 회차가 덮지 않도록 providers에 locorp_pdf를 붙인다 */
  setLocorpPeriod?(input: { source_notice_id: string; starts_at: string; ends_at: string | null }): Promise<Result<string>>;
  /** 금액이 하나도 없고 공고문 PDF가 있는 청년안심주택·GH·지방공사 공고 (ingest_amount_pdf_candidates) */
  amountPdfCandidates?(limit: number): Promise<Result<AmountPdfCandidate[]>>;
  /** 공고문 PDF에서 읽은 금액 저장 (ingest_set_pdf_amounts). ok=false면 시도만 기록 */
  setPdfAmounts?(input: PdfAmountsWrite): Promise<Result<string>>;
  /** 위치(시군구)가 없고 공고문 PDF·주택목록 엑셀이 있는 공고의 파일들 (ingest_area_file_candidates) */
  areaFileCandidates?(limit: number): Promise<Result<AreaFileCandidate[]>>;
  /** 파일에서 읽은 시군구 저장 (ingest_set_file_areas). ok=false면 시도만 기록 */
  setFileAreas?(input: FileAreasWrite): Promise<Result<string>>;
  /** 접수 일정은 있는데 당첨자 발표가 없고 공고문 PDF가 있는 공고 (ingest_winner_pdf_candidates) */
  winnerPdfCandidates?(limit: number): Promise<Result<AmountPdfCandidate[]>>;
  /** 공고문 PDF에서 읽은 당첨자 발표 일시 저장 (ingest_set_pdf_winner). ok=false면 시도만 기록 */
  setPdfWinner?(input: PdfWinnerWrite): Promise<Result<string>>;
}

export interface PdfWinnerWrite {
  source: NoticePayload['source'];
  source_notice_id: string;
  file_url: string;
  ok: boolean;
  /** KST ISO. 못 찾으면 없음 */
  winner_at?: string | null;
}

/** 후보 파일 한 줄 (공고 하나에 공고문 PDF·주택목록 엑셀 최대 2줄) */
export interface AreaFileCandidate {
  source: NoticePayload['source'];
  source_notice_id: string;
  region_sido: string | null;
  file_kind: 'pdf' | 'xlsx';
  file_name: string;
  file_url: string;
}

export interface FileAreasWrite {
  source: NoticePayload['source'];
  source_notice_id: string;
  file_url: string;
  ok: boolean;
  areas?: string[];
}

export interface AmountPdfCandidate extends PdfCandidate {
  source: NoticePayload['source'];
  /** 주택목록 엑셀. 공고문에 금액이 없으면("첨부 주택목록 참조") 여기서 읽는다 */
  list_url?: string | null;
}

export interface PdfAmountsWrite {
  source: NoticePayload['source'];
  source_notice_id: string;
  file_url: string;
  ok: boolean;
  rows?: PdfAmountRow[];
  /** 공고문에서 읽은 모집 세대수 */
  supply_count?: number | null;
}

export interface EligibilityWrite {
  source: NoticePayload['source'];
  source_notice_id: string;
  rows: EligibilityPayload[];
  pdf?: { url: string; ok: boolean };
  /** 이미 저장된 줄이 있으면 두기 */
  onlyIfEmpty?: boolean;
}

export interface PdfCandidate {
  source_notice_id: string;
  title: string;
  house_type: string | null;
  file_name: string;
  file_url: string;
}

export interface IngestOptions {
  now: Date;
  /** LH 공고유형: 05 분양, 06 임대, 13 주거복지, 39 신혼희망타운 */
  lhTypes?: string[];
  /** 상세+공급 호출 수 상한 (공고 하나에 2회) */
  detailBudget?: number;
  myhomeMonthsBack?: number;
  lhDaysBack?: number;
  /** 청약홈 공공분양 모집공고일 기준. 기본 90일 */
  saleDaysBack?: number;
  pageSize?: number;
  maxPages?: number;
  /** 상세 호출 동시 실행 수 */
  detailConcurrency?: number;
  /** 저장 RPC 동시 실행 수 */
  upsertConcurrency?: number;
  /** 이 시각(epoch ms)이 지나면 남은 상세 호출은 다음 회차로 미룬다. Edge Function 실행 시간 제한 대비 */
  detailDeadline?: number;
  clock?: () => number;
  /** 청약홈 API를 받을지 (기본 true) */
  applyhome?: boolean;
  /** 청약홈 분양 공고 중 공공 공급분(공공분양·공공 무순위·임의공급)을 받을지 (기본 true, applyhome이 false면 같이 꺼진다) */
  applyhomeSale?: boolean;
  /** 공개 게시판용 호출기 (요청 간격을 넉넉히 둔 별도 인스턴스). 없으면 게시판 수집을 건너뛴다 */
  boardClient?: ApiClient;
  /** 청년안심주택 목록을 몇 쪽까지 읽을지 (1쪽 10건, 기본 2) */
  socoPages?: number;
  /** 롯데 엘리스 모집 목록을 몇 쪽까지 읽을지 (1쪽 10건, 기본 3 ≈ 6주) */
  elyesPages?: number;
  /** 지방공사 임대 게시판을 몇 쪽까지 읽을지. 없으면 게시판별 기본값(대개 1쪽, 충남 3쪽) */
  locorpPages?: number;
  /** 지방공사 상세(접수 기간)를 회차당 몇 건까지 읽을지 (기본 6) */
  locorpDetailBudget?: number;
  /** GH 게시판별로 몇 쪽까지 읽을지 (1쪽 10건, 기본 2) */
  ghPages?: number;
  /** GH 상세 페이지를 회차당 몇 건까지 읽을지 (기본 10) */
  ghDetailBudget?: number;
  /** SH 모집공고 목록을 몇 쪽까지 읽을지 (1쪽 10건, 기본 2) */
  shPages?: number;
  /** SH 상세 페이지를 회차당 몇 건까지 읽을지 (기본 8) */
  shDetailBudget?: number;
  /** 이 시각(epoch ms)이 지나면 남은 게시판 상세는 다음 회차로 미룬다 */
  boardDeadline?: number;
}

export interface IngestStats {
  api_calls: number;
  myhome_items: number;
  lh_items: number;
  lh_detailed: number;
  applyhome_items: number;
  /** 청약홈 공공분양·무순위·임의공급 (LH API와 겹치는 LH 단독 사업은 뺀 뒤) */
  applyhome_sale_items: number;
  soco_items: number;
  elyes_items: number;
  locorp_items: number;
  locorp_detailed: number;
  locorp_linked: number;
  gh_items: number;
  gh_detailed: number;
  sh_items: number;
  sh_detailed: number;
  /** 자격 조건을 새로 저장한 공고 */
  eligibility_set: number;
  /** 예산·시간이 모자라 다음 회차로 미룬 상세 */
  detail_deferred: number;
  notices: number;
  inserted: number;
  updated: number;
  unchanged: number;
  skipped_less_complete: number;
  failed: number;
  errors: IngestError[];
}

export type RunStatus = 'ok' | 'partial' | 'failed';

const MAX_ERRORS = 20;
const DAY = 86_400_000;
/** 한국 날짜 YYYY-MM-DD */
const kstToday = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10);

/** KST 기준 날짜 조각 */
function kst(date: Date) {
  const d = new Date(date.getTime() + 9 * 3_600_000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
const pad = (n: number) => String(n).padStart(2, '0');

/** 최대 limit개씩 동시에 처리한다. 결과 순서는 입력 순서와 같다 */
export async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}

export function myhomeWindow(now: Date, monthsBack: number): { yearMtBegin: string; yearMtEnd: string } {
  const { y, m } = kst(now);
  const start = new Date(Date.UTC(y, m - 1 - monthsBack, 1));
  return { yearMtBegin: `${start.getUTCFullYear()}${pad(start.getUTCMonth() + 1)}`, yearMtEnd: `${y}${pad(m)}` };
}

const LH_DAYS_BACK = 400;

export function lhWindow(now: Date, daysBack: number): { PAN_NT_ST_DT: string; CLSG_DT: string } {
  const fmt = (t: number) => {
    const { y, m, d } = kst(new Date(t));
    return `${y}.${pad(m)}.${pad(d)}`;
  };
  // CLSG_DT는 마감일 상한이다. 상시 모집은 마감이 1년 뒤일 수 있어 넉넉히 잡는다
  return { PAN_NT_ST_DT: fmt(now.getTime() - daysBack * DAY), CLSG_DT: fmt(now.getTime() + 400 * DAY) };
}

/**
 * 상세를 받을 공고 고르기: 아직 상세가 없는 공고 → 접수 마감 전 공고, 각각 최근 게시 순.
 * closedSince("2026.12.19")를 주면 마감일이 그날 이후인 '접수마감' 공고도 다시 받는다 (선착순이 일찍 끝난 것을 반영)
 */
export function pickForDetail(items: LhListItem[], detailed: Set<string>, maxNotices: number, closedSince?: string): LhListItem[] {
  const byRecent = (a: LhListItem, b: LhListItem) => (b.PAN_NT_ST_DT ?? '').localeCompare(a.PAN_NT_ST_DT ?? '');
  const missing = items.filter((i) => !detailed.has(i.PAN_ID)).sort(byRecent);
  const live = (i: LhListItem) => i.PAN_SS !== '접수마감' || (closedSince !== undefined && (i.CLSG_DT ?? '') >= closedSince);
  const open = items.filter((i) => detailed.has(i.PAN_ID) && live(i)).sort(byRecent);
  return [...missing, ...open].slice(0, Math.max(0, maxNotices));
}

/** 목록을 못 읽은 화면이 무엇이었는지(점검·차단·형식 변경) 가릴 단서: 크기와 제목만 */
export function pageHint(html: string): string {
  const title = /<title[^>]*>([^<]*)</i.exec(html)?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 40);
  // 짧은 화면은 점검·차단 안내라 글자까지 남긴다 (공고 내용이 아니다)
  const text = html.length < 2000 ? html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  return `${html.length}자, 제목 ${title || '없음'}${text && text !== title ? `, 글자 "${text}"` : ''}`;
}

export async function runIngest(
  client: ApiClient,
  store: IngestStore,
  log: Logger,
  opts: IngestOptions,
): Promise<{ status: RunStatus; stats: IngestStats }> {
  const pageSize = opts.pageSize ?? 100;
  const maxPages = opts.maxPages ?? 10;
  const stats: IngestStats = {
    api_calls: 0,
    myhome_items: 0,
    lh_items: 0,
    lh_detailed: 0,
    applyhome_items: 0,
    applyhome_sale_items: 0,
    soco_items: 0,
    elyes_items: 0,
    locorp_items: 0,
    locorp_detailed: 0,
    locorp_linked: 0,
    gh_items: 0,
    gh_detailed: 0,
    sh_items: 0,
    sh_detailed: 0,
    eligibility_set: 0,
    detail_deferred: 0,
    notices: 0,
    inserted: 0,
    updated: 0,
    unchanged: 0,
    skipped_less_complete: 0,
    failed: 0,
    errors: [],
  };
  let sourcesOk = 0;
  let sourcesTried = 0;
  const fail = (e: IngestError) => {
    if (stats.errors.length < MAX_ERRORS) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };

  // 1. 마이홈
  const myhomeNotices: NoticePayload[] = [];
  const window = myhomeWindow(opts.now, opts.myhomeMonthsBack ?? 1);
  for (const [endpoint, category] of [['myhome_rent', 'rent'], ['myhome_sale', 'sale']] as const) {
    sourcesTried += 1;
    const items: MyhomeItem[] = [];
    let failed = false;
    for (let page = 1; page <= maxPages; page += 1) {
      const res = await client.get(endpoint, { ...window, numOfRows: String(pageSize), pageNo: String(page) });
      const parsed = res.ok ? parseMyhomeResponse(res.value) : res;
      if (!parsed.ok) {
        fail(parsed.error);
        failed = true;
        break;
      }
      items.push(...parsed.value.items);
      if (parsed.value.items.length < pageSize || items.length >= parsed.value.totalCount) break;
    }
    if (!failed) sourcesOk += 1;
    stats.myhome_items += items.length;
    myhomeNotices.push(...normalizeMyhome(items, category as NoticeCategory));
  }

  // 2. LH 목록
  const lhItems = new Map<string, LhListItem>();
  // 게시한 지 90일이 넘어도 접수 중인 공고(선착순·상시)의 마감을 놓치지 않게 넉넉히 본다.
  // 2026-12-22 확인: LH API는 끝난 공고를 두 달쯤만 돌려줘 90일과 400일의 건수가 같다 (호출이 늘지 않는다)
  const lw = lhWindow(opts.now, opts.lhDaysBack ?? LH_DAYS_BACK);
  let lhListFailed = false;
  for (const type of opts.lhTypes ?? ['05', '06', '13', '39']) {
    sourcesTried += 1;
    let failed = false;
    let seen = 0;
    for (let page = 1; page <= maxPages; page += 1) {
      const res = await client.get('lh_list', { ...lw, UPP_AIS_TP_CD: type, PG_SZ: String(pageSize), PAGE: String(page) });
      const parsed = res.ok ? parseLhList(res.value) : res;
      if (!parsed.ok) {
        fail(parsed.error);
        failed = true;
        break;
      }
      for (const item of parsed.value.items) if (!lhItems.has(item.PAN_ID)) lhItems.set(item.PAN_ID, item);
      seen += parsed.value.items.length;
      if (parsed.value.items.length < pageSize || seen >= parsed.value.totalCount) break;
    }
    if (!failed) sourcesOk += 1;
    else lhListFailed = true;
  }
  stats.lh_items = lhItems.size;

  // 3. LH 상세·공급
  const detailedRes = await store.lhDetailedPanIds();
  if (!detailedRes.ok) fail(detailedRes.error);
  const detailed = detailedRes.ok ? detailedRes.value : new Set<string>();
  const candidates = pickForDetail([...lhItems.values()], detailed, Number.MAX_SAFE_INTEGER, lhWindow(opts.now, 3).PAN_NT_ST_DT);
  const picked = candidates.slice(0, Math.floor((opts.detailBudget ?? 120) / 2));
  stats.detail_deferred = candidates.length - picked.length;
  const clock = opts.clock ?? Date.now;
  const enriched = new Map<string, { detail: LhBlocks | null; supply: LhBlocks | null }>();
  await mapPool(picked, opts.detailConcurrency ?? 3, async (item) => {
    if (opts.detailDeadline !== undefined && clock() > opts.detailDeadline) {
      stats.detail_deferred += 1;
      return;
    }
    const params = lhDetailParams(item);
    const fetchBlocks = async (endpoint: 'lh_detail' | 'lh_supply'): Promise<LhBlocks | null> => {
      const res = await client.get(endpoint, params);
      const parsed = res.ok ? parseLhBlocks(res.value, endpoint) : res;
      if (!parsed.ok) {
        fail({ ...parsed.error, message: `${item.PAN_ID}: ${parsed.error.message}` });
        return null;
      }
      return parsed.value;
    };
    const detail = await fetchBlocks('lh_detail');
    const supply = detail ? await fetchBlocks('lh_supply') : null;
    if (detail) stats.lh_detailed += 1;
    enriched.set(item.PAN_ID, { detail, supply });
  });
  const corrections = lhCorrections([...lhItems.values()]);
  const lhNotices = [...lhItems.values()].map((item) => {
    const e = enriched.get(item.PAN_ID);
    const previous = corrections.get(item.PAN_ID);
    return { ...normalizeLh(item, e?.detail ?? null, e?.supply ?? null), previous_source_notice_id: previous ? `lh:${previous}` : null };
  });

  // 주택형(면적·세대수·금액): 우리가 쓰는 공고의 가장 작은 주택관리번호부터 한 번에 받는다
  const fetchModels = async (endpoint: `applyhome_${'public_support' | 'urbty' | 'apt' | 'remndr' | 'opt'}_mdl`, mine: readonly ApplyhomeItem[]): Promise<ApplyhomeModel[]> => {
    const models: ApplyhomeModel[] = [];
    if (!mine.length) return models;
    const from = String(Math.min(...mine.map((it) => Number(it.HOUSE_MANAGE_NO))));
    for (let page = 1; page <= 5; page += 1) {
      const res = await client.get(endpoint, { page: String(page), perPage: '1000', returnType: 'JSON', 'cond[HOUSE_MANAGE_NO::GTE]': from });
      const parsed = res.ok ? parseApplyhomeModels(res.value) : res;
      if (!parsed.ok) {
        fail(parsed.error);
        break;
      }
      models.push(...parsed.value.items);
      if (parsed.value.items.length === 0 || models.length >= parsed.value.totalCount) break;
    }
    return models;
  };

  // 4. 청약홈: 공공지원민간임대 + 도시형·오피스텔 중 민간임대
  const applyhomeNotices: NoticePayload[] = [];
  if (opts.applyhome !== false) {
    for (const op of ['applyhome_public_support', 'applyhome_urbty'] as const) {
      sourcesTried += 1;
      const items: ApplyhomeItem[] = [];
      let failed = false;
      for (let page = 1; page <= maxPages; page += 1) {
        const res = await client.get(op, { page: String(page), perPage: '500', returnType: 'JSON' });
        const parsed = res.ok ? parseApplyhomeResponse(res.value, op) : res;
        if (!parsed.ok) {
          fail(parsed.error);
          failed = true;
          break;
        }
        items.push(...parsed.value.items);
        if (parsed.value.items.length === 0 || items.length >= parsed.value.totalCount) break;
      }
      if (!failed) sourcesOk += 1;
      const rentals = items.filter((it) => isApplyhomeRental(it, op));
      const normalized = normalizeApplyhome(items, op, await fetchModels(`${op}_mdl`, rentals));
      stats.applyhome_items += normalized.length;
      applyhomeNotices.push(...normalized);
    }
  }

  // 4b. 청약홈 공공분양·공공 무순위·임의공급 (LH API와 같은 기간). LH 단독 사업은 LH 공고와 겹치면 뺀다
  if (opts.applyhome !== false && opts.applyhomeSale !== false) {
    const since = new Date(opts.now.getTime() - (opts.saleDaysBack ?? 90) * DAY + 9 * 3_600_000).toISOString().slice(0, 10);
    const sale: NoticePayload[] = [];
    for (const op of ['applyhome_apt', 'applyhome_remndr', 'applyhome_opt'] as const satisfies readonly ApplyhomeSaleOp[]) {
      sourcesTried += 1;
      // 임의공급 API만 날짜가 "20261111" 꼴이라 조건 값도 그 꼴로 준다
      const cond = op === 'applyhome_opt' ? since.replace(/-/g, '') : since;
      const items: ApplyhomeItem[] = [];
      let failed = false;
      for (let page = 1; page <= maxPages; page += 1) {
        const res = await client.get(op, { page: String(page), perPage: '500', returnType: 'JSON', 'cond[RCRIT_PBLANC_DE::GTE]': cond });
        const parsed = res.ok ? parseApplyhomeResponse(res.value, op) : res;
        if (!parsed.ok) {
          fail(parsed.error);
          failed = true;
          break;
        }
        items.push(...parsed.value.items);
        if (parsed.value.items.length === 0 || items.length >= parsed.value.totalCount) break;
      }
      const mine = items.filter((it) => isPublicSupply(it, op) && (parseDate(it.RCRIT_PBLANC_DE) ?? '') >= since);
      const models = await fetchModels(`${op}_mdl`, mine);
      if (!failed) sourcesOk += 1;
      sale.push(...normalizeApplyhomeSale(mine, op, models));
    }
    const kept = dropCoveredByLh(sale, lhListFailed ? null : [...lhItems.values()].map((i) => i.PAN_NM ?? ''));
    stats.applyhome_sale_items = kept.length;
    applyhomeNotices.push(...kept);
  }

  // 5. 서울 청년안심주택 게시판: 최근 몇 쪽만
  const socoItems: SocoItem[] = [];
  if (opts.boardClient) {
    sourcesTried += 1;
    let failed = false;
    let pages = Math.max(1, opts.socoPages ?? 2);
    for (let page = 1; page <= pages; page += 1) {
      const res = await opts.boardClient.post('soco_list', { bbsId: 'BMSR00015', pageIndex: String(page) });
      const parsed = res.ok ? parseSocoList(res.value) : res;
      if (!parsed.ok) {
        fail(parsed.error);
        failed = true;
        break;
      }
      socoItems.push(...parsed.value.items);
      pages = Math.min(pages, parsed.value.totalPages);
      if (parsed.value.items.length === 0) break;
    }
    if (!failed || socoItems.length > 0) sourcesOk += 1;
  }
  const socoNotices = normalizeSoco(socoItems);
  stats.soco_items = socoNotices.length;

  // 5b. 롯데 엘리스: 목록 제목만 (본문은 이미지). 같은 단지의 새 글로 이전 글 마감을 판단하므로 몇 쪽을 함께 읽는다
  const elyesItems: ElyesItem[] = [];
  if (opts.boardClient) {
    sourcesTried += 1;
    let failed = false;
    let pages = Math.max(1, opts.elyesPages ?? 3);
    for (let page = 1; page <= pages; page += 1) {
      const res = await opts.boardClient.post('elyes_list', { i_iNowPageNo: String(page) });
      const parsed = res.ok ? parseElyesList(res.value) : res;
      if (!parsed.ok) {
        fail(parsed.error);
        failed = true;
        break;
      }
      elyesItems.push(...parsed.value.items);
      pages = Math.min(pages, parsed.value.totalPages);
      if (parsed.value.items.length === 0) break;
    }
    if (!failed || elyesItems.length > 0) sourcesOk += 1;
  }
  const elyesNotices = normalizeElyes(elyesItems);
  stats.elyes_items = elyesNotices.length;

  // 5c. 광역 지방공사 임대 공고 게시판: 목록 제목·게시일·링크만. 기관 하나가 실패해도 나머지는 읽는다
  const locorpItems: LocorpItem[] = [];
  if (opts.boardClient) {
    const board = opts.boardClient;
    for (const id of LOCORP_IDS) {
      const cfg = LOCORP_BOARDS[id];
      sourcesTried += 1;
      let failed = false;
      const pages = Math.max(1, opts.locorpPages ?? cfg.pages);
      for (let page = 1; page <= pages; page += 1) {
        let rows: LocorpItem[];
        let last = false;
        if (cfg.format === 'json') {
          const res = await board.get(cfg.endpoint, cfg.params(page));
          const parsed = res.ok ? parseLocorpJson(res.value, id) : null;
          if (!res.ok || !parsed) {
            fail(res.ok ? { code: 'parse', source: cfg.endpoint, message: '응답 형식이 바뀌었다 (resultList 없음)' } : res.error);
            failed = true;
            break;
          }
          rows = parsed.items;
          last = page >= parsed.totalPages;
        } else {
          let res = await board.getText(cfg.endpoint, cfg.params(page));
          // 200인데 목록이 빈 화면이 가끔 온다 (인천, 운영 서버에서만) → 첫 쪽만 한 번 더 읽는다
          if (res.ok && page === 1 && parseLocorpHtml(res.value, id).length === 0) res = await board.getText(cfg.endpoint, cfg.params(page));
          if (!res.ok) {
            fail(res.error);
            failed = true;
            break;
          }
          rows = parseLocorpHtml(res.value, id);
          if (rows.length === 0 && page === 1) {
            fail({ code: 'parse', source: cfg.endpoint, message: `목록 표를 읽지 못했다 (${pageHint(res.value)})` });
            failed = true;
            break;
          }
        }
        locorpItems.push(...rows);
        if (rows.length === 0 || last) break;
      }
      if (!failed) sourcesOk += 1;
    }
  }
  // 본문에 접수 기간이 있는 게시판(대구·경북·경남)은 아직 안 읽은 모집 글의 상세를 회차당 상한까지 읽는다
  const locorpDetails = new Map<string, LocorpDetail>();
  if (opts.boardClient && locorpItems.length) {
    const detailedRes = store.locorpDetailedIds ? await store.locorpDetailedIds() : ok(new Set<string>());
    if (!detailedRes.ok) fail(detailedRes.error);
    const detailed = detailedRes.ok ? detailedRes.value : new Set<string>();
    for (const item of pickLocorpForDetail(locorpItems, detailed, opts.locorpDetailBudget ?? 6)) {
      if (opts.boardDeadline !== undefined && clock() > opts.boardDeadline) break;
      const detail = LOCORP_BOARDS[item.board].detail!;
      const res = await opts.boardClient.getText(detail.endpoint, detail.params(item.id));
      if (!res.ok) {
        fail({ ...res.error, message: `${locorpKey(item)}: ${res.error.message}` });
        continue;
      }
      locorpDetails.set(locorpKey(item), parseLocorpDetail(res.value, item.board, item.posted));
      stats.locorp_detailed += 1;
    }
  }
  const locorpNotices = normalizeLocorpAll(locorpItems, locorpDetails);
  stats.locorp_items = locorpNotices.length;

  // 6. GH 청약·임대센터: 게시판 둘의 최근 몇 쪽 + 상세(회차당 상한)
  const ghItems = new Map<string, GhListItem>();
  const ghDetails = new Map<string, GhDetail>();
  if (opts.boardClient) {
    const board = opts.boardClient;
    for (const b of Object.keys(GH_BOARDS) as GhBoard[]) {
      sourcesTried += 1;
      let failed = false;
      let prevFirst: string | null = null;
      for (let page = 1; page <= Math.max(1, opts.ghPages ?? 2); page += 1) {
        const res = await board.postText(`gh_${b}_list`, { pageIndex: String(page), currentPage: String(page), page: String(page) });
        if (!res.ok) {
          fail(res.error);
          failed = true;
          break;
        }
        const rows = parseGhList(res.value, b);
        if (rows.length === 0 && page === 1) {
          fail({ code: 'parse', source: `gh_${b}_list`, message: `목록 표를 읽지 못했다 (${pageHint(res.value)})` });
          failed = true;
          break;
        }
        // 끝 쪽을 넘으면 같은 쪽이 되풀이된다
        if (rows.length === 0 || rows[0]?.pbancNo === prevFirst) break;
        prevFirst = rows[0]?.pbancNo ?? null;
        for (const r of rows) if (!ghItems.has(`${r.board}-${r.pbancNo}`)) ghItems.set(`${r.board}-${r.pbancNo}`, r);
      }
      if (!failed) sourcesOk += 1;
    }
    const detailedRes = store.ghDetailedIds ? await store.ghDetailedIds() : ok(new Set<string>());
    if (!detailedRes.ok) fail(detailedRes.error);
    const ghDetailed = detailedRes.ok ? detailedRes.value : new Set<string>();
    for (const item of pickGhForDetail([...ghItems.values()], ghDetailed, opts.ghDetailBudget ?? 10)) {
      if (opts.boardDeadline !== undefined && clock() > opts.boardDeadline) break;
      const res = await board.getText(`gh_${item.board}_detail`, { pbancNo: item.pbancNo, ...(item.kndCd ? { pbancKndCd: item.kndCd } : {}) });
      if (!res.ok) {
        fail({ ...res.error, message: `${item.board}-${item.pbancNo}: ${res.error.message}` });
        continue;
      }
      ghDetails.set(`${item.board}-${item.pbancNo}`, parseGhDetail(res.value));
      stats.gh_detailed += 1;
    }
  }
  const ghNotices = [...ghItems.entries()].map(([key, item]) => normalizeGh(item, ghDetails.get(key) ?? null));
  stats.gh_items = ghNotices.length;

  // 7. SH 모집공고: 최근 몇 쪽에서 당첨자 발표 등을 걸러 내고 + 상세(회차당 상한)
  const shItems = new Map<string, ShListItem>();
  const shDetails = new Map<string, ShDetail>();
  if (opts.boardClient) {
    const board = opts.boardClient;
    sourcesTried += 1;
    let failed = false;
    let pages = Math.max(1, opts.shPages ?? 2);
    let prevFirst: string | null = null;
    for (let page = 1; page <= pages; page += 1) {
      const res = await board.postText('sh_list', { page: String(page), ...SH_LIST_FORM });
      if (!res.ok) {
        fail(res.error);
        failed = true;
        break;
      }
      const parsed = parseShList(res.value);
      if (parsed.items.length === 0 && page === 1) {
        fail({ code: 'parse', source: 'sh_list', message: `목록 표를 읽지 못했다 (${pageHint(res.value)})` });
        failed = true;
        break;
      }
      if (parsed.items.length === 0 || parsed.items[0]?.seq === prevFirst) break;
      prevFirst = parsed.items[0]?.seq ?? null;
      if (parsed.totalPages !== null) pages = Math.min(pages, parsed.totalPages);
      for (const r of parsed.items) if (isShRecruit(r.title) && !shItems.has(r.seq)) shItems.set(r.seq, r);
    }
    if (!failed || shItems.size > 0) sourcesOk += 1;
    const detailedRes = store.shDetailedIds ? await store.shDetailedIds() : ok(new Set<string>());
    if (!detailedRes.ok) fail(detailedRes.error);
    const shDetailed = detailedRes.ok ? detailedRes.value : new Set<string>();
    for (const item of pickShForDetail([...shItems.values()], shDetailed, opts.shDetailBudget ?? 8, opts.now)) {
      if (opts.boardDeadline !== undefined && clock() > opts.boardDeadline) break;
      const res = await board.getText('sh_detail', { seq: item.seq });
      if (!res.ok) {
        fail({ ...res.error, message: `sh-${item.seq}: ${res.error.message}` });
        continue;
      }
      shDetails.set(item.seq, parseShDetail(res.value));
      stats.sh_detailed += 1;
    }
  }
  const shNotices = [...shItems.values()].map((item) => normalizeSh(item, shDetails.get(item.seq) ?? null));
  stats.sh_items = shNotices.length;

  // 8. 합치고 저장
  const notices = [...mergeNotices(lhNotices, myhomeNotices), ...applyhomeNotices, ...socoNotices, ...elyesNotices, ...locorpNotices, ...ghNotices, ...shNotices];
  stats.notices = notices.length;
  const save = async (input: NoticePayload) => {
    // 자격 조건도 해시에 넣어 기준이 바뀌면 다시 저장한다. upsert RPC에는 보내지 않는다
    const eligibility =
      input.eligibility ??
      extractEligibility({
        title: input.title,
        houseType: input.house_type,
        supplyType: input.supply_type,
        announceDate: input.announce_date,
        areas: input.house_types.map((h) => h.exclusive_area),
        ...(input.source === 'lh' ? { ranks: lhRankText(input.raw), sourceRef: 'LH 공고 상세' } : {}),
      });
    const { eligibility: _drop, ...notice } = input;
    const res = await store.upsert({ ...notice, content_hash: await contentHash({ ...notice, eligibility }) });
    if (res.ok) {
      stats[res.value] += 1;
      // 바뀐 공고는 새로 쓰고, 상세가 더 자세해서 건너뛴 공고는 비어 있을 때만 채운다
      const write = res.value === 'inserted' || res.value === 'updated';
      if ((write || res.value === 'skipped_less_complete') && store.setEligibility) {
        const er = await store.setEligibility({
          source: notice.source,
          source_notice_id: notice.source_notice_id,
          rows: eligibility,
          ...(write ? {} : { onlyIfEmpty: true }),
        });
        if (!er.ok) fail({ ...er.error, message: `eligibility ${notice.source}:${notice.source_notice_id}: ${er.error.message}` });
        else if (er.value === 'set') stats.eligibility_set += 1;
      }
    } else {
      stats.failed += 1;
      fail({ ...res.error, message: `${notice.source}:${notice.source_notice_id}: ${res.error.message}` });
    }
  };
  // 정정공고가 원공고를 찾을 수 있게 원공고를 먼저 다 저장한다
  const limit = opts.upsertConcurrency ?? 4;
  await mapPool(notices.filter((n) => !n.is_correction), limit, save);
  await mapPool(notices.filter((n) => n.is_correction), limit, save);

  if (store.linkLocorp && locorpNotices.length) {
    const linked = await store.linkLocorp();
    if (linked.ok) stats.locorp_linked = linked.value;
    else fail(linked.error);
  }

  stats.api_calls = client.calls() + (opts.boardClient?.calls() ?? 0);
  const status: RunStatus = sourcesOk === 0 ? 'failed' : stats.errors.length > 0 || sourcesOk < sourcesTried ? 'partial' : 'ok';
  log({ level: status === 'ok' ? 'info' : 'warn', event: 'ingest_done', status, ...stats, errors: stats.errors.length });
  return { status, stats };
}

// ───────── GH 공고문 PDF → 자격 조건 ─────────
// 글자 추출은 CPU를 많이 써서 수집 함수(ingest)와 나눠 별도 Edge Function(ingest-pdf)에서 부른다.
// PDF 파일과 글자는 저장하지 않는다. 자격 조건 값만 남긴다.

/** 글자가 이보다 적으면 스캔본으로 보고 추출하지 않는다 */
const MIN_PDF_TEXT = 500;

export interface PdfOptions {
  /** PDF 바이트 → 글자 (Edge Function은 npm:unpdf, 앞쪽 몇 쪽만) */
  pdfText: (bytes: Uint8Array) => Promise<string>;
  /** 한 번에 몇 건 (기본 1) */
  limit?: number;
  /** 이 시각(epoch ms)이 지나면 남은 건 다음 호출로 미룬다 */
  deadline?: number;
  clock?: () => number;
}

export interface PdfStats {
  candidates: number;
  read: number;
  failed: number;
  /** 지방공사: 접수 기간을 찾은 수 */
  periods?: number;
  errors: IngestError[];
}

export async function runGhPdf(board: ApiClient, store: IngestStore, log: Logger, opts: PdfOptions): Promise<PdfStats> {
  const stats: PdfStats = { candidates: 0, read: 0, failed: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < MAX_ERRORS) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  if (!store.ghPdfCandidates || !store.setEligibility) return stats;
  const clock = opts.clock ?? Date.now;
  const cands = await store.ghPdfCandidates(opts.limit ?? 1);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  stats.candidates = cands.value.length;
  for (const c of cands.value) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    // 먼저 실패로 적어 둔다: 받기·읽기 도중 함수가 강제 종료돼도 같은 파일을 매번 다시 받지 않는다
    const mark = await store.setEligibility({ source: 'gh', source_notice_id: c.source_notice_id, rows: [], pdf: { url: c.file_url, ok: false } });
    if (!mark.ok) {
      fail({ ...mark.error, message: `gh-pdf ${c.source_notice_id}: ${mark.error.message}` });
      continue;
    }
    const bytes = await board.getBytes(c.file_url);
    if (!bytes.ok) {
      stats.failed += 1;
      fail({ ...bytes.error, message: `gh-pdf ${c.source_notice_id}: ${bytes.error.message}` });
      continue;
    }
    let text = '';
    try {
      text = await opts.pdfText(bytes.value);
    } catch (e) {
      log({ level: 'warn', event: 'pdf_parse_failed', notice: c.source_notice_id, message: e instanceof Error ? e.message : String(e) });
    }
    if (text.replace(/\s/g, '').length < MIN_PDF_TEXT) {
      stats.failed += 1;
      continue;
    }
    const rows = extractEligibility({ title: c.title, houseType: c.house_type, text, source: 'pdf', sourceRef: c.file_name, announceDate: kstToday(clock()) });
    const r = await store.setEligibility({ source: 'gh', source_notice_id: c.source_notice_id, rows, pdf: { url: c.file_url, ok: true } });
    if (r.ok) stats.read += 1;
    else {
      stats.failed += 1;
      fail({ ...r.error, message: `gh-pdf ${c.source_notice_id}: ${r.error.message}` });
    }
  }
  return stats;
}

/**
 * 지방공사(울산·대전) 공고문 PDF → 접수 기간 (+ 자격 조건). ingest-pdf가 GH 다음에 부른다.
 * GH와 같이 받기 전에 실패로 먼저 적어 두고(7일 동안 다시 받지 않음), PDF와 글자는 저장하지 않는다.
 */
export async function runLocorpPdf(board: ApiClient, store: IngestStore, log: Logger, opts: PdfOptions): Promise<PdfStats> {
  const stats: PdfStats = { candidates: 0, read: 0, failed: 0, periods: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < MAX_ERRORS) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  if (!store.locorpPdfCandidates || !store.setEligibility || !store.setLocorpPeriod) return stats;
  const clock = opts.clock ?? Date.now;
  const cands = await store.locorpPdfCandidates(opts.limit ?? 1);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  stats.candidates = cands.value.length;
  for (const c of cands.value) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    const id = c.source_notice_id;
    const mark = await store.setEligibility({ source: 'locorp', source_notice_id: id, rows: [], pdf: { url: c.file_url, ok: false } });
    if (!mark.ok) {
      fail({ ...mark.error, message: `locorp-pdf ${id}: ${mark.error.message}` });
      continue;
    }
    const bytes = await board.getBytes(c.file_url);
    if (!bytes.ok) {
      stats.failed += 1;
      fail({ ...bytes.error, message: `locorp-pdf ${id}: ${bytes.error.message}` });
      continue;
    }
    let text = '';
    try {
      text = await opts.pdfText(bytes.value);
    } catch (e) {
      log({ level: 'warn', event: 'pdf_parse_failed', notice: id, message: e instanceof Error ? e.message : String(e) });
    }
    if (text.replace(/\s/g, '').length < MIN_PDF_TEXT) {
      stats.failed += 1;
      continue;
    }
    // 후보는 최근 60일 공고라서 오늘 근처 날짜만 접수 기간으로 본다
    const range = parseLocorpPeriod(text, kstToday(clock()));
    if (range?.start) {
      const r = await store.setLocorpPeriod({
        source_notice_id: id,
        starts_at: kstStart(range.start.date, range.start.time)!,
        ends_at: range.end ? kstEnd(range.end.date, range.end.time) : null,
      });
      if (r.ok) stats.periods! += 1;
      else fail({ ...r.error, message: `locorp-pdf ${id}: ${r.error.message}` });
    }
    const rows = extractEligibility({ title: c.title, houseType: c.house_type, text, source: 'pdf', sourceRef: c.file_name, announceDate: kstToday(clock()) });
    const r = await store.setEligibility({ source: 'locorp', source_notice_id: id, rows, pdf: { url: c.file_url, ok: true } });
    if (r.ok) stats.read += 1;
    else {
      stats.failed += 1;
      fail({ ...r.error, message: `locorp-pdf ${id}: ${r.error.message}` });
    }
  }
  return stats;
}

/**
 * 금액이 없는 청년안심주택·GH·지방공사 공고의 공고문 PDF → 공급 금액표 (pdf-amounts.ts). ingest-pdf가 지방공사 다음에 부른다.
 * 받기 전에 실패로 먼저 적어 두고(7일 동안 다시 받지 않음), PDF와 글자는 저장하지 않는다(보증금·월세 숫자만).
 * 같은 글자에서 모집 세대수도 읽는다 (pdf-supply.ts). stats.read: 금액을 찾은 공고 수
 */
export async function runAmountPdf(
  board: ApiClient,
  store: IngestStore,
  log: Logger,
  opts: PdfOptions & { xlsxRows?: (bytes: Uint8Array) => Promise<string[][]> },
): Promise<PdfStats> {
  const stats: PdfStats = { candidates: 0, read: 0, failed: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < MAX_ERRORS) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  if (!store.amountPdfCandidates || !store.setPdfAmounts) return stats;
  const clock = opts.clock ?? Date.now;
  const cands = await store.amountPdfCandidates(opts.limit ?? 1);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  stats.candidates = cands.value.length;
  for (const c of cands.value) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    const key = { source: c.source, source_notice_id: c.source_notice_id, file_url: c.file_url };
    const mark = await store.setPdfAmounts({ ...key, ok: false });
    if (!mark.ok) {
      fail({ ...mark.error, message: `amount-pdf ${c.source_notice_id}: ${mark.error.message}` });
      continue;
    }
    const bytes = await board.getBytes(c.file_url);
    if (!bytes.ok) {
      stats.failed += 1;
      fail({ ...bytes.error, message: `amount-pdf ${c.source_notice_id}: ${bytes.error.message}` });
      continue;
    }
    let text = '';
    try {
      text = await opts.pdfText(bytes.value);
    } catch (e) {
      log({ level: 'warn', event: 'pdf_parse_failed', notice: c.source_notice_id, message: e instanceof Error ? e.message : String(e) });
    }
    if (text.replace(/\s/g, '').length < MIN_PDF_TEXT) {
      stats.failed += 1;
      continue;
    }
    let rows = parsePdfAmounts(text);
    if (rows.length === 0 && c.list_url && opts.xlsxRows) {
      const list = await board.getBytes(c.list_url);
      if (!list.ok) fail({ ...list.error, message: `amount-list ${c.source_notice_id}: ${list.error.message}` });
      else {
        try {
          rows = parseListAmounts(await opts.xlsxRows(list.value));
        } catch (e) {
          log({ level: 'warn', event: 'amount_list_parse_failed', notice: c.source_notice_id, message: e instanceof Error ? e.message : String(e) });
        }
      }
    }
    const supply = supplyFromNoticeText(text);
    // 읽기는 끝났다(ok). 금액표가 이미지라 못 찾았어도 같은 파일을 다시 받지 않는다 (정정 공고는 새 공고로 들어온다)
    const r = await store.setPdfAmounts({ ...key, ok: true, rows, supply_count: supply });
    if (!r.ok) {
      stats.failed += 1;
      fail({ ...r.error, message: `amount-pdf ${c.source_notice_id}: ${r.error.message}` });
    } else if (rows.length > 0) stats.read += 1;
  }
  return stats;
}

/**
 * 위치가 없는 공고(지방공사·GH 등)의 주택목록 엑셀·공고문 PDF → 단지 시군구 (pdf-areas.ts). ingest-pdf가 금액 다음에 부른다.
 * 엑셀(가볍다)을 먼저 보고 못 찾으면 PDF. 받기 전에 시도로 먼저 적어 두고(7일 동안 다시 받지 않음), 파일과 글자는 저장하지 않는다.
 * stats.read: 시군구를 찾은 공고 수
 */
export async function runAreaFile(
  board: ApiClient,
  store: IngestStore,
  log: Logger,
  opts: PdfOptions & { xlsxCells: (bytes: Uint8Array) => Promise<string[]> },
): Promise<PdfStats> {
  const stats: PdfStats = { candidates: 0, read: 0, failed: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < MAX_ERRORS) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  if (!store.areaFileCandidates || !store.setFileAreas) return stats;
  const clock = opts.clock ?? Date.now;
  const cands = await store.areaFileCandidates(opts.limit ?? 1);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  const byNotice = new Map<string, AreaFileCandidate[]>();
  for (const c of cands.value) {
    const k = `${c.source}:${c.source_notice_id}`;
    byNotice.set(k, [...(byNotice.get(k) ?? []), c]);
  }
  stats.candidates = byNotice.size;
  for (const files of byNotice.values()) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    files.sort((a, b) => (a.file_kind === 'xlsx' ? 0 : 1) - (b.file_kind === 'xlsx' ? 0 : 1));
    const first = files[0]!;
    const key = { source: first.source, source_notice_id: first.source_notice_id };
    const mark = await store.setFileAreas({ ...key, file_url: first.file_url, ok: false });
    if (!mark.ok) {
      fail({ ...mark.error, message: `area-file ${key.source_notice_id}: ${mark.error.message}` });
      continue;
    }
    let areas: string[] = [];
    let used = first.file_url;
    let readAny = false;
    for (const f of files) {
      const bytes = await board.getBytes(f.file_url);
      if (!bytes.ok) {
        fail({ ...bytes.error, message: `area-file ${key.source_notice_id}: ${bytes.error.message}` });
        continue;
      }
      try {
        areas =
          f.file_kind === 'xlsx'
            ? areasFromListCells(await opts.xlsxCells(bytes.value), f.region_sido)
            : areasFromNoticeText(await opts.pdfText(bytes.value), f.region_sido);
        readAny = true;
      } catch (e) {
        log({ level: 'warn', event: 'area_file_parse_failed', notice: key.source_notice_id, message: e instanceof Error ? e.message : String(e) });
      }
      used = f.file_url;
      if (areas.length > 0) break;
    }
    if (!readAny) {
      stats.failed += 1;
      continue;
    }
    // 읽기는 끝났다(ok). 위치를 못 찾았어도 같은 파일을 다시 받지 않는다
    const r = await store.setFileAreas({ ...key, file_url: used, ok: true, areas });
    if (!r.ok) {
      stats.failed += 1;
      fail({ ...r.error, message: `area-file ${key.source_notice_id}: ${r.error.message}` });
    } else if (areas.length > 0) stats.read += 1;
  }
  return stats;
}

/**
 * 당첨자 발표일이 빈 공고의 공고문 PDF → 당첨자 발표 일시 (pdf-schedule.ts). ingest-pdf가 위치 다음에 부른다.
 * 받기 전에 시도로 먼저 적어 두고(7일 동안 다시 받지 않음), 파일과 글자는 저장하지 않는다. 해는 지금 기준 -1~+2년만.
 * stats.read: 발표일을 찾은 공고 수
 */
export async function runWinnerPdf(board: ApiClient, store: IngestStore, log: Logger, opts: PdfOptions): Promise<PdfStats> {
  const stats: PdfStats = { candidates: 0, read: 0, failed: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < MAX_ERRORS) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  if (!store.winnerPdfCandidates || !store.setPdfWinner) return stats;
  const clock = opts.clock ?? Date.now;
  const cands = await store.winnerPdfCandidates(opts.limit ?? 1);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  stats.candidates = cands.value.length;
  const year = new Date(clock()).getUTCFullYear();
  for (const c of cands.value) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    const key = { source: c.source, source_notice_id: c.source_notice_id, file_url: c.file_url };
    const mark = await store.setPdfWinner({ ...key, ok: false });
    if (!mark.ok) {
      fail({ ...mark.error, message: `winner-pdf ${c.source_notice_id}: ${mark.error.message}` });
      continue;
    }
    const bytes = await board.getBytes(c.file_url);
    if (!bytes.ok) {
      stats.failed += 1;
      fail({ ...bytes.error, message: `winner-pdf ${c.source_notice_id}: ${bytes.error.message}` });
      continue;
    }
    let text = '';
    try {
      text = await opts.pdfText(bytes.value);
    } catch (e) {
      log({ level: 'warn', event: 'pdf_parse_failed', notice: c.source_notice_id, message: e instanceof Error ? e.message : String(e) });
    }
    if (text.replace(/\s/g, '').length < MIN_PDF_TEXT) {
      stats.failed += 1;
      continue;
    }
    const winner_at = winnerFromNoticeText(text, { minYear: year - 1, maxYear: year + 2 });
    // 읽기는 끝났다(ok). 날짜가 "3월 중"처럼 없어도 같은 파일을 다시 받지 않는다
    const r = await store.setPdfWinner({ ...key, ok: true, winner_at });
    if (!r.ok) {
      stats.failed += 1;
      fail({ ...r.error, message: `winner-pdf ${c.source_notice_id}: ${r.error.message}` });
    } else if (winner_at) stats.read += 1;
  }
  return stats;
}

export interface MyhomeAmountCandidate {
  source: NoticePayload['source'];
  source_notice_id: string;
  pblanc_id: string;
  house_sn: string;
  kind: 'rent' | 'sale';
}

export interface MyhomeAmountsWrite {
  source: NoticePayload['source'];
  source_notice_id: string;
  ok: boolean;
  rows?: WebAmountRow[];
}

export interface MyhomeAmountStore {
  /** 접수 전·접수 중인데 주택형 금액이 빈 공고 (ingest_myhome_amount_candidates) */
  myhomeAmountCandidates(limit: number): Promise<Result<MyhomeAmountCandidate[]>>;
  /** 읽은 금액 저장 (ingest_set_myhome_amounts). ok=false면 시도만 기록 */
  setMyhomeAmounts(input: MyhomeAmountsWrite): Promise<Result<string>>;
}

/**
 * 마이홈포털 상세 화면 → 주택형별 금액 (myhome-web.ts). 공고마다 화면 한 번(모든 단지가 들어 있다).
 * 받기 전에 시도를 적어 두고, 한 번이라도 막히거나 화면 모양이 바뀌면 그 회차는 멈춘다. 화면은 저장하지 않는다.
 * stats.read: 금액을 찾은 공고 수
 */
export async function runMyhomeAmounts(
  web: Pick<ApiClient, 'getText'>,
  store: MyhomeAmountStore,
  log: Logger,
  opts: Pick<PdfOptions, 'limit' | 'deadline' | 'clock'>,
): Promise<PdfStats> {
  const stats: PdfStats = { candidates: 0, read: 0, failed: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < MAX_ERRORS) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  const clock = opts.clock ?? Date.now;
  const cands = await store.myhomeAmountCandidates(opts.limit ?? 3);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  stats.candidates = cands.value.length;
  for (const c of cands.value) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    const key = { source: c.source, source_notice_id: c.source_notice_id };
    const mark = await store.setMyhomeAmounts({ ...key, ok: false });
    if (!mark.ok) {
      fail({ ...mark.error, message: `myhome-web ${c.source_notice_id}: ${mark.error.message}` });
      continue;
    }
    const page = await web.getText(c.kind === 'sale' ? 'myhome_sale_page' : 'myhome_rent_page', { pblancId: c.pblanc_id, houseSn: c.house_sn });
    if (!page.ok) {
      stats.failed += 1;
      fail({ ...page.error, message: `myhome-web ${c.source_notice_id}: ${page.error.message}` });
      break;
    }
    if (!page.value.includes('suplyList')) {
      stats.failed += 1;
      fail({ code: 'api', source: 'myhome_web', message: `myhome-web ${c.source_notice_id}: 금액 자료가 없는 화면` });
      break;
    }
    const rows = parseMyhomeAmounts(page.value, c.pblanc_id);
    const r = await store.setMyhomeAmounts({ ...key, ok: true, rows });
    if (!r.ok) {
      stats.failed += 1;
      fail({ ...r.error, message: `myhome-web ${c.source_notice_id}: ${r.error.message}` });
    } else if (rows.length > 0) stats.read += 1;
  }
  return stats;
}
