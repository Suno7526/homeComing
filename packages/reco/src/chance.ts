/**
 * 목록 카드의 지난 회차 경쟁률 (핵심 원칙 1). DB 함수 notice_chance가 준 경쟁률 묶음에서 사용자에게 맞는 공급유형을 고른다.
 * - self: 이 공고의 실제 접수 결과 / sigungu·sido: 같은 지역 비슷한 지난 공고(2년)의 공고별 경쟁률 중앙값
 * 상세의 확률·방법은 odds.ts.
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

export interface ChanceResult {
  /** 고른 공급유형 (청년 · 신혼부부 · 고령자 · 일반 …) */
  kind: string;
  /** 사용자 조건으로 고른 유형이면 true, 조건을 몰라 대표 유형을 보였으면 false */
  personal: boolean;
  /** 공급 1세대당 신청 수 */
  rate: number;
  basis: ChanceRow['basis'];
}

/** 9.3:1, 72:1 */
export function rateText(rate: number): string {
  return `${(rate < 10 ? Math.round(rate * 10) / 10 : Math.round(rate)).toLocaleString('ko-KR')}:1`;
}

/** 사용자가 넣을 수 있는 공급유형. 청년은 미혼만(예비신혼은 청년·신혼부부 둘 다). 조건을 모르면 빈 배열 */
export function userKinds(p: Pick<RecoProfile, 'birth_year' | 'marital_status' | 'marriage_years'> | null, now: Date): string[] {
  if (!p) return [];
  const kinds: string[] = [];
  if (p.marital_status === 'engaged' || (p.marital_status === 'married' && p.marriage_years !== null && p.marriage_years <= 7)) kinds.push('신혼부부');
  const age = p.birth_year ? now.getFullYear() - p.birth_year : null;
  if (age !== null && age >= 19 && age <= 39 && p.marital_status !== 'married') kinds.push('청년');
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
  // 넣을 수 있는 유형이 여럿이면 가장 유리한 쪽. 조건을 모르거나 맞는 유형이 없으면 일반공급, 그것도 없으면 공급이 가장 많은 유형
  const kinds = userKinds(profile, now);
  const mine = usable.filter((r) => kinds.includes(r.kind)).sort((a, b) => rateOf(a)! - rateOf(b)!)[0];
  const row = mine ?? usable.find((r) => r.kind === '일반') ?? [...usable].sort((a, b) => b.supply - a.supply)[0]!;
  return { kind: row.kind, personal: !!mine, rate: rateOf(row)!, basis: row.basis };
}

/** 카드에 붙일 짧은 말. 모집보다 신청이 적었을 때만 강조(status), 나머지는 조용하게 */
export function chanceTag(r: ChanceResult): { label: string; kind: 'status' | 'fit' } {
  const when = r.basis === 'self' ? '' : '지난 ';
  return r.rate < 1 ? { label: `${when}${when ? '회차 ' : ''}미달`, kind: 'status' } : { label: `${when}경쟁률 ${rateText(r.rate)}`, kind: 'fit' };
}
