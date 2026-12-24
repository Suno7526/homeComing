// 광역 지방공사 임대 공고 게시판 어댑터 (대구·울산·대전·경북·경남·충남·인천·안양·전북·강원). 근거: docs/coverage-audit.md "지방공사 임대 공고 점검".
// 목록 1~몇 쪽의 제목·게시일·원문 링크를 읽는다. 상세 페이지를 회차당 몇 건씩 읽어 본문의 접수 기간(대구·경북·경남)이나
// 첨부 공고문 링크(울산·대전·인천)를 얻는다. 이 공고문 PDF는 ingest-pdf가 한 건씩 받아 접수 기간을 읽는다 (runLocorpPdf).
// 본문·PDF 글자는 저장하지 않는다. 충남은 첨부 링크가 세션에 묶여 있어(직접 요청 시 '잘못된 접근') 일정은 원문 확인(tbd).
// robots.txt (2026-12-20 확인): 대구·울산 Allow: /, 인천(iH) `*` Allow: /(Googlebot만 게시판 금지, 2026-12-21), 대전·경북·경남·충남은 robots.txt 없음. 게시판 경로를 막는 곳은 넣지 않았다.
// 안양(청약센터)·강원 robots.txt 없음, 전북은 이미지·xls·/mypage/·/customer/만 금지 (2026-12-24). 강원·전북 약관은 상업적 이용을 막으므로 제목·날짜·링크 같은 사실만 쓴다.
// 광명도시공사(약관: 승낙 없이 얻은 정보를 남에게 제공 금지)·광주(robots가 게시판을 막는 취지)는 넣지 않았다 → 마이홈 API로만.
// 부산도시공사는 robots.txt는 허용이지만 식별 User-Agent에 403을 돌려줘서 넣지 않았다 (우회하지 않는다).
import { cleanText, inferSchedule, kstEnd, kstStart, parseDate } from './parse.ts';
import { htmlText, parseSocoRange, type SocoRange } from './soco.ts';
import type { EndpointName } from './client.ts';
import { fileKind } from './gh.ts';
import type { FilePayload, NoticePayload } from './types.ts';

export type LocorpId = 'daegu' | 'ulsan' | 'daejeon' | 'gyeongbuk' | 'gyeongnam' | 'chungnam' | 'incheon' | 'anyang' | 'jeonbuk' | 'gangwon';

interface LocorpBoard {
  agency: string;
  sido: string;
  endpoint: EndpointName;
  /** html: 서버 렌더링 표, json: getBbsArticleList.do (경북·경남이 같은 CMS) */
  format: 'html' | 'json';
  /** 쪽 번호 → 목록 요청 파라미터 */
  params: (page: number) => Record<string, string>;
  /** 평소에 읽을 쪽 수. 충남은 공지와 섞인 게시판이라 3쪽 */
  pages: number;
  /** HTML 행에서 글 id */
  rowId?: RegExp;
  /** 표(<tr>)가 아닌 게시판의 행 나누기 */
  rows?: (html: string) => string[];
  /** 이 게시판의 임대 분류인지 (HTML 행 글자 또는 JSON 분류 값) */
  isRent: (category: string) => boolean;
  viewUrl: (id: string) => string;
  /** 제목에서 찾을 시·군 (도 단위 공사만) */
  sigungu?: readonly string[];
  /** 시 단위 공사: 늘 이 시·군 */
  city?: string;
  /** 목록에 게시일이 없는 게시판: 상세 HTML에서 게시일 */
  posted?: (html: string) => string | null;
  /** 상세 페이지 요청 (본문에 접수 기간이 있거나 첨부 공고문을 받을 수 있는 게시판만) */
  detail?: { endpoint: EndpointName; params: (id: string) => Record<string, string> };
  /** 상세 HTML에서 첨부 링크 (공고문 PDF를 ingest-pdf가 읽는다) */
  files?: (html: string) => FilePayload[];
}

const fileOf = (name: string, url: string): FilePayload => ({ kind: fileKind(name), name: cleanText(name), url });

const GB_BBS = '4c9b3e75-2935-4bcd-96be-62fb07903949';
const JB_BBS = 'BBSMSTR_000000000011';
const GN_BBS = 'B491A490314446318099F9D828047900';

