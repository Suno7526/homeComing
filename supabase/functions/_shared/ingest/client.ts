// data.go.kr 호출기. 재시도·타임아웃·호출 간격을 지키고, 인증키와 쿼리스트링은 로그에 남기지 않는다.
import { err, ok, type Logger, type Result } from './types.ts';

export const ENDPOINTS = {
  myhome_rent: 'https://apis.data.go.kr/1613000/HWSPR02/rsdtRcritNtcList',
  myhome_sale: 'https://apis.data.go.kr/1613000/HWSPR02/ltRsdtRcritNtcList',
  /** 마이홈포털 공고 상세 화면 (인증키 없음, robots.txt 허용). 주택형별 금액만 읽는다 (myhome-web.ts) */
  myhome_rent_page: 'https://www.myhome.go.kr/hws/portal/sch/selectRsdtRcritNtcDetailView.do',
  myhome_sale_page: 'https://www.myhome.go.kr/hws/portal/sch/selectLttotHouseDetailView.do',
  /** LH 청약플러스 공고 상세 화면 (인증키 없음, robots.txt 허용). 매입임대 신청 현황 표만 읽는다 (lh-demand.ts) */
  lh_notice_page: 'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do',
  lh_list: 'https://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1',
  lh_detail: 'https://apis.data.go.kr/B552555/lhLeaseNoticeDtlInfo1/getLeaseNoticeDtlInfo1',
  lh_supply: 'https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1',
  /** LH 건설임대 당첨 합격점수 (15160376). 시도 하나, 최대 1년 */
  lh_scores: 'https://apis.data.go.kr/B552555/lhCsrLsPwiPneScrInfo/getCsrLsPwiPneScrInfo',
  applyhome_public_support: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getPblPvtRentLttotPblancDetail',
  applyhome_urbty: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getUrbtyOfctlLttotPblancDetail',
  /** APT 분양 (공공분양만 골라 쓴다) */
  applyhome_apt: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail',
  applyhome_apt_mdl: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancMdl',
  /** 주택형별 면적·세대수·금액 (같은 API의 주택형 조회) */
  applyhome_public_support_mdl: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getPblPvtRentLttotPblancMdl',
  applyhome_urbty_mdl: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getUrbtyOfctlLttotPblancMdl',
  applyhome_remndr_mdl: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getRemndrLttotPblancMdl',
  applyhome_opt_mdl: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getOPTLttotPblancMdl',
  /** 무순위·재공급 / 임의공급 (공공 사업주체만 쓴다) */
  applyhome_remndr: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getRemndrLttotPblancDetail',
  applyhome_opt: 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getOPTLttotPblancDetail',
  /** 청약홈 청약접수 경쟁률 (data.go.kr 15098905, 이용허락범위 제한 없음). 접수가 끝난 공고만 값이 있다 */
  cmpet_apt: 'https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getAPTLttotPblancCmpet',
  cmpet_urbty: 'https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getUrbtyOfctlLttotPblancCmpet',
  cmpet_pvt_rent: 'https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getPblPvtRentLttotPblancCmpet',
  cmpet_canc: 'https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getCancResplLttotPblancCmpet',
  cmpet_remndr: 'https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getRemndrLttotPblancCmpet',
  cmpet_opt: 'https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getOPTLttotPblancCmpet',
  /** 서울 청년안심주택 모집공고 목록 (POST 폼, 인증키 없음) */
  soco_list: 'https://soco.seoul.go.kr/youth/pgm/home/yohome/bbsListJson.json',
  /** 롯데 엘리스 모집공고 목록 (POST 폼 i_iNowPageNo, 인증키 없음) */
  elyes_list: 'https://www.elyes.co.kr/post/data/recruit/list',
  /** GH 청약·임대센터 (서버 렌더링 HTML, 인증키 없음) */
  gh_sr7150_list: 'https://apply.gh.or.kr/sb/sr/sr7150/selectPbancRentHouseList.do',
  gh_sr7155_list: 'https://apply.gh.or.kr/sb/sr/sr7155/selectPbancRentHouseList.do',
  gh_sr7150_detail: 'https://apply.gh.or.kr/sb/sr/sr7150/selectPbancDetailView.do',
  gh_sr7155_detail: 'https://apply.gh.or.kr/sb/sr/sr7155/selectPbancDetailView.do',
  /** SH 공고 및 공지 > 모집공고 (서버 렌더링 HTML, 인증키 없음) */
  sh_list: 'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/list.do',
  sh_detail: 'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/view.do',
  /** 광역 지방공사 임대 공고 목록 (인증키 없음, locorp.ts). 경북·경남은 JSON, 나머지는 서버 렌더링 HTML */
  locorp_daegu_list: 'https://www.dudc.or.kr/ko/page.do',
  locorp_ulsan_list: 'https://www.umca.co.kr/umca/bbs/list.do',
  locorp_daejeon_list: 'https://www.dcco.kr/web/board/list.do',
  locorp_gyeongbuk_list: 'https://www.gbdc.co.kr/getBbsArticleList.do',
  locorp_gyeongnam_list: 'https://www.gndc.co.kr/getBbsArticleList.do',
  locorp_chungnam_list: 'https://www.cndc.kr/bbs/list.do',
  /** 본문에 접수 기간을 적는 곳만 상세를 읽는다 */
  locorp_daegu_detail: 'https://www.dudc.or.kr/ko/page.do',
  locorp_ulsan_detail: 'https://www.umca.co.kr/umca/bbs/view.do',
  locorp_daejeon_detail: 'https://www.dcco.kr/web/board/view.do',
  locorp_incheon_list: 'https://www.ih.co.kr/main/bbs/bbsMsgList.do',
  locorp_incheon_detail: 'https://www.ih.co.kr/main/bbs/bbsMsgDetail.do',
  /** 안양도시공사 청약센터·전북개발공사 분양임대소식·강원개발공사 공지사항 (2026-12-24 추가) */
  locorp_anyang_list: 'https://auchome.auc.or.kr/jsp/guser/notice_list.jsp',
  locorp_anyang_detail: 'https://auchome.auc.or.kr/jsp/guser/notice_view.jsp',
  locorp_jeonbuk_list: 'https://www.jbdc.co.kr/sale_lease/sale_lease.do',
  locorp_jeonbuk_detail: 'https://www.jbdc.co.kr/sale_lease/sale_lease.do',
  locorp_gangwon_list: 'https://www.gdco.co.kr/customer/notice_list.php',
  locorp_gangwon_detail: 'https://www.gdco.co.kr/customer/notice_view.php',
  locorp_gyeongbuk_detail: 'https://www.gbdc.co.kr/boardview/boardview.do',
  locorp_gyeongnam_detail: 'https://www.gndc.co.kr/boardview/boardview.do',
} as const;
export type EndpointName = keyof typeof ENDPOINTS;

