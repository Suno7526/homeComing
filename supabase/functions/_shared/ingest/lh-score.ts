// LH 건설임대 당첨 합격점수 API (data.go.kr 15160376, 이용허락범위 제한 없음) → 집·주택형·대상별 모집 인원, 신청 수, 합격선.
// 국민임대·영구임대·행복주택·통합공공임대. 시도 하나를 최대 1년씩 묻는다.
//
// 한 주택형이 여러 줄로 온다: 계층별 우선공급 → 일반공급 → 예비자. 앞에서 떨어진 사람이 다음 줄에 다시 들어가므로 신청 수를 더하면 겹친다
// (2026년 표본: 일반+예비 쌍 76개 모두 예비 신청 = 일반 신청 − 일반 모집). 그래서 모집은 더하고 신청은 가장 큰 줄을 쓴다.
import type { ApiClient } from './client.ts';
import { cleanText } from './parse.ts';
import type { PdfStats } from './pipeline.ts';
import type { IngestError, Logger, Result } from './types.ts';

export interface LhScoreRow {
  pan_id: string;
  pan_nm: string;
  /** 모집공고일 */
  date: string;
  supply_type: string;
  complex: string;
  sigungu: string | null;
  area: number | null;
  /** 행복주택은 함께 뽑는 계층마다 한 줄 (모집·신청 수는 합친 값으로 같다) */
  target: string;
  supply: number;
  requests: number;
  /** "1순위 6점부터 당첨, 5점은 경쟁" · "미달". 추첨으로만 뽑는 행복주택은 null */
  cutoff: string | null;
  cutoff_rank: number | null;
  cutoff_score: number | null;
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => cleanText(String(v ?? '')) ?? '';
const int = (v: unknown) => (/^[\d,]+$/.test(str(v)) ? Number(str(v).replace(/,/g, '')) : 0);

const TARGETS: readonly [RegExp, string][] = [
  [/신혼|한부모/, '신혼부부'],
  [/청년|사초|사회초년/, '청년'],
  [/대학/, '대학생'],
  [/고령/, '고령자'],
  [/주거급여|\(주거\)/, '주거급여수급자'],
  [/산업단지|산단/, '산업단지근로자'],
];
const targetsIn = (text: string) => TARGETS.filter(([re]) => re.test(text)).map(([, t]) => t);

/** "29A" → 29, "45.3400" → 45.34. 평으로 적은 이름("15평")은 전용면적이 아니다 */
export function scoreArea(name: string): number | null {
  const m = /^0*(\d{2,3}(?:\.\d+)?)(?!\d)/.exec(name);
  if (!m || /^\d+\s*평/.test(name)) return null;
  const v = Number(m[1]);
  return v >= 10 && v <= 200 ? v : null;
}

/** 합격점수 글. 전입일자·나이처럼 한 사람을 가리킬 수 있는 값은 쓰지 않는다 */
export function parseCutoff(raw: unknown): Pick<LhScoreRow, 'cutoff' | 'cutoff_rank' | 'cutoff_score'> {
  const text = str(raw);
  const none = { cutoff: null, cutoff_rank: null, cutoff_score: null };
  if (!text) return none;
  if (/미달/.test(text)) return { ...none, cutoff: '미달' };
  const level = (part: string | undefined) => {
    const score = part ? /(\d{1,3})점/.exec(part)?.[1] : undefined;
    if (!part || score === undefined) return null;
    const rank = /(\d)순위/.exec(part)?.[1];
    const income = /소득\s*(\d{2,3})%/.exec(part)?.[1];
    return { rank: rank ? Number(rank) : null, score: Number(score), label: `${income ? `소득 ${income}% 이하 ` : ''}${rank ? `${rank}순위 ` : ''}${score}점` };
  };
  const win = level(/^([^(]*(?:\([^)]*\)[^(]*?)*)당첨/.exec(text)?.[1]);
  const tie = level(/\(([^()]*)경쟁\)/.exec(text)?.[1]);
  const last = tie ?? win;
  if (!last) return none;
  const cutoff = win && tie ? `${win.label}부터 당첨, ${tie.rank === win.rank ? `${tie.score}점` : tie.label}은 경쟁` : tie ? `${tie.label}에서 경쟁` : `${win!.label}까지 당첨`;
  return { cutoff, cutoff_rank: last.rank, cutoff_score: last.score };
}

/** 응답 → 줄. 목록 칸이 없으면 null (형식이 바뀜) */
export function parseLhScores(json: unknown): LhScoreRow[] | null {
  const block = Array.isArray(json) ? json.find((b): b is { dsList: Raw[] } => Array.isArray((b as { dsList?: unknown })?.dsList)) : undefined;
  if (!block) return null;
  const groups = new Map<string, Raw[]>();
  for (const r of block.dsList) {
    const key = [r.PAN_ID, r.SBD_LGO_NO, r.LTST_NM].map(str).join('|');
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  // 아직 접수 중이거나 집계 전인 공고는 모든 줄의 신청이 0이다
  const counted = new Set(block.dsList.filter((r) => int(r.RQPR_CNT) > 0).map((r) => str(r.PAN_ID)));
  const out: LhScoreRow[] = [];
  for (const list of groups.values()) {
    const first = list[0]!;
    const pan = str(first.PAN_ID);
    const date = /^(\d{4})(\d{2})(\d{2})$/.exec(str(first.RCR_PAN_DT));
    const complex = str(first.SBD_LGO_NM);
    if (!pan || !date || !complex || !counted.has(pan)) continue;
    const happy = /행복/.test(str(first.SPL_TP_NM));
    const general = list.find((r) => str(r.RQS_TP_NM) === '일반공급');
    const reserve = list.find((r) => str(r.RQS_TP_NM) === '예비자');
    // 국민·영구임대의 우선공급(장애인·국가유공자 등)은 따로 뽑는 특정 대상이라 뺀다. 행복주택 계층 줄은 신청이 있을 때만 (0이면 일반 줄에 합쳐 발표)
    const open = list.filter((r) => r === general || r === reserve || (happy && int(r.RQPR_CNT) > 0 && targetsIn(str(r.RQS_TP_NM)).length > 0));
    const supply = open.reduce((a, r) => a + int(r.SPL_RMNO), 0);
    if (!supply) continue;
    const name = str(first.LTST_NM);
    const named = happy ? [...new Set(list.flatMap((r) => targetsIn(`${str(r.GMY_STND_DESC)} ${str(r.RQS_TP_NM)}`)))] : [];
    const targets = named.length ? named : happy ? targetsIn(name) : [];
    const own = parseCutoff(reserve?.PWI_PNE_SCR_CTS);
    for (const target of targets.length ? targets : ['일반']) {
      out.push({
        pan_id: pan,
        pan_nm: str(first.PAN_NM),
        date: `${date[1]}-${date[2]}-${date[3]}`,
        supply_type: str(first.SPL_TP_NM),
        complex,
        sigungu: str(first.SGG_NM) || null,
        area: scoreArea(name),
        target,
        supply,
        requests: Math.max(...open.map((r) => int(r.RQPR_CNT))),
        // 예비자까지 뽑으면 예비 합격선이 마지막 선이다
        ...(own.cutoff ? own : parseCutoff(general?.PWI_PNE_SCR_CTS)),
      });
    }
  }
  return out;
}

export interface LhScoreStore {
  lhScoreCandidates(limit: number): Promise<Result<{ sido: string }[]>>;
  setLhScores(input: { sido: string; ok: boolean; rows?: LhScoreRow[] }): Promise<Result<string>>;
}

const ymd = (t: number) => new Date(t + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, '');
const DAY = 86_400_000;

/** 시도 몇 곳의 최근 2년 (한 번에 최대 1년이라 두 번) */
export async function runLhScores(
  client: Pick<ApiClient, 'get'>,
  store: LhScoreStore,
  log: Logger,
  opts: { limit?: number; deadline?: number; now?: Date; clock?: () => number } = {},
): Promise<PdfStats> {
  const stats: PdfStats = { candidates: 0, read: 0, failed: 0, errors: [] };
  const fail = (e: IngestError) => {
    if (stats.errors.length < 5) stats.errors.push(e);
    log({ level: 'warn', event: 'ingest_error', code: e.code, source: e.source, message: e.message });
  };
  const clock = opts.clock ?? Date.now;
  const now = (opts.now ?? new Date()).getTime();
  const cands = await store.lhScoreCandidates(opts.limit ?? 2);
  if (!cands.ok) {
    fail(cands.error);
    return stats;
  }
  stats.candidates = cands.value.length;
  for (const { sido } of cands.value) {
    if (opts.deadline !== undefined && clock() > opts.deadline) break;
    const mark = await store.setLhScores({ sido, ok: false });
    if (!mark.ok) {
      fail(mark.error);
      continue;
    }
    const rows: LhScoreRow[] = [];
    let error: IngestError | null = null;
    for (const [from, to] of [[now - 364 * DAY, now], [now - 729 * DAY, now - 365 * DAY]] as const) {
      const res = await client.get('lh_scores', { CNP_NM: sido, SRCH_BGNG_YMD: ymd(from), SRCH_END_YMD: ymd(to) });
      const parsed = res.ok ? parseLhScores(res.value) : null;
      if (!parsed) {
        error = res.ok ? { code: 'parse', source: 'lh_scores', message: `${sido}: 목록이 없다` } : res.error;
        break;
      }
      rows.push(...parsed);
    }
    const saved = error ? null : await store.setLhScores({ sido, ok: true, rows });
    if (saved && !saved.ok) error = saved.error;
    if (error) {
      stats.failed += 1;
      fail(error);
    } else stats.read += 1;
  }
  return stats;
}
