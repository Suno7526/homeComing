// 청약홈 청약접수 경쟁률 API (한국부동산원, data.go.kr 15098905, api.odcloud.kr ApplyhomeInfoCmpetRtSvc) 어댑터.
// 이용허락범위 제한 없음 (2026-12-21 확인). 접수가 끝난 청약홈 공고마다 주택형·공급유형·거주지역별 접수 건수와 경쟁률을 받아
// 당첨 가능성(비슷한 지난 공고의 경쟁률) 계산에 쓴다. 숫자만 저장한다.
import { cleanText } from './parse.ts';
import type { ApiClient } from './client.ts';
import { err, ok, type IngestError, type Logger, type Result } from './types.ts';

export type CompetitionOp = 'cmpet_apt' | 'cmpet_urbty' | 'cmpet_pvt_rent' | 'cmpet_canc' | 'cmpet_remndr' | 'cmpet_opt';

/** 우리 청약홈 공고의 공급 유형(notices.supply_type) → 경쟁률 오퍼레이션 */
const OP_BY_SUPPLY: Record<string, CompetitionOp> = {
  공공지원민간임대: 'cmpet_pvt_rent',
  민간임대: 'cmpet_urbty',
  '분양전환 가능임대': 'cmpet_urbty',
  공공분양: 'cmpet_apt',
  신혼희망타운: 'cmpet_apt',
  '민영 분양': 'cmpet_apt',
  무순위: 'cmpet_remndr',
  '불법행위 재공급': 'cmpet_canc',
  임의공급: 'cmpet_opt',
};

export function competitionOp(supplyType: string | null | undefined): CompetitionOp | null {
  return OP_BY_SUPPLY[cleanText(supplyType) ?? ''] ?? null;
}

/** 한 줄 = 주택형 × 공급유형 × 거주지역 × 순위 */
export interface CompetitionRow {
  house_type: string;
  /** 일반 · 청년 · 신혼부부 · 고령자 · 다자녀 · 생애최초 · 노부모부양 · 기관추천 */
  kind: string;
  /** 해당지역 · 기타지역 · 기타경기 · 거주자 우선 등. 나뉘지 않으면 null */
  reside: string | null;
  /** APT 1·2순위. 나뉘지 않으면 null */
  rank: number | null;
  /** 이 줄의 공급(배정) 세대 수 */
  supply: number | null;
  requests: number | null;
  /** 기관이 적은 경쟁률. 미달(△)·미정이면 null — 계산은 접수 건수 ÷ 세대 수로 한다 */
  rate: number | null;
  /** 미달 표기(△)가 있었는지 */
  under: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = cleanText(v)?.replace(/,/g, '');
  if (!s) return null;
  const m = /^-?\d+(?:\.\d+)?/.exec(s);
  return m ? Number(m[0]) : null;
}

/** "12.34" · "12.34:1" · 12.3 → 12.34 / "(△3)" · "△3" → 미달 / "-" · "" → 값 없음 */
export function parseRate(v: unknown): { rate: number | null; under: boolean } {
  if (typeof v === 'number') return { rate: Number.isFinite(v) ? v : null, under: false };
  const s = (cleanText(v) ?? '').replace(/\s/g, '');
  if (!s || s === '-') return { rate: null, under: false };
  if (s.includes('△')) return { rate: null, under: true };
  const m = /(\d+(?:\.\d+)?)/.exec(s.replace(/,/g, ''));
  return { rate: m ? Number(m[1]) : null, under: false };
}

const PVT_KIND: Record<string, string> = { '00': '일반', SY: '청년', SN: '신혼부부', SO: '고령자' };
const RESIDE: Record<string, string> = { '01': '해당지역', '02': '기타지역', '03': '기타경기' };

/** 취소후재공급은 공급유형이 칸으로 펼쳐져 온다 */
const CANC_KINDS: [string, string][] = [
  ['NORMAL', '일반'],
  ['MNYCH', '다자녀'],
  ['NWWDS', '신혼부부'],
  ['LFE_FRST', '생애최초'],
  ['OLD_PARNTS_SUPORT', '노부모부양'],
  ['INSTT_RECOMEND', '기관추천'],
];

function rowsOf(r: Record<string, unknown>, op: CompetitionOp): CompetitionRow[] {
  const house_type = cleanText(r.HOUSE_TY) ?? '주택형 미상';
  if (op === 'cmpet_canc') {
    return CANC_KINDS.map(([k, kind]) => ({
      house_type,
      kind,
      reside: null,
      rank: null,
      supply: num(r[`${k}_HSHLDCO`]),
      requests: num(r[`${k}_REQ_CNT`]),
      ...parseRate(r[`${k}_CMPET_RATE`]),
    })).filter((x) => (x.supply ?? 0) > 0 || (x.requests ?? 0) > 0);
  }
  const base = { house_type, requests: num(r.REQ_CNT), ...parseRate(r.CMPET_RATE) };
  if (op === 'cmpet_pvt_rent') {
    const code = cleanText(r.SPSPLY_KND_CODE) ?? '';
    return [
      {
        ...base,
        kind: PVT_KIND[code] ?? cleanText(r.SPSPLY_KND_NM) ?? '일반',
        reside: null,
        rank: null,
        supply: num(r.SPSPLY_KND_HSHLDCO) ?? num(r.SUPLY_HSHLDCO),
      },
    ];
  }
  if (op === 'cmpet_apt') {
    const rank = num(r.SUBSCRPT_RANK_CODE);
    return [
      {
        ...base,
        kind: '일반',
        reside: cleanText(r.RESIDE_SENM) ?? RESIDE[cleanText(r.RESIDE_SECD) ?? ''] ?? null,
        rank: rank !== null && rank > 0 ? rank : null,
        supply: num(r.SUPLY_HSHLDCO),
      },
    ];
  }
  if (op === 'cmpet_urbty') {
    return [{ ...base, kind: '일반', reside: cleanText(r.RESIDNT_PRIOR_SENM), rank: null, supply: num(r.SUPLY_HSHLDCO) }];
  }
  return [{ ...base, kind: '일반', reside: null, rank: null, supply: num(r.SUPLY_HSHLDCO) }];
}

