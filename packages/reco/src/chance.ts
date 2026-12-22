/**
 * 당첨 가능성 (핵심 원칙 1). DB 함수 notice_chance가 준 경쟁률 묶음에서 사용자에게 맞는 공급유형을 골라 단계로 바꾼다.
 * - self: 이 공고의 실제 접수 결과 / sigungu·sido: 같은 지역 비슷한 지난 공고(2년)의 공고별 경쟁률 중앙값
 * - 추첨처럼 보고 "대략 n명 중 1명"으로 말한다. 가점제·순차제(공공분양 납입 횟수)는 실제와 다를 수 있다 → 화면에 참고용 문구
 */
import type { RecoProfile } from './types';

export interface ChanceRow {
  basis: 'self' | 'sigungu' | 'sido';
  area_label: string | null;
  kind: string;
  notices: number;
  supply: number;
  requests: number;
  median_rate: number | null;
  min_rate: number | null;
  max_rate: number | null;
  from_date: string | null;
  to_date: string | null;
}

export type ChanceLevel = 'high' | 'medium' | 'low' | 'very_low';

export interface ChanceResult {
  level: ChanceLevel;
  /** 고른 공급유형 (청년 · 신혼부부 · 고령자 · 일반 …) */
  kind: string;
  /** 사용자 조건으로 고른 유형이면 true, 조건을 몰라 대표 유형을 보였으면 false */
  personal: boolean;
  /** 공급 1세대당 신청 수 */
  rate: number;
  /** 대략 n명 중 1명 (1.5:1 미만이면 null — 거의 다 당첨되는 수준) */
  oneIn: number | null;
  basis: ChanceRow['basis'];
  areaLabel: string | null;
  /** 비교한 지난 공고 수 (self면 1) */
  notices: number;
  minRate: number | null;
  maxRate: number | null;
  fromDate: string | null;
  toDate: string | null;
  /** 다른 공급유형 경쟁률 (공급이 많은 순) */
  others: { kind: string; rate: number }[];
}

export const CHANCE_LABEL: Record<ChanceLevel, string> = {
  high: '높아요',
  medium: '보통이에요',
  low: '낮아요',
  very_low: '매우 낮아요',
};

/** 경쟁률 → 단계. 1.5:1 미만(미달 포함)이면 높음, 4:1까지 보통, 10:1까지 낮음 */
export function chanceLevel(rate: number): ChanceLevel {
  if (rate < 1.5) return 'high';
  if (rate <= 4) return 'medium';
  if (rate <= 10) return 'low';
  return 'very_low';
}

/** 사용자가 넣을 수 있는 공급유형, 유리한 순서. 조건을 모르면 빈 배열 */
export function userKinds(p: Pick<RecoProfile, 'birth_year' | 'marital_status' | 'marriage_years'> | null, now: Date): string[] {
  if (!p) return [];
  const kinds: string[] = [];
  if (p.marital_status === 'married' && p.marriage_years !== null && p.marriage_years <= 7) kinds.push('신혼부부');
  const age = p.birth_year ? now.getFullYear() - p.birth_year : null;
  if (age !== null && age >= 19 && age <= 39) kinds.push('청년');
  if (age !== null && age >= 65) kinds.push('고령자');
  return kinds;
}

function rateOf(r: ChanceRow): number | null {
  if (r.basis === 'self') return r.supply > 0 ? Math.round((r.requests / r.supply) * 100) / 100 : null;
  return r.median_rate;
}

export function estimateChance(
  rows: readonly ChanceRow[],
  profile: Pick<RecoProfile, 'birth_year' | 'marital_status' | 'marriage_years'> | null,
  now: Date,
): ChanceResult | null {
  const usable = rows.filter((r) => r.supply > 0 && rateOf(r) !== null);
  if (!usable.length) return null;
  const byKind = (k: string) => usable.find((r) => r.kind === k);
  const personalRow = userKinds(profile, now)
    .map(byKind)
    .find((r): r is ChanceRow => !!r);
  // 조건을 모르거나 맞는 유형이 없으면 일반공급, 그것도 없으면 공급이 가장 많은 유형
  const row = personalRow ?? byKind('일반') ?? [...usable].sort((a, b) => b.supply - a.supply)[0]!;
  const rate = rateOf(row)!;
  return {
    level: chanceLevel(rate),
    kind: row.kind,
    personal: !!personalRow,
    rate,
    oneIn: rate >= 1.5 ? Math.round(rate) : null,
    basis: row.basis,
    areaLabel: row.area_label,
    notices: row.notices,
    minRate: row.basis === 'self' ? null : row.min_rate,
    maxRate: row.basis === 'self' ? null : row.max_rate,
    fromDate: row.from_date,
    toDate: row.to_date,
    others: usable
      .filter((r) => r !== row)
      .sort((a, b) => b.supply - a.supply)
      .map((r) => ({ kind: r.kind, rate: rateOf(r)! })),
  };
}

/** 카드에 붙일 짧은 말. 높을 때만 강조(status), 나머지는 조용하게. 지난 공고로 어림한 값이면 그렇게 밝힌다 */
export function chanceTag(r: ChanceResult): { label: string; kind: 'status' | 'fit' } {
  if (r.oneIn === null) return { label: `당첨 가능성 ${CHANCE_LABEL.high}`, kind: 'status' };
  const odds = `${r.oneIn.toLocaleString('ko-KR')}명 중 1명 당첨`;
  return { label: r.basis === 'self' ? `약 ${odds}` : `지난 공고 약 ${odds}`, kind: 'fit' };
}