export const LOCORP_BOARDS: Record<LocorpId, LocorpBoard> = {
  daegu: {
    agency: '대구도시개발공사',
    sido: '대구광역시',
    endpoint: 'locorp_daegu_list',
    format: 'html',
    params: (page) => ({ mnu_uid: '101', appId: 'sale', pageNo: String(page) }),
    pages: 1,
    rowId: /board_idx=(\d+)/,
    // 분류 칸: 임대·토지·분양
    isRent: (row) => /^\S+\s+임대\s/.test(row),
    viewUrl: (id) => `https://www.dudc.or.kr/ko/page.do?mnu_uid=101&appId=sale&board_idx=${encodeURIComponent(id)}&cmd=2`,
    detail: { endpoint: 'locorp_daegu_detail', params: (id) => ({ mnu_uid: '101', appId: 'sale', board_idx: id, cmd: '2' }) },
    // <a title="이름.pdf 파일 다운로드" href="/dudc/boardDownload/13171.do"> (robots.txt: /upload만 금지, 2026-12-21 확인)
    files: (html) =>
      [...html.matchAll(/title="([^"]+?)\s*파일 다운로드"\s+href="(\/dudc\/boardDownload\/\d+\.do)"/g)].map((m) =>
        fileOf(htmlText(m[1]!), `https://www.dudc.or.kr${m[2]}`),
      ),
  },
  ulsan: {
    agency: '울산도시공사',
    sido: '울산광역시',
    endpoint: 'locorp_ulsan_list',
    format: 'html',
    params: (page) => ({ bbsId: 'BBS_0000000000000004', mId: '001001004000000000', pageIndex: String(page) }),
    pages: 1,
    rowId: /dataId=(\d+)/,
    isRent: () => true,
    detail: { endpoint: 'locorp_ulsan_detail', params: (id) => ({ mId: '001001004000000000', bbsId: 'BBS_0000000000000004', dataId: id }) },
    // <a onclick="HHBbs.DownFile('/umca', 'BBS_…','FILE_…','0');"> … 이름.pdf&nbsp; (378.6KByte)</a> → /umca/bbs/FileDown.do
    files: (html) =>
      [...html.matchAll(/DownFile\('\/umca',\s*'([A-Z0-9_]+)',\s*'([A-Z0-9_]+)',\s*'(\d+)'\);?"?[^>]*>([\s\S]*?)<\/a>/g)].map((m) => fileOf(
        htmlText(m[4]!.replace(/<img[^>]*>/g, '')).replace(/\s*\([\d.]+\s*[KMG]?Byte\)\s*$/i, ''),
        `https://www.umca.co.kr/umca/bbs/FileDown.do?bbsId=${m[1]}&atchFileId=${encodeURIComponent(m[2]!)}&fileSn=${m[3]}`,
      )),
    viewUrl: (id) => `https://www.umca.co.kr/umca/bbs/view.do?mId=001001004000000000&bbsId=BBS_0000000000000004&dataId=${encodeURIComponent(id)}`,
  },
  daejeon: {
    agency: '대전도시공사',
    sido: '대전광역시',
    endpoint: 'locorp_daejeon_list',
    format: 'html',
    params: (page) => ({ mId: '43', page: String(page) }),
    pages: 1,
    rowId: /brdIdx=(\d+)/,
    detail: { endpoint: 'locorp_daejeon_detail', params: (id) => ({ mId: '43', brdIdx: id }) },
    // <a href="download.do?mId=43&brdIdx=24819&fidx=1&itId=file" class="fn_filedown">이름.pdf</a>
    files: (html) =>
      [...html.matchAll(/href="(download\.do\?[^"]*brdIdx=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) =>
        fileOf(htmlText(m[2]), `https://www.dcco.kr/web/board/${m[1]!.replace(/&amp;/g, '&')}`),
      ),
    // "[모집공고][주택임대]"만. [공고결과]·분류 없는 매입 공고는 뺀다
    isRent: (row) => /\[모집공고\]\s*\[주택임대\]/.test(row),
    viewUrl: (id) => `https://www.dcco.kr/web/board/view.do?mId=43&brdIdx=${encodeURIComponent(id)}`,
  },
  gyeongbuk: {
    agency: '경상북도개발공사',
    sido: '경상북도',
    endpoint: 'locorp_gyeongbuk_list',
    format: 'json',
    params: (page) => ({ BBS_ID: GB_BBS, BBS_TYPE: 'L', CURRENT_PAGE: String(page), COLM1_CD: 'notice_02', SEARCH_CONTITION: 'CPDS_SUBJECT_CONTENT', SEARCH_KEYWORD: '' }),
    pages: 1,
    isRent: (category) => category === '임대공고',
    viewUrl: (id) => `https://www.gbdc.co.kr/boardview/boardview.do?seqId=0000003638&BBS_ID=${GB_BBS}&IPDS_IDX=${encodeURIComponent(id)}&BBS_TYPE=L`,
    detail: { endpoint: 'locorp_gyeongbuk_detail', params: (id) => ({ seqId: '0000003638', BBS_ID: GB_BBS, IPDS_IDX: id, BBS_TYPE: 'L' }) },
    sigungu: ['포항시', '경주시', '김천시', '안동시', '구미시', '영주시', '영천시', '상주시', '문경시', '경산시', '의성군', '청송군', '영양군', '영덕군', '청도군', '고령군', '성주군', '칠곡군', '예천군', '봉화군', '울진군', '울릉군'],
  },
  gyeongnam: {
    agency: '경남개발공사',
    sido: '경상남도',
    endpoint: 'locorp_gyeongnam_list',
    format: 'json',
    params: (page) => ({ BBS_ID: GN_BBS, BBS_TYPE: 'L', CURRENT_PAGE: String(page), ATTR01: 'COLM1_CD&notice_06|COLM3_CD', ATTR02: 'COLM3_CD', SEARCH_CONTITION: 'CPDS_SUBJECT_CONTENT', SEARCH_KEYWORD: '' }),
    pages: 1,
    isRent: (category) => category === '임대',
    viewUrl: (id) => `https://www.gndc.co.kr/boardview/boardview.do?seqId=0000006202&BBS_ID=${GN_BBS}&IPDS_IDX=${encodeURIComponent(id)}&BBS_TYPE=L`,
    detail: { endpoint: 'locorp_gyeongnam_detail', params: (id) => ({ seqId: '0000006202', BBS_ID: GN_BBS, IPDS_IDX: id, BBS_TYPE: 'L' }) },
    sigungu: ['창원시', '진주시', '통영시', '사천시', '김해시', '밀양시', '거제시', '양산시', '의령군', '함안군', '창녕군', '고성군', '남해군', '하동군', '산청군', '함양군', '거창군', '합천군'],
  },
  chungnam: {
    agency: '충청남도개발공사',
    sido: '충청남도',
    endpoint: 'locorp_chungnam_list',
    format: 'html',
    params: (page) => ({ key: '2404080002', pageIndex: String(page) }),
    pages: 3,
    rowId: /goView\('(\d+)'\)/,
    // 공지·입찰·채용이 섞인 게시판이라 분류가 없다 → 제목 조건(isLocorpRecruit)만 본다
    isRent: () => true,
    viewUrl: (id) => `https://www.cndc.kr/bbs/view.do?key=2404080002&pstSn=${encodeURIComponent(id)}`,
    sigungu: ['천안시', '공주시', '보령시', '아산시', '서산시', '논산시', '계룡시', '당진시', '금산군', '부여군', '서천군', '청양군', '홍성군', '예산군', '태안군'],
  },
  incheon: {
    agency: '인천도시공사',
    sido: '인천광역시',
    endpoint: 'locorp_incheon_list',
    format: 'html',
    // 공지사항의 '일반임대' 분류. 결과 발표·입주 안내가 대부분이라 한 쪽 50건(약 5개월)을 읽는다
    params: (page) => ({ cate1: 'general', bcd: 'notice', pgdiv: 'general', pgno: String(page), listsz: '50' }),
    pages: 1,
    rowId: /msg_seq=(\d+)/,
    rows: (html) => html.split(/(?=<li>\s*<p class="title")/).slice(1),
    isRent: (row) => /일반임대/.test(row),
    viewUrl: (id) => `https://www.ih.co.kr/main/bbs/bbsMsgDetail.do?msg_seq=${encodeURIComponent(id)}&bcd=notice`,
    // 본문은 '붙임 참고'뿐. 첨부가 여러 개면 목록에는 압축 받기만 있어 상세에서 파일별 링크를 얻는다
    detail: { endpoint: 'locorp_incheon_detail', params: (id) => ({ msg_seq: id, bcd: 'notice' }) },
    // <a href="/main/bbs/bbsMsgFileDown.do?bcd=notice&msg_seq=4468&fileno=1"><img … alt="pdf" /> 이름.pdf</a>
    files: (html) =>
      [...html.matchAll(/href="(\/main\/bbs\/bbsMsgFileDown\.do\?[^"]*fileno=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) =>
        fileOf(htmlText(m[2]!.replace(/<img[^>]*>/g, '')), `https://www.ih.co.kr${m[1]!.replace(/&amp;/g, '&')}`),
      ),
  },
  anyang: {
    agency: '안양도시공사',
    sido: '경기도',
    city: '안양시',
    endpoint: 'locorp_anyang_list',
    format: 'html',
    // 청약센터 공지의 '공고' 분류. 접수 결과·당첨 안내가 대부분이라 2쪽(24건, 약 6개월)을 읽는다
    params: (page) => ({ pagenum: String(page), Noticecategory: '01' }),
    pages: 2,
    rowId: /notice_view\('(\d+)'\)/,
    rows: (html) => html.split(/(?=<li class="notice">)/).slice(1),
    isRent: () => true,
    // 글마다 주소가 없는 사이트라 청약센터 첫 화면으로 보낸다
    viewUrl: () => 'https://auchome.auc.or.kr/',
    detail: { endpoint: 'locorp_anyang_detail', params: (id) => ({ Noticeid: id }) },
    posted: (html) => /fa-calendar[^>]*>\s*<\/i>\s*(20\d\d-\d\d-\d\d)/.exec(html)?.[1] ?? null,
    // <a onclick="file_download('209' ,'466'); …"> … <em class="file-name">이름.pdf<small>…</small></em>
    files: (html) =>
      [...html.matchAll(/file_download\('(\d+)'\s*,\s*'(\d+)'\)[\s\S]*?class="file-name">([^<]+)</g)].map((m) =>
        fileOf(htmlText(m[3]!), `https://auchome.auc.or.kr/jsp/admin/fileDownload.jsp?file_id=${m[1]}&detail_file_id=${m[2]}`),
      ),
  },
  jeonbuk: {
    agency: '전북개발공사',
    sido: '전북특별자치도',
    endpoint: 'locorp_jeonbuk_list',
    format: 'html',
    params: (page) => ({ pageIndex: String(page) }),
    pages: 1,
    rowId: /setView\('(\d+)'\)/,
    // 구분 칸: 임대·분양 (분양은 청약홈으로 들어온다)
    isRent: (row) => /^\d+\s+임대\s/.test(row),
    viewUrl: (id) => `https://www.jbdc.co.kr/sale_lease/sale_lease.do?bbsId=${JB_BBS}&nttId=${encodeURIComponent(id)}&mode=view&display_mode=jbdc`,
    detail: { endpoint: 'locorp_jeonbuk_detail', params: (id) => ({ bbsId: JB_BBS, nttId: id, mode: 'view', display_mode: 'jbdc' }) },
    files: (html) =>
      [...html.matchAll(/fn_egov_downFile\('([A-Z0-9_]+)','(\d+)'\)"[^>]*>([^<]+)<\/a>/g)].map((m) =>
        fileOf(htmlText(m[3]!), `https://www.jbdc.co.kr/cmm/fms/FileDown.do?atchFileId=${m[1]}&fileSn=${m[2]}`),
      ),
    sigungu: ['전주시', '군산시', '익산시', '정읍시', '남원시', '김제시', '완주군', '진안군', '무주군', '장수군', '임실군', '순창군', '고창군', '부안군'],
  },
  gangwon: {
    agency: '강원개발공사',
    sido: '강원특별자치도',
    endpoint: 'locorp_gangwon_list',
    format: 'html',
    // 채용·입찰이 섞인 공지사항이라 제목 조건만 본다. 한 쪽 30건(약 3개월). 공고문은 hwp라 본문의 접수기간만 읽는다
    params: (page) => ({ strBoardID: 'NOTI', page: String(page), pageSize: '30' }),
    pages: 1,
    rowId: /intSeq=(\d+)/,
    isRent: () => true,
    viewUrl: (id) => `https://www.gdco.co.kr/customer/notice_view.php?strBoardID=NOTI&intSeq=${encodeURIComponent(id)}`,
    detail: { endpoint: 'locorp_gangwon_detail', params: (id) => ({ strBoardID: 'NOTI', intSeq: id }) },
    sigungu: ['춘천시', '원주시', '강릉시', '동해시', '태백시', '속초시', '삼척시', '홍천군', '횡성군', '영월군', '평창군', '정선군', '철원군', '화천군', '양구군', '인제군', '양양군'],
  },
};