/** LH 목록 API만 파라미터 이름이 ServiceKey(대문자)다. null은 인증키를 붙이지 않는 공개 게시판 */
const KEY_PARAM: Record<EndpointName, string | null> = {
  myhome_rent: 'serviceKey',
  myhome_sale: 'serviceKey',
  myhome_rent_page: null,
  myhome_sale_page: null,
  lh_notice_page: null,
  lh_list: 'ServiceKey',
  lh_detail: 'serviceKey',
  lh_supply: 'serviceKey',
  lh_scores: 'serviceKey',
  applyhome_public_support: 'serviceKey',
  applyhome_urbty: 'serviceKey',
  applyhome_apt: 'serviceKey',
  applyhome_apt_mdl: 'serviceKey',
  applyhome_public_support_mdl: 'serviceKey',
  applyhome_urbty_mdl: 'serviceKey',
  applyhome_remndr_mdl: 'serviceKey',
  applyhome_opt_mdl: 'serviceKey',
  applyhome_remndr: 'serviceKey',
  applyhome_opt: 'serviceKey',
  cmpet_apt: 'serviceKey',
  cmpet_urbty: 'serviceKey',
  cmpet_pvt_rent: 'serviceKey',
  cmpet_canc: 'serviceKey',
  cmpet_remndr: 'serviceKey',
  cmpet_opt: 'serviceKey',
  soco_list: null,
  elyes_list: null,
  gh_sr7150_list: null,
  gh_sr7155_list: null,
  gh_sr7150_detail: null,
  gh_sr7155_detail: null,
  sh_list: null,
  sh_detail: null,
  locorp_daegu_list: null,
  locorp_ulsan_list: null,
  locorp_daejeon_list: null,
  locorp_gyeongbuk_list: null,
  locorp_gyeongnam_list: null,
  locorp_chungnam_list: null,
  locorp_daegu_detail: null,
  locorp_ulsan_detail: null,
  locorp_daejeon_detail: null,
  locorp_incheon_list: null,
  locorp_incheon_detail: null,
  locorp_anyang_list: null,
  locorp_anyang_detail: null,
  locorp_jeonbuk_list: null,
  locorp_jeonbuk_detail: null,
  locorp_gangwon_list: null,
  locorp_gangwon_detail: null,
  locorp_gyeongbuk_detail: null,
  locorp_gyeongnam_detail: null,
};

