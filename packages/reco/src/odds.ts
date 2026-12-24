/**
 * 지난 회차 경쟁률 → 내 조건 당첨 확률과 확률을 높이는 방법 (docs/win-odds.md).
 * DB 함수 notice_past_results의 줄(집·평형·대상별 모집 인원과 신청 수)만 쓴다. 확률은 "신청자끼리 추첨했다면"의 어림값이고,
 * 순위·점수로 뽑는 유형은 method로 알려 화면이 그렇게 밝힌다.
 */
import { userKinds } from './chance';
import type { RecoProfile } from './types';

export interface PastRow {
  /** self 이 공고의 최종 결과 · live 접수 중 지금까지 · past 같은 시도·같은 유형의 지난 회차 */
  phase: 'self' | 'live' | 'past';
  source: string;
  round_title: string;
  result_date: string | null;
  program: string | null;
  /** 이 공고와 같은 시군구 */
  near: boolean;
  sigungu: string | null;
  complex_name: string | null;
  area: number | null;
  target: string;
  /** 모집 인원 (예비입주자를 나눠 발표하면 더한 값) */
  supply: number;
  requests: number;
  priority_supply: number | null;
  priority_requests: number | null;
  /** 이 공고와 같은 단지의 지난 결과 */
  same_home?: boolean;
  /** 합격선 문장 ("1순위 6점까지 당첨" · "미달"). 순위와 점수로 뽑고 기관이 발표한 것만 */
  cutoff?: string | null;
  cutoff_rank?: number | null;
  cutoff_score?: number | null;
  /** 순위별 신청 수 [1순위, 2순위, 3순위]. 나눠 발표한 표만 */
  rank_requests?: readonly number[] | null;
}

export interface RankOdds {
  rank: number;
  /** 0~100. 앞 순위가 먼저 뽑히고 남은 자리를 같은 순위끼리 나눴다면 */
  percent: number;
  requests: number;
}

export interface CutoffLine {
  label: string;
  detail: string | null;
  text: string;
  /** 신청이 모자라 모두 뽑힌 주택형 */
  short: boolean;
}

export interface OddsGroup {
  label: string;
  /** 집이면 시군구·면적 같은 보조 설명 */
  detail: string | null;
  supply: number;
  requests: number;
  rate: number;
}

export type OddsTip =
  | { kind: 'target'; best: string; other: string; times: number }
  | { kind: 'area' | 'region' | 'home'; groups: OddsGroup[]; times: number | null }
  | { kind: 'priority' };

export interface Odds {
  basis: 'self' | 'past';
  /** 고른 공급 대상 (청년·신혼부부·일반 …) */
  target: string;
  /** 사용자 조건으로 고른 대상인지 */
  personal: boolean;
  rate: number;
  /** 0~100. 신청자끼리 추첨했다면 뽑혔을 확률 */
  percent: number;
  supply: number;
  requests: number;
  rounds: { title: string; source: string; date: string | null }[];
  /** 지난 공고를 같은 시군구로 좁혔는지 */
  near: boolean;
  /** 이 공고와 같은 단지의 지난 결과만 모았는지 */
  sameHome: boolean;
  /** 집·평형별 가장 최근 합격선. 들어가기 쉬웠던 순 */
  cutoffs: CutoffLine[];
  /** 순위별 확률. 순위별 신청 수를 발표한 가장 최근 회차로 */
  ranks: RankOdds[];
  /** 순위별 확률이 나온 회차. 이 공고의 결과가 아니라 비슷한 지난 회차일 수 있다 */
  rankRound: { title: string; source: string } | null;
  /** lottery 추첨 · score 순위와 점수 · unknown */
  method: 'lottery' | 'score' | 'unknown';
  /** 유리한(경쟁률이 낮은) 순 */
  targets: OddsGroup[];
  areas: OddsGroup[];
  regions: OddsGroup[];
  homes: OddsGroup[];
  tips: OddsTip[];
}

export interface LiveDemand {
  supply: number;
  requests: number;
  rate: number;
  homes: OddsGroup[];
}

/** 같은 시군구만 보려면 지난 공고가 이만큼은 있어야 한다 (DB notice_chance와 같은 기준) */
const NEAR_ROUNDS = 3;
/** 모집이 이보다 적은 묶음은 우연이 커서 추천하지 않는다 */
const MIN_SUPPLY = 5;
/** 전체보다 이만큼은 유리해야 방법으로 알려 준다 */
const MIN_TIMES = 1.3;
const TOP = 3;

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (rows: readonly PastRow[], k: 'supply' | 'requests') => rows.reduce((a, r) => a + r[k], 0);

export function areaBucket(area: number | null): string | null {
  if (area === null) return null;
  if (area < 20) return '20㎡ 미만';
  if (area < 60) return `${Math.floor(area / 10) * 10}㎡대`;
  return area < 85 ? '60~84㎡' : '85㎡ 이상';
}