export const LOCORP_IDS = Object.keys(LOCORP_BOARDS) as LocorpId[];

export interface LocorpItem {
  board: LocorpId;
  id: string;
  title: string;
  posted: string | null;
  /** 임대 분류인지 (게시판 분류 칸 기준) */
  rent: boolean;
  /** 경남: 게시판의 지역 칸 */
  area: string | null;
}

const DATE = /(20\d\d)[.-](\d\d)[.-](\d\d)/;

/** 서버 렌더링 표: 행마다 글 id·제목 링크·게시일 */
export function parseLocorpHtml(html: string, board: LocorpId): LocorpItem[] {
  const cfg = LOCORP_BOARDS[board];
  const out: LocorpItem[] = [];
  const rows = cfg.rows ? cfg.rows(html) : [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[1]!);
  for (const raw of rows) {
    const row = raw.replace(/<!--[\s\S]*?-->/g, '');
    const id = cfg.rowId?.exec(row)?.[1];
    if (!id) continue;
    // 제목: id가 들어 있는 링크의 글자 (분류 꼬리표 span은 뺀다)
    const link = /<a\b[^>]*>([\s\S]*?)<\/a>/g;
    let title: string | null = null;
    for (const a of row.matchAll(link)) {
      if (!a[0].includes(id)) continue;
      title = cleanText(htmlText(a[1]!.replace(/<span[^>]*class="part"[^>]*>[\s\S]*?<\/span>/g, '')));
      break;
    }
    if (!title) continue;
    const text = htmlText(row);
    const d = DATE.exec(text);
    out.push({ board, id, title, posted: d ? parseDate(`${d[1]}-${d[2]}-${d[3]}`) : null, rent: cfg.isRent(text), area: null });
  }
  return out;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 경북·경남 getBbsArticleList.do. 담당자 이름(CPDS_NAME)은 읽지 않는다. 형식이 다르면 null */
export function parseLocorpJson(json: unknown, board: LocorpId): { items: LocorpItem[]; totalPages: number } | null {
  if (!isRecord(json) || !Array.isArray(json.resultList)) return null;
  const cfg = LOCORP_BOARDS[board];
  const items: LocorpItem[] = [];
  for (const r of json.resultList) {
    if (!isRecord(r)) continue;
    const id = cleanText(r.IPDS_IDX);
    const title = cleanText(htmlText(r.CPDS_SUBJECT));
    if (!id || !title) continue;
    const d = DATE.exec(String(r.CPDS_WDATE ?? ''));
    const area = cleanText(r.COLM3_VAL);
    items.push({
      board,
      id,
      title,
      posted: d ? parseDate(`${d[1]}-${d[2]}-${d[3]}`) : null,
      rent: cfg.isRent(cleanText(r.COLM1_VAL) ?? ''),
      area: area && /(시|군|구)$/.test(area) ? area : null,
    });
  }
  const info = isRecord(json.pageInfo) ? json.pageInfo : {};
  return { items, totalPages: Number(info.totalPageCount) || 1 };
}

/**
 * 입주자 모집 글만. 결과·당첨·명단 발표, 상가·임차인·입찰, 집을 사들이는 매입 공고, 모집 종료·관련 공지, 외국인 전용은 뺀다.
 */
export function isLocorpRecruit(title: string): boolean {
  if (!/모집/.test(title)) return false;
  if (!/입주|임대|행복주택|주택|셰어하우스|청년머뭄/.test(title)) return false;
  return !/결과|발표|당첨|명단|선정|순번|추첨|상가|임차인|입찰|사업자|용지|종료|마감|공지|외국인|모집\s*완료|서류\s*제출|입주\s*기업|건립사업/.test(title);
}

/** 상세에서 얻은 것: 본문의 접수 기간(없으면 null)과 첨부 링크. 상세를 읽은 글은 '읽었다'로 기록해 다시 요청하지 않는다 */
export interface LocorpDetail {
  range: SocoRange | null;
  files: FilePayload[];
  /** 목록에 게시일이 없는 게시판(안양)만 */
  posted?: string | null;
}

const PERIOD_LABEL = /(서류\s*접수|인터넷\s*접수|현장\s*접수|방문\s*접수|우편\s*접수|신청\s*접수|접수\s*기간|신청\s*기간|모집\s*기간|청약\s*접수|접수\s*일시)/g;
const DATE_START = /[‘'’]?\s*(?:\d{4}|\d{2})\.\s*\d{1,2}\.\s*\d{1,2}/g;

/**
 * 상세 본문이나 공고문 PDF 글자에서 접수 기간: 라벨(신청접수·접수기간·인터넷접수…) 뒤 400자 안에서 처음 나오는 "시작 ~ 끝" 날짜 쌍.
 * 대구 "인터넷접수 : 2026. 12. 16.(수) 10:00 ~ 12. 22.(화) 17:00", 경북 "신청접수 : 2026. 10.07(수 ) ~ 10.08( 목 )",
 * 경남 일정표 "신청접수 … ‘26.11.16.( 월 ) ~ ’26.11.18.( 수 )" (앞의 공고 게시일처럼 끝이 없는 날짜는 건너뛴다).
 */
const DAY_MS = 86_400_000;
const dayNum = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/** 접수 기간으로 볼 만한지: 120일 이하, 기준일(게시일·오늘)에서 200일 안 ("1987.12.04 ~ 2007.12.03 출생자" 같은 나이 기준 날짜를 거른다) */
function plausible(r: SocoRange, near: string | null): boolean {
  if (!r.start || !r.end) return false;
  const span = dayNum(r.end.date) - dayNum(r.start.date);
  if (span < 0 || span > 120) return false;
  return !near || Math.abs(dayNum(r.start.date) - dayNum(near)) <= 200;
}

/** near: 게시일이나 오늘(YYYY-MM-DD). 주면 그 근처 날짜만 접수 기간으로 본다 */
export function parseLocorpPeriod(raw: string, near: string | null = null): SocoRange | null {
  // "2026. 12. 09(수). ~ 2026. 12. 11.(금)": 요일 뒤의 점을 뗀다
  const text = raw.replace(/(\([^)]{1,4}\))\s*\./g, '$1');
  for (const label of text.matchAll(PERIOD_LABEL)) {
    const from = (label.index ?? 0) + label[0].length;
    const window = text.slice(from, from + 400);
    for (const d of window.matchAll(DATE_START)) {
      const r = parseSocoRange(window.slice(d.index));
      if (r && plausible(r, near)) return r;
    }
  }
  return null;
}

/** 상세 HTML: 본문의 접수 기간 + (울산·대전) 첨부 링크 */
export function parseLocorpDetail(html: string, board: LocorpId, posted: string | null = null): LocorpDetail {
  const cfg = LOCORP_BOARDS[board];
  const own = cfg.posted?.(html) ?? null;
  return { range: parseLocorpPeriod(htmlText(html), posted ?? own), files: cfg.files?.(html) ?? [], ...(own ? { posted: own } : {}) };
}

export const locorpKey = (item: Pick<LocorpItem, 'board' | 'id'>) => `${item.board}-${item.id}`;

/** 상세를 읽을 모집 글: 본문에 기간이 있는 게시판, 아직 안 읽은 글, 최근 글부터 */
export function pickLocorpForDetail(items: LocorpItem[], detailed: Set<string>, max: number): LocorpItem[] {
  const seen = new Set<string>();
  return items
    .filter((it) => LOCORP_BOARDS[it.board].detail && it.rent && isLocorpRecruit(it.title) && !detailed.has(locorpKey(it)))
    .filter((it) => !seen.has(locorpKey(it)) && !!seen.add(locorpKey(it)))
    // 게시일을 모르는 글(안양)은 상세를 읽어야 날짜를 알므로 먼저
    .sort((a, b) => (b.posted ?? '9').localeCompare(a.posted ?? '9'))
    .slice(0, Math.max(0, max));
}

export function locorpSupplyType(title: string): string {
  const t = title.replace(/\s+/g, '');
  if (/통합공공임대/.test(t)) return '통합공공임대';
  if (/행복주택/.test(t)) return '행복주택';
  if (/국민임대/.test(t)) return '국민임대';
  if (/영구임대/.test(t)) return '영구임대';
  if (/전세임대/.test(t)) return '전세임대';
  if (/매입임대|드림주택|천원주택/.test(t)) return '매입임대';
  if (/장기전세/.test(t)) return '장기전세';
  return '공공임대';
}

/** 도 단위 공사: 제목의 시·군 이름 ("영주시", "칠곡군", "진주정촌" → 진주시) */
export function locorpSigungu(item: LocorpItem): string | null {
  const { sigungu: list, city } = LOCORP_BOARDS[item.board];
  if (city) return city;
  if (!list) return null;
  if (item.area) {
    const hit = list.find((s) => item.area!.startsWith(s.slice(0, -1)));
    if (hit) return hit;
  }
  return list.find((s) => item.title.includes(s.slice(0, -1))) ?? null;
}

/** detail: undefined = 이번 회차에 상세를 안 읽음, null = 읽었지만 본문에 기간이 없음 */
export function normalizeLocorp(item: LocorpItem, detail?: LocorpDetail): NoticePayload {
  const cfg = LOCORP_BOARDS[item.board];
  const sigungu = locorpSigungu(item);
  const range = detail?.range ?? null;
  const schedule = inferSchedule(item.title, !!range);
  return {
    source: 'locorp',
    source_notice_id: locorpKey(item),
    lh_pan_id: null,
    agency_name: cfg.agency,
    title: item.title,
    category: 'rent',
    supply_type: locorpSupplyType(item.title),
    house_type: null,
    is_correction: /정정/.test(item.title),
    previous_source_notice_id: null,
    announce_date: item.posted ?? detail?.posted ?? null,
    schedule_kind: schedule.kind,
    early_close_possible: schedule.earlyClose,
    region_sido: cfg.sido,
    region_sigungu: sigungu,
    detail_url: cfg.viewUrl(item.id),
    mobile_url: null,
    contact: null,
    price_deposit_min: null,
    price_rent_min: null,
    price_sale_min: null,
    supply_count_total: null,
    providers: detail === undefined ? ['locorp'] : ['locorp', 'locorp_detail'],
    raw: { locorp: { board: item.board, id: item.id, title: item.title, posted: item.posted } },
    units: [
      {
        source_unit_key: item.id,
        complex_name: item.title,
        address: null,
        region_sido: cfg.sido,
        region_sigungu: sigungu,
        pnu: null,
        heating: null,
        total_households: null,
        supply_count: null,
        supply_unit: '세대',
        move_in_expected: null,
        min_deposit: null,
        min_monthly_rent: null,
        min_sale_price: null,
      },
    ],
    house_types: [],
    rounds: range?.start
      ? [
          {
            kind: 'subscription',
            label: null,
            starts_at: kstStart(range.start.date, range.start.time),
            ends_at: range.end ? kstEnd(range.end.date, range.end.time) : null,
            raw_text: null,
            sort_order: 0,
          },
        ]
      : [],
    files: detail?.files ?? [],
  };
}

/** 임대 분류의 모집 글만 공고로 (같은 글이 여러 쪽에 나오면 하나). details: 이번 회차에 읽은 상세 (키 locorpKey) */
export function normalizeLocorpAll(items: LocorpItem[], details: Map<string, LocorpDetail> = new Map()): NoticePayload[] {
  const out = new Map<string, NoticePayload>();
  for (const it of items) {
    if (!it.rent || !isLocorpRecruit(it.title)) continue;
    const key = locorpKey(it);
    const n = normalizeLocorp(it, details.has(key) ? details.get(key)! : undefined);
    if (!out.has(n.source_notice_id)) out.set(n.source_notice_id, n);
  }
  return [...out.values()];
}