/** 포털의 Encoding 키(%2B 등)를 받으면 한 번 디코드한다. URLSearchParams가 다시 인코딩한다 */
export function normalizeServiceKey(raw: string): string {
  const key = raw.trim();
  return key.includes('%') ? decodeURIComponent(key) : key;
}

export interface ApiClientOptions {
  serviceKey: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  timeoutMs?: number;
  retries?: number;
  /** 같은 사이트(호스트)에 보내는 요청 사이의 최소 간격 */
  minIntervalMs?: number;
  /** 게시판 운영자가 누구의 요청인지 알 수 있게 붙이는 식별 문자열 */
  userAgent?: string;
  log?: Logger;
}

export interface ApiClient {
  get(endpoint: EndpointName, params: Record<string, string>): Promise<Result<unknown>>;
  /** application/x-www-form-urlencoded POST */
  post(endpoint: EndpointName, form: Record<string, string>): Promise<Result<unknown>>;
  /** HTML 게시판용: 본문을 문자열 그대로 */
  getText(endpoint: EndpointName, params: Record<string, string>): Promise<Result<string>>;
  postText(endpoint: EndpointName, form: Record<string, string>): Promise<Result<string>>;
  /** 첨부 파일 본문. BYTE_HOSTS의 https 주소만, maxBytes까지 받는다 */
  getBytes(url: string, maxBytes?: number): Promise<Result<Uint8Array>>;
  calls(): number;
}

/**
 * 첨부를 받아도 되는 호스트. 저장된 주소를 그대로 따라가지 않도록 목록으로 막는다.
 * robots.txt 확인(2026-12-20): GH 첨부 CDN Allow: /*, 울산도시공사 Allow: /, 대전도시공사 robots.txt 없음, 인천도시공사 `*` Allow: / (2026-12-21)
 * 대구도시개발공사 www.dudc.or.kr `*` Allow: / (Disallow /upload 등, 첨부는 /dudc/boardDownload) (2026-12-21)
 * 안양도시공사 청약센터 auchome.auc.or.kr robots.txt 없음(본사 `*` Allow: /) (2026-12-24)
 * 서울 청년안심주택 soco.seoul.go.kr robots.txt 없음 (2026-12-19 검토, board-review.md) — 공고문 첨부에서 금액을 읽는다 (2026-12-21)
 */
export const BYTE_HOSTS: ReadonlySet<string> = new Set(['apply-cdn.gh.or.kr', 'www.umca.co.kr', 'www.dcco.kr', 'www.ih.co.kr', 'soco.seoul.go.kr', 'www.dudc.or.kr', 'auchome.auc.or.kr']);
export const MAX_FILE_BYTES = 15_000_000;

/** 키 오류 등은 XML로 온다: <returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg> */
function xmlErrorMessage(text: string): string {
  const m = /<(returnAuthMsg|errMsg|resultMsg)>([^<]*)</.exec(text);
  return m?.[2]?.trim() || 'JSON이 아닌 응답';
}

const retryable = (status: number) => status === 429 || status >= 500;

