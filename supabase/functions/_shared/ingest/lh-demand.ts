// LH 매입임대 공고 상세 화면의 신청 현황 표 → 집(또는 시군구)별 모집 인원·신청 수.
// 접수 중에는 지금까지의 신청 수, 마감 뒤에는 최종 값이 남는다. 화면에 같은 표가 모양만 바꿔 여러 번 숨어 있어 하나만 읽는다.
// 숫자와 시군구·집 이름만 쓰고 화면은 저장하지 않는다. 행복주택·국민임대·영구임대 화면에는 이 표가 없다.
import type { ApiClient } from './client.ts';
import type { PdfStats } from './pipeline.ts';
import { cleanText } from './parse.ts';
import type { IngestError, Logger, Result } from './types.ts';

export interface LhDemandRow {
  sigungu: string | null;
  /** 건물 이름. 시군구 단위로만 모집하면 null */
  complex: string | null;
  /** 모집 인원 (예비입주자 포함) */
  supply: number;
  requests: number;
}

const HEAD = ['지자체명', '주택정보', '공급호수', '모집인원', '신청건수', '인터넷청약'].join('|');
const SIDO = /(?<![가-힣])(?:전남광주통합특별시|(?:서울|부산|대구|인천|대전|울산)(?:특별시|광역시)?|(?:광주광역|세종특별자치)시|제주(?:특별자치도|(?=\s))|(?:경기|강원|전북)(?:특별자치도|도)?|충청[남북]도|전라[남북]도|경상[남북]도|충북|충남|전남|경북|경남)/g;

/** 서울 표는 자치구를 이름 앞에 붙여 쓴다: "종로관철동(프라움스테이)" → 종로구, "중구오장동(…)" → 중구 */
const SEOUL_GU = '종로|용산|성동|광진|동대문|중랑|성북|강북|도봉|노원|은평|서대문|마포|양천|강서|구로|금천|영등포|동작|관악|서초|강남|송파|강동';
const SEOUL_HEAD = new RegExp(`^(${SEOUL_GU}|중(?=구))(?=[가-힣]{1,5}\\d?(?:동|로))`);

