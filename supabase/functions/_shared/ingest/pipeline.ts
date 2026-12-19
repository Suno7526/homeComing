// 수집 한 회차: 마이홈(임대·분양) + LH 목록 → LH 상세·공급(호출 예산 안에서) → 합치기
//   + 청약홈(공공지원민간임대·민간임대) + 서울 청년안심주택·GH·SH 게시판(boardClient가 있을 때) → 저장.
// 소스 하나가 실패해도 나머지는 저장하고 partial로 끝낸다.
import { normalizeApplyhome, parseApplyhomeResponse, type ApplyhomeItem } from './applyhome.ts';
import type { ApiClient } from './client.ts';
import { contentHash } from './hash.ts';
import { lhDetailParams, normalizeLh, parseLhBlocks, parseLhList, type LhBlocks, type LhListItem } from './lh.ts';
import { mergeNotices } from './merge.ts';
import { GH_BOARDS, normalizeGh, parseGhDetail, parseGhList, pickGhForDetail, type GhBoard, type GhDetail, type GhListItem } from './gh.ts';
import { normalizeMyhome, parseMyhomeResponse, type MyhomeItem } from './myhome.ts';
import { isShRecruit, normalizeSh, parseShDetail, parseShList, pickShForDetail, SH_LIST_FORM, type ShDetail, type ShListItem } from './sh.ts';
import { normalizeSoco, parseSocoList, type SocoItem } from './soco.ts';
import { ok, type IngestError, type Logger, type NoticeCategory, type NoticePayload, type Result, type UpsertStatus } from './types.ts';

export interface IngestStore {
  /** 이미 LH 상세까지 저장된 공고의 PAN_ID */
  lhDetailedPanIds(): Promise<Result<Set<string>>>;
  upsert(notice: NoticePayload & { content_hash: string }): Promise<Result<UpsertStatus>>;
  /** 이미 GH 상세까지 저장된 공고 키(sr7150-931 꼴). 없으면 모두 미상세로 본다 */
  ghDetailedIds?(): Promise<Result<Set<string>>>;
  /** 이미 SH 상세까지 저장된 공고 seq */
  shDetailedIds?(): Promise<Result<Set<string>>>;
}

export interface IngestOptions {
  now: Date;
  /** LH 공고유형: 05 분양, 06 임대, 13 주거복지, 39 신혼희망타운 */
  lhTypes?: string[];
  /** 상세+공급 호출 수 상한 (공고 하나에 2회) */
  detailBudget?: number;
  myhomeMonthsBack?: number;
  lhDaysBack?: number;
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
  /** 공개 게시판용 호출기 (요청 간격을 넉넉히 둔 별도 인스턴스). 없으면 게시판 수집을 건너뛴다 */
  boardClient?: ApiClient;
  /** 청년안심주택 목록을 몇 쪽까지 읽을지 (1쪽 10건, 기본 2) */
  socoPages?: number;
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
  soco_items: number;
  gh_items: number;
  gh_detailed: number;
  sh_items: number;
  sh_detailed: number;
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

export function lhWindow(now: Date, daysBack: number): { PAN_NT_ST_DT: string; CLSG_DT: string } {
  const fmt = (t: number) => {
    const { y, m, d } = kst(new Date(t));
    return `${y}.${pad(m)}.${pad(d)}`;
  };
  // CLSG_DT는 마감일 상한이다. 상시 모집은 마감이 1년 뒤일 수 있어 넉넉히 잡는다
  return { PAN_NT_ST_DT: fmt(now.getTime() - daysBack * DAY), CLSG_DT: fmt(now.getTime() + 400 * DAY) };
}

/** 상세를 받을 공고 고르기: 아직 상세가 없는 공고 → 접수 마감 전 공고, 각각 최근 게시 순 */
export function pickForDetail(items: LhListItem[], detailed: Set<string>, maxNotices: number): LhListItem[] {
  const byRecent = (a: LhListItem, b: LhListItem) => (b.PAN_NT_ST_DT ?? '').localeCompare(a.PAN_NT_ST_DT ?? '');
  const missing = items.filter((i) => !detailed.has(i.PAN_ID)).sort(byRecent);
  const open = items.filter((i) => detailed.has(i.PAN_ID) && i.PAN_SS !== '접수마감').sort(byRecent);
  return [...missing, ...open].slice(0, Math.max(0, maxNotices));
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
    soco_items: 0,
    gh_items: 0,
    gh_detailed: 0,
    sh_items: 0,
    sh_detailed: 0,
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
  const lw = lhWindow(opts.now, opts.lhDaysBack ?? 90);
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
  }
  stats.lh_items = lhItems.size;

  // 3. LH 상세·공급
  const detailedRes = await store.lhDetailedPanIds();
  if (!detailedRes.ok) fail(detailedRes.error);
  const detailed = detailedRes.ok ? detailedRes.value : new Set<string>();
  const candidates = pickForDetail([...lhItems.values()], detailed, Number.MAX_SAFE_INTEGER);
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
  const lhNotices = [...lhItems.values()].map((item) => {
    const e = enriched.get(item.PAN_ID);
    return normalizeLh(item, e?.detail ?? null, e?.supply ?? null);
  });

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
      const normalized = normalizeApplyhome(items, op);
      stats.applyhome_items += normalized.length;
      applyhomeNotices.push(...normalized);
    }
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
          fail({ code: 'parse', source: `gh_${b}_list`, message: '목록 표를 읽지 못했다 (형식 변경?)' });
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
        fail({ code: 'parse', source: 'sh_list', message: '목록 표를 읽지 못했다 (형식 변경?)' });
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
  const notices = [...mergeNotices(lhNotices, myhomeNotices), ...applyhomeNotices, ...socoNotices, ...ghNotices, ...shNotices];
  stats.notices = notices.length;
  const save = async (notice: NoticePayload) => {
    const res = await store.upsert({ ...notice, content_hash: await contentHash(notice) });
    if (res.ok) stats[res.value] += 1;
    else {
      stats.failed += 1;
      fail({ ...res.error, message: `${notice.source}:${notice.source_notice_id}: ${res.error.message}` });
    }
  };
  // 정정공고가 원공고를 찾을 수 있게 원공고를 먼저 다 저장한다
  const limit = opts.upsertConcurrency ?? 4;
  await mapPool(notices.filter((n) => !n.is_correction), limit, save);
  await mapPool(notices.filter((n) => n.is_correction), limit, save);

  stats.api_calls = client.calls() + (opts.boardClient?.calls() ?? 0);
  const status: RunStatus = sourcesOk === 0 ? 'failed' : stats.errors.length > 0 || sourcesOk < sourcesTried ? 'partial' : 'ok';
  log({ level: status === 'ok' ? 'info' : 'warn', event: 'ingest_done', status, ...stats, errors: stats.errors.length });
  return { status, stats };
}