export function createApiClient(opts: ApiClientOptions): ApiClient {
  const doFetch = opts.fetch ?? globalThis.fetch.bind(globalThis);
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const retries = opts.retries ?? 2;
  const minInterval = opts.minIntervalMs ?? 150;
  const log: Logger = opts.log ?? (() => {});
  const key = normalizeServiceKey(opts.serviceKey);
  let count = 0;
  const last = new Map<string, number>();

  /** 같은 호스트로 가는 요청의 시작 시각이 minInterval 간격이 되도록 자리를 먼저 잡는다 (동시에 여러 호출이 와도) */
  async function takeSlot(host: string): Promise<void> {
    const slot = Math.max(now(), (last.get(host) ?? -Infinity) + minInterval);
    last.set(host, slot);
    const wait = slot - now();
    if (wait > 0) await sleep(wait);
  }

  async function once(
    endpoint: EndpointName,
    params: Record<string, string>,
    method: 'GET' | 'POST',
    as: 'json' | 'text' = 'json',
  ): Promise<Result<unknown> & { retry?: boolean }> {
    await takeSlot(new URL(ENDPOINTS[endpoint]).hostname);
    count += 1;

    const keyParam = KEY_PARAM[endpoint];
    const query = new URLSearchParams(keyParam ? { [keyParam]: key, ...(method === 'GET' ? params : {}) } : method === 'GET' ? params : {});
    const qs = query.toString();
    const url = qs ? `${ENDPOINTS[endpoint]}?${qs}` : ENDPOINTS[endpoint];
    const headers: Record<string, string> = { Accept: as === 'json' ? 'application/json' : 'text/html' };
    if (opts.userAgent) headers['User-Agent'] = opts.userAgent;
    if (method === 'POST') headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const started = now();
    try {
      const res = await doFetch(url, {
        method,
        signal: controller.signal,
        headers,
        ...(method === 'POST' ? { body: new URLSearchParams(params).toString() } : {}),
      });
      const text = await res.text();
      log({ level: res.ok ? 'info' : 'warn', event: 'api_call', endpoint, status: res.status, ms: now() - started });
      if (!res.ok) {
        return { ...err({ code: 'http', source: endpoint, status: res.status, message: `HTTP ${res.status}` }), retry: retryable(res.status) };
      }
      if (as === 'text') return ok(text);
      try {
        return ok(JSON.parse(text) as unknown);
      } catch {
        return err({ code: 'api', source: endpoint, message: xmlErrorMessage(text) });
      }
    } catch (e) {
      const aborted = e instanceof Error && e.name === 'AbortError';
      log({ level: 'warn', event: 'api_call_failed', endpoint, reason: aborted ? 'timeout' : 'network' });
      return { ...err({ code: aborted ? 'timeout' : 'network', source: endpoint, message: aborted ? `${timeoutMs}ms 초과` : '네트워크 오류' }), retry: true };
    } finally {
      clearTimeout(timer);
    }
  }

  async function call(
    endpoint: EndpointName,
    params: Record<string, string>,
    method: 'GET' | 'POST',
    as: 'json' | 'text' = 'json',
  ): Promise<Result<unknown>> {
    let attempt = 0;
    for (;;) {
      const r = await once(endpoint, params, method, as);
      if (r.ok || !r.retry || attempt >= retries) {
        if (r.ok) return ok(r.value);
        return err(r.error);
      }
      attempt += 1;
      await sleep(500 * 2 ** (attempt - 1));
    }
  }

  async function getBytes(raw: string, maxBytes = MAX_FILE_BYTES): Promise<Result<Uint8Array>> {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return err({ code: 'api', source: 'file', message: '주소가 아니다' });
    }
    if (url.protocol !== 'https:' || !BYTE_HOSTS.has(url.hostname)) return err({ code: 'api', source: 'file', message: `허용하지 않은 호스트 ${url.hostname}` });
    for (let attempt = 0; ; attempt += 1) {
      await takeSlot(url.hostname);
      count += 1;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const started = now();
      let failure: Result<never> & { retry?: boolean };
      try {
        const headers: Record<string, string> = { Accept: 'application/pdf,application/octet-stream' };
        if (opts.userAgent) headers['User-Agent'] = opts.userAgent;
        const res = await doFetch(url.toString(), { method: 'GET', signal: controller.signal, headers });
        log({ level: res.ok ? 'info' : 'warn', event: 'file_call', host: url.hostname, status: res.status, ms: now() - started });
        const declared = Number(res.headers.get('content-length') ?? '0');
        if (res.ok && declared > maxBytes) return err({ code: 'api', source: 'file', message: `파일이 너무 크다 (${declared}바이트)` });
        if (res.ok) {
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (bytes.byteLength > maxBytes) return err({ code: 'api', source: 'file', message: `파일이 너무 크다 (${bytes.byteLength}바이트)` });
          return ok(bytes);
        }
        failure = { ...err({ code: 'http', source: 'file', status: res.status, message: `HTTP ${res.status}` }), retry: retryable(res.status) };
      } catch (e) {
        const aborted = e instanceof Error && e.name === 'AbortError';
        failure = { ...err({ code: aborted ? 'timeout' : 'network', source: 'file', message: aborted ? `${timeoutMs}ms 초과` : '네트워크 오류' }), retry: true };
      } finally {
        clearTimeout(timer);
      }
      if (!failure.retry || attempt >= retries) return failure.ok ? failure : err(failure.error);
      await sleep(500 * 2 ** attempt);
    }
  }

  return {
    get: (endpoint, params) => call(endpoint, params, 'GET'),
    post: (endpoint, form) => call(endpoint, form, 'POST'),
    getText: (endpoint, params) => call(endpoint, params, 'GET', 'text') as Promise<Result<string>>,
    postText: (endpoint, form) => call(endpoint, form, 'POST', 'text') as Promise<Result<string>>,
    getBytes,
    calls: () => count,
  };
}