const cells = (tr: string) => [...tr.matchAll(/<t([hd])([^>]*)>([\s\S]*?)<\/t\1>/g)].map((m) => ({ attrs: m[2] ?? '', text: cleanText((m[3] ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')) ?? '' }));
const int = (s: string | undefined) => (s && /^[\d,]+$/.test(s) ? Number(s.replace(/,/g, '')) : null);

/** "서울특별시 광진구", "부산해운대구", "경남 창원시(마산합포구)" → 시군구 */
export function demandSigungu(text: string): string | null {
  const t = text.replace(SIDO, ' ').replace(/[()_]/g, ' ');
  const city = /(?<![가-힣])([가-힣]{1,4}시)\s+([가-힣]{1,4}구)(?![가-힣])/.exec(t);
  if (city) return `${city[1]} ${city[2]}`;
  return /(?<![가-힣])[가-힣]{1,4}(?:시|군|구)(?![가-힣])/.exec(t)?.[0] ?? null;
}

/** 건물 이름만 남긴다. "청년매입임대(청주시 서원구)_20261215 공고"처럼 지역·공고 이름뿐이면 null */
function complexName(info: string, sigungu: string | null): string | null {
  const name = info.replace(/_?\d{6,8}\s*공고_?/, '').trim();
  let rest = name.replace(SIDO, ' ').replace(/[()_]/g, ' ').replace(/[가-힣·]*매입임대[^\s]*|매입다가구|전세형|다자녀|든든전세주택/g, ' ');
  for (const w of sigungu?.split(' ') ?? []) rest = rest.replaceAll(w, ' ');
  return /[가-힣A-Za-z]/.test(rest) ? name.slice(0, 80) : null;
}

/** 주택정보 칸(집 이름)과 지자체 칸 중 더 자세한 쪽 */
function rowSigungu(info: string, area: string, sido: string | null): string | null {
  const a = demandSigungu(area);
  let b = demandSigungu(info);
  // "청주시 다자녀 매입임대(상당구)"
  const gu = /\(([가-힣]{1,4}구)\)/.exec(info)?.[1];
  if (gu && b?.endsWith('시')) b = `${b} ${gu}`;
  if (!a && !b && sido === '서울특별시') {
    const stem = SEOUL_HEAD.exec(info)?.[1];
    return stem ? `${stem}구` : null;
  }
  // 집 이름에서 엉뚱한 말을 읽었을 수 있어, 지자체 칸을 더 자세히 적은 경우에만 집 이름 쪽을 쓴다
  return a && !b?.startsWith(`${a} `) ? a : b;
}

/** 표가 없으면 null (화면이 바뀌었거나 오류 화면), 줄이 없으면 빈 배열 */
export function parseLhDemand(html: string, sido: string | null = null): LhDemandRow[] | null {
  for (const [table] of html.matchAll(/<table[\s\S]*?<\/table>/g)) {
    if (!table.includes('신청건수')) continue;
    const [head, ...body] = [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((m) => cells(m[0]));
    if (head?.map((c) => c.text).join('|') !== HEAD) continue;
    const rows: LhDemandRow[] = [];
    for (const row of body) {
      const at = (code: string) => row.find((c) => c.attrs.includes(`data-th-code="${code}"`))?.text;
      const info = at('1');
      const supply = int(at('3'));
      const requests = int(at('4'));
      // 합계 줄은 주택정보 칸이 없다
      if (info === undefined || !supply || requests === null) continue;
      const sigungu = rowSigungu(info, row[0]?.text ?? '', sido);
      rows.push({ sigungu, complex: complexName(info, sigungu), supply, requests });
    }
    return rows;
  }
  return null;
}

/** 저장해 둔 상세 주소에서 화면 파라미터만 꺼낸다 (다른 호스트·화면이면 null) */
export function lhPageParams(detailUrl: string): Record<string, string> | null {
  let u: URL;
  try {
    u = new URL(detailUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.hostname !== 'apply.lh.or.kr' || !u.pathname.endsWith('/wrtanc/selectWrtancInfo.do')) return null;
  const params: Record<string, string> = {};
  for (const k of ['panId', 'ccrCnntSysDsCd', 'uppAisTpCd', 'aisTpCd', 'mi']) {
    const v = u.searchParams.get(k);
    if (v && /^\w+$/.test(v)) params[k] = v;
  }
  return params.panId ? params : null;
}

export interface LhDemandCandidate {
  source_notice_id: string;
  detail_url: string;
  sido: string | null;
}

export interface LhDemandStore {
  lhDemandCandidates(limit: number): Promise<Result<LhDemandCandidate[]>>;
  /** ok=false면 시도만 기록 */
  setLhDemand(input: { source_notice_id: string; ok: boolean; rows?: LhDemandRow[] }): Promise<Result<string>>;
}

/** 공고 하나에 화면 하나. 화면을 못 받거나 표가 없으면 시도만 적고 이번 회차는 멈춘다 */
export async function runLhDemand(
  web: Pick<ApiClient, 'getText'>,
  store: LhDemandStore,
  log: Logger,
  opts: { limit?: number; deadline?: number; clock?: () => number } = {},
): Promise<PdfStats> {
  const stats: PdfStats = { candidates: 0, read: 0, failed: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < 5) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  const clock = opts.clock ?? Date.now;
  const cands = await store.lhDemandCandidates(opts.limit ?? 2);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  stats.candidates = cands.value.length;
  for (const c of cands.value) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    const mark = await store.setLhDemand({ source_notice_id: c.source_notice_id, ok: false });
    if (!mark.ok) {
      fail(mark.error);
      continue;
    }
    const params = lhPageParams(c.detail_url);
    if (!params) {
      stats.failed += 1;
      fail({ code: 'parse', source: 'lh_demand', message: `${c.source_notice_id}: 상세 주소 모양이 다르다` });
      continue;
    }
    const page = await web.getText('lh_notice_page', params);
    if (!page.ok) {
      stats.failed += 1;
      fail({ ...page.error, message: `${c.source_notice_id}: ${page.error.message}` });
      break;
    }
    const rows = parseLhDemand(page.value, c.sido);
    if (!rows) {
      stats.failed += 1;
      fail({ code: 'parse', source: 'lh_demand', message: `${c.source_notice_id}: 신청 현황 표가 없다` });
      continue;
    }
    const r = await store.setLhDemand({ source_notice_id: c.source_notice_id, ok: true, rows });
    if (!r.ok) {
      stats.failed += 1;
      fail(r.error);
    } else if (rows.length) stats.read += 1;
  }
  return stats;
}