/**
 * 정상: {data:[…]}. 오류: {code, msg}. 조건이 무시되어 다른 공고 줄이 섞여 와도 주택관리번호·공고번호로 다시 거른다.
 */
export function parseCompetition(json: unknown, op: CompetitionOp, houseManageNo: string, pblancNo: string): Result<CompetitionRow[]> {
  const source = `applyhome_${op}`;
  if (!isRecord(json)) return err({ code: 'parse', source, message: '응답이 객체가 아님' });
  if (!Array.isArray(json.data)) {
    const msg = cleanText(json.msg);
    return err({ code: 'api', source, message: msg ? `청약홈 오류: ${msg}` : '형식을 알 수 없는 응답' });
  }
  const same = (a: unknown, b: string) => String(a ?? '').trim() === b;
  const rows = json.data
    .filter(isRecord)
    .filter((r) => same(r.HOUSE_MANAGE_NO, houseManageNo) && (!pblancNo || same(r.PBLANC_NO, pblancNo)))
    .flatMap((r) => rowsOf(r, op))
    // 공공지원민간임대는 없는 특별공급도 공급 0·접수 0 줄로 온다 (2026-12-21 실측)
    .filter((x) => (x.supply ?? 0) > 0 || (x.requests ?? 0) > 0);
  return ok(rows.slice(0, 400));
}

/** "2026850059/2026850059" → 주택관리번호·공고번호 */
export function splitApplyhomeId(id: string): { houseManageNo: string; pblancNo: string } | null {
  const [h, p] = id.split('/');
  return h && /^\d+$/.test(h.trim()) ? { houseManageNo: h.trim(), pblancNo: (p ?? '').trim() } : null;
}

export interface CompetitionCandidate {
  source_notice_id: string;
  supply_type: string | null;
}

export interface CompetitionWrite {
  source_notice_id: string;
  op: CompetitionOp;
  ok: boolean;
  rows?: CompetitionRow[];
}

export interface CompetitionStore {
  /** 접수가 끝난 청약홈 공고 중 경쟁률을 아직 못 받은 것 (ingest_competition_candidates) */
  competitionCandidates(limit: number): Promise<Result<CompetitionCandidate[]>>;
  /** 받은 줄 저장 (ingest_set_competition). ok=false면 시도만 기록 */
  setCompetition(input: CompetitionWrite): Promise<Result<string>>;
}

export interface CompetitionStats {
  candidates: number;
  /** 경쟁률 줄을 받은 공고 수 */
  read: number;
  /** 아직 값이 없던 공고 수 (며칠 뒤 다시 묻는다) */
  empty: number;
  failed: number;
  errors: IngestError[];
}

/**
 * 공고 하나에 호출 하나. 응답이 비면(아직 집계 전) 시도만 적고 며칠 뒤 다시 묻는다.
 * deadline(epoch ms)이 지나면 남은 공고는 다음 회차로.
 */
export async function runCompetition(
  client: ApiClient,
  store: CompetitionStore,
  log: Logger,
  opts: { limit?: number; deadline?: number; clock?: () => number } = {},
): Promise<CompetitionStats> {
  const stats: CompetitionStats = { candidates: 0, read: 0, empty: 0, failed: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < 5) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  const clock = opts.clock ?? Date.now;
  const cands = await store.competitionCandidates(opts.limit ?? 20);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  stats.candidates = cands.value.length;
  for (const c of cands.value) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    const op = competitionOp(c.supply_type);
    const id = splitApplyhomeId(c.source_notice_id);
    if (!op || !id) continue;
    const res = await client.get(op, {
      page: '1',
      perPage: '500',
      returnType: 'JSON',
      'cond[HOUSE_MANAGE_NO::EQ]': id.houseManageNo,
      ...(id.pblancNo ? { 'cond[PBLANC_NO::EQ]': id.pblancNo } : {}),
    });
    const parsed = res.ok ? parseCompetition(res.value, op, id.houseManageNo, id.pblancNo) : res;
    if (!parsed.ok) {
      stats.failed += 1;
      fail({ ...parsed.error, message: `competition ${c.source_notice_id}: ${parsed.error.message}` });
      // 인증키가 이 API에 등록되지 않았으면 남은 공고도 모두 실패한다
      if (/인증키|SERVICE_KEY/i.test(parsed.error.message)) break;
      // 다른 오류는 시도만 적어 며칠 뒤 다시 묻는다 (같은 공고가 매 회차 자리를 차지하지 않게)
      await store.setCompetition({ source_notice_id: c.source_notice_id, op, ok: false });
      continue;
    }
    const w = await store.setCompetition({ source_notice_id: c.source_notice_id, op, ok: true, rows: parsed.value });
    if (!w.ok) {
      stats.failed += 1;
      fail({ ...w.error, message: `competition ${c.source_notice_id}: ${w.error.message}` });
    } else if (parsed.value.length) stats.read += 1;
    else stats.empty += 1;
  }
  return stats;
}