function groupBy(rows: readonly PastRow[], keyOf: (r: PastRow) => string | null, detailOf: (r: PastRow) => string | null = () => null): OddsGroup[] {
  const by = new Map<string, { label: string; detail: string | null; supply: number; requests: number }>();
  for (const r of rows) {
    const label = keyOf(r);
    if (label === null) continue;
    const detail = detailOf(r);
    const key = `${label}|${detail}`;
    const g = by.get(key) ?? { label, detail, supply: 0, requests: 0 };
    g.supply += r.supply;
    g.requests += r.requests;
    by.set(key, g);
  }
  return [...by.values()].map((g) => ({ ...g, rate: round2(g.requests / g.supply) })).sort((a, b) => a.rate - b.rate || b.supply - a.supply);
}

const homeDetail = (r: PastRow) => [r.sigungu, r.area === null ? null : `${Math.round(r.area * 10) / 10}㎡`].filter(Boolean).join(' · ') || null;

const homesOf = (rows: readonly PastRow[]) =>
  groupBy(
    rows,
    // 집 이름 없이 시군구 단위로 모집한 줄은 지역별에서 보여 준다
    (r) => r.complex_name,
    homeDetail,
  );

/** 집·평형마다 가장 최근 회차의 합격선 하나. 미달 → 낮은 순위까지 뽑힌 곳 → 낮은 점수까지 뽑힌 곳 순 */
function cutoffsOf(rows: readonly PastRow[]): CutoffLine[] {
  const latest = new Map<string, PastRow>();
  for (const r of rows) {
    if (!r.cutoff || !r.complex_name) continue;
    const key = `${r.complex_name}|${homeDetail(r)}`;
    if ((r.result_date ?? '') > (latest.get(key)?.result_date ?? '')) latest.set(key, r);
  }
  const ease = (r: PastRow) => (r.cutoff === '미달' ? -1000 : (r.cutoff_score ?? 0) - (r.cutoff_rank ?? 1) * 100);
  return [...latest.values()].sort((a, b) => ease(a) - ease(b)).map((r) => ({ label: r.complex_name!, detail: homeDetail(r), text: r.cutoff!, short: r.cutoff === '미달' }));
}

/** 집마다 앞 순위부터 자리를 채운다. 순위 안에서는 가점을 모르므로 똑같이 나눈다 */
function ranksOf(rows: readonly PastRow[]): Pick<Odds, 'ranks' | 'rankRound'> {
  const ranked = rows.filter((r) => r.rank_requests?.length);
  const last = [...ranked].sort((a, b) => (b.result_date ?? '').localeCompare(a.result_date ?? ''))[0];
  if (!last) return { ranks: [], rankRound: null };
  const out = last.rank_requests!.map((_, i) => ({ rank: i + 1, requests: 0, won: 0 }));
  for (const r of ranked) {
    if (roundKey(r) !== roundKey(last)) continue;
    let left = r.supply;
    for (const o of out) {
      const n = r.rank_requests![o.rank - 1] ?? 0;
      const won = Math.min(left, n);
      o.requests += n;
      o.won += won;
      left -= won;
    }
  }
  return {
    ranks: out.filter((o) => o.requests > 0).map((o) => ({ rank: o.rank, requests: o.requests, percent: Math.round((o.won / o.requests) * 1000) / 10 })),
    rankRound: { title: last.round_title, source: last.source },
  };
}

const roundKey = (r: PastRow) => `${r.source}|${r.round_title}|${r.result_date}`;

/** 회차별 경쟁률의 중앙값 (회차가 하나면 그 회차 경쟁률) */
function medianRate(rows: readonly PastRow[]): number {
  const by = new Map<string, PastRow[]>();
  for (const r of rows) by.set(roundKey(r), [...(by.get(roundKey(r)) ?? []), r]);
  const rates = [...by.values()].map((l) => sum(l, 'requests') / sum(l, 'supply')).sort((a, b) => a - b);
  const mid = (rates.length - 1) / 2;
  return round2((rates[Math.floor(mid)]! + rates[Math.ceil(mid)]!) / 2);
}

function methodOf(rows: readonly PastRow[]): Odds['method'] {
  const program = rows[0]?.program ?? '';
  if (program.startsWith('행복주택')) return 'lottery';
  return /^매입임대|^장기전세|^국민임대|^영구임대/.test(program) ? 'score' : 'unknown';
}

const timesOf = (overall: number, best: OddsGroup) => (best.rate >= 0.1 ? Math.round((overall / best.rate) * 10) / 10 : null);

export interface OddsOptions {
  /** 이 공고의 시군구를 아는지. 알면 이 공고에 없는 지역·집은 권하지 않는다 */
  areasKnown?: boolean;
  /** 이 공고 주택형의 전용면적. 있으면 없는 평형은 권하지 않는다 */
  typeAreas?: readonly number[];
  /** 이 공고의 출처. 기관마다 다른 선정 규칙은 그 기관 공고에서만 말한다 */
  noticeSource?: string;
}

export function estimateOdds(
  all: readonly PastRow[],
  profile: Pick<RecoProfile, 'birth_year' | 'marital_status' | 'marriage_years'> | null,
  now: Date,
  { areasKnown = false, typeAreas = [], noticeSource }: OddsOptions = {},
): Odds | null {
  const usable = all.filter((r) => r.supply > 0);
  const self = usable.filter((r) => r.phase === 'self');
  const past = usable.filter((r) => r.phase === 'past');
  const near = past.filter((r) => r.near);
  // 같은 단지가 다시 나왔으면 그 단지의 지난 결과가 가장 비슷하다
  const home = past.filter((r) => r.same_home);
  const sameHome = self.length === 0 && home.length > 0;
  const nearOnly = self.length === 0 && !sameHome && new Set(near.map(roundKey)).size >= NEAR_ROUNDS;
  const rows = self.length ? self : sameHome ? home : nearOnly ? near : past;
  if (!rows.length) return null;

  const byTarget = new Map<string, PastRow[]>();
  for (const r of rows) byTarget.set(r.target, [...(byTarget.get(r.target) ?? []), r]);
  const targets = [...byTarget].map(([label, l]) => ({ label, detail: null, supply: sum(l, 'supply'), requests: sum(l, 'requests'), rate: medianRate(l) })).sort((a, b) => a.rate - b.rate);
  // 넣을 수 있는 대상이 여럿이면 가장 유리한 쪽
  const kinds = userKinds(profile, now);
  const mine = targets.filter((t) => kinds.includes(t.label));
  const picked = mine[0] ?? targets.find((t) => t.label === '일반') ?? [...targets].sort((a, b) => b.supply - a.supply)[0]!;
  const pool = byTarget.get(picked.label)!;
  const { rate } = picked;
  const areas = groupBy(pool, (r) => areaBucket(r.area));
  const regions = groupBy(pool, (r) => r.sigungu);
  const homes = homesOf(pool);

  const tips: OddsTip[] = [];
  const worst = mine[mine.length - 1];
  if (worst && worst !== picked && picked.rate > 0 && worst.rate / picked.rate >= MIN_TIMES) {
    tips.push({ kind: 'target', best: picked.label, other: worst.label, times: Math.round((worst.rate / picked.rate) * 10) / 10 });
  }
  // 이 공고에서 고를 수 있는 것만 권한다
  const here = areasKnown ? pool.filter((r) => r.near) : pool;
  const buckets = new Set(typeAreas.map(areaBucket));
  const levers = [
    ['region', groupBy(here, (r) => r.sigungu), regions.length],
    ['area', buckets.size ? areas.filter((g) => buckets.has(g.label)) : areas, areas.length],
    ['home', homesOf(here), homes.length],
  ] as const;
  for (const [kind, groups, choices] of levers) {
    // 전체가 미달이면 어디에 넣어도 비슷해서 권할 것이 없다
    if (choices < 2 || rate <= 1) continue;
    const list = groups
      .filter((g, i) => g.supply >= MIN_SUPPLY && g.rate * MIN_TIMES <= rate && groups.findIndex((x) => x.label === g.label) === i)
      .slice(0, kind === 'area' ? 1 : TOP);
    if (list.length) tips.push({ kind, groups: list, times: timesOf(rate, list[0]!) });
  }
  // SH 행복주택: 우선공급에서 떨어지면 일반공급에서 함께 다시 추첨한다 (SH 접수 결과 안내문)
  if (noticeSource === 'sh' && pool.some((r) => r.source === 'sh' && r.program === '행복주택' && (r.priority_supply ?? 0) > 0)) tips.push({ kind: 'priority' });

  const rounds = new Map(pool.map((r) => [roundKey(r), { title: r.round_title, source: r.source, date: r.result_date }]));
  return {
    basis: self.length ? 'self' : 'past',
    target: picked.label,
    personal: mine.length > 0,
    rate,
    percent: rate <= 1 ? 100 : Math.round((1000 / rate)) / 10,
    supply: picked.supply,
    requests: picked.requests,
    rounds: [...rounds.values()].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')),
    near: nearOnly,
    sameHome,
    cutoffs: cutoffsOf(pool),
    // 순위를 나눠 발표하는 기관이 드물어, 이 묶음에 없으면 같은 유형의 다른 지난 회차에서 찾는다
    ...ranksOf(pool.some((r) => r.rank_requests?.length) ? pool : usable.filter((r) => r.target === picked.label)),
    method: methodOf(pool),
    targets,
    areas,
    regions,
    homes,
    // 접수가 끝난 공고에는 방법을 권하지 않는다
    tips: self.length ? [] : tips,
  };
}

/** 접수 중 지금까지의 신청 현황. 아직 아무도 신청하지 않았으면 null */
export function liveDemand(all: readonly PastRow[]): LiveDemand | null {
  const rows = all.filter((r) => r.phase === 'live' && r.supply > 0);
  const supply = sum(rows, 'supply');
  const requests = sum(rows, 'requests');
  if (!requests) return null;
  const homes = homesOf(rows);
  return { supply, requests, rate: round2(requests / supply), homes: homes.length ? homes : groupBy(rows, (r) => r.sigungu) };
}
