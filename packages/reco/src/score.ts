// 콘텐츠 점수 0~100: 희망 지역·유형, 예산, 면적, 마감 임박도, 신규성. 가중치는 reco.config.ts.
import { recoConfig, type RecoConfig } from './reco.config';
import { matchRegion, parseRegion } from './region';
import type { RecoNotice, RecoProfile, ScorePart, ScoreResult } from './types';

type Config = RecoConfig['score'];
const DAY = 86_400_000;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** KST 달력 날짜 번호 (D-day 계산용) */
function kstDay(d: Date): number {
  return Math.floor((d.getTime() + 9 * 3_600_000) / DAY);
}

function regionFit(profile: RecoProfile, n: RecoNotice, c: Config): { fit: number; label: string | null } {
  const wants = profile.preferred_regions.map(parseRegion).filter((r) => r !== null);
  if (wants.length === 0 || !n.region_sido) return { fit: c.neutral, label: null };
  // 공고 시군구가 비어 있으면 단지 시군구들 중 하나라도 맞으면 된다
  const places = n.region_sigungu ? [n.region_sigungu] : n.region_areas?.length ? [...n.region_areas] : [null];
  const pairs = wants.flatMap((w) => places.map((p) => ({ p, m: matchRegion(w, { sido: n.region_sido, sigungu: p }) })));
  const matches = pairs.map((x) => x.m);
  if (matches.includes('sigungu')) return { fit: 1, label: pairs.find((x) => x.m === 'sigungu')?.p ?? n.region_sido };
  if (matches.includes('sido') || matches.includes('unknown')) return { fit: c.regionSidoOnly, label: null };
  return { fit: 0, label: null };
}

function typeFit(profile: RecoProfile, n: RecoNotice, c: Config): number {
  if (profile.preferred_types.length === 0) return c.neutral;
  const name = n.house_type?.replace(/\s+/g, '') ?? '';
  const hit = profile.preferred_types.some((t) => t === n.category || (name.length > 0 && name.includes(t.replace(/\s+/g, ''))));
  return hit ? 1 : 0;
}

/** 값이 예산 이하면 1, 예산 × budgetZeroAt 이상이면 0, 사이는 직선 */
function underBudget(value: number, max: number, c: Config): number {
  if (max <= 0) return value <= 0 ? 1 : 0;
  return clamp01(1 - (value / max - 1) / (c.budgetZeroAt - 1));
}

/** 예산에 가장 가까운 방 하나의 맞는 정도. 짝이 카드의 최저 금액을 다 담지 못하면 쓰지 않는다 */
function pairFit(profile: RecoProfile, n: RecoNotice, c: Config): number | null {
  const { budget_deposit_max: deposit, budget_rent_max: rent } = profile;
  if (deposit === null || rent === null || !n.price_pairs?.length) return null;
  const lowest = (i: 0 | 1) => Math.min(...n.price_pairs!.map((p) => p[i]));
  if (lowest(0) !== n.price_deposit_min || lowest(1) !== n.price_rent_min) return null;
  return Math.max(...n.price_pairs.map(([d, r]) => Math.min(underBudget(d, deposit, c), underBudget(r, rent, c))));
}

function budgetFit(profile: RecoProfile, n: RecoNotice, c: Config): number | null {
  const pair = n.category === 'rent' ? pairFit(profile, n, c) : null;
  if (pair !== null) return pair;
  const fits: number[] = [];
  if (n.category === 'sale') {
    if (n.price_sale_min !== null && profile.budget_deposit_max !== null) fits.push(underBudget(n.price_sale_min, profile.budget_deposit_max, c));
  } else {
    if (n.price_deposit_min !== null && profile.budget_deposit_max !== null) fits.push(underBudget(n.price_deposit_min, profile.budget_deposit_max, c));
    if (n.price_rent_min !== null && profile.budget_rent_max !== null) fits.push(underBudget(n.price_rent_min, profile.budget_rent_max, c));
  }
  return fits.length ? Math.min(...fits) : null;
}

function areaFit(profile: RecoProfile, n: RecoNotice, c: Config): number | null {
  if (profile.area_min === null && profile.area_max === null) return null;
  const lo = n.area_min ?? n.area_max;
  const hi = n.area_max ?? n.area_min;
  if (lo === null || hi === null) return null;
  const wantLo = profile.area_min ?? 0;
  const wantHi = profile.area_max ?? Number.POSITIVE_INFINITY;
  const gap = hi < wantLo ? wantLo - hi : lo > wantHi ? lo - wantHi : 0;
  return clamp01(1 - gap / c.areaZeroGap);
}

/** 접수가 끝났는지 (마감 시각이 지났을 때만. 마감을 모르면 끝나지 않은 것으로 본다) */
export function isClosed(n: RecoNotice, now: Date): boolean {
  return n.subscription_ends_at !== null && new Date(n.subscription_ends_at).getTime() < now.getTime();
}

function urgency(n: RecoNotice, now: Date, c: Config): { fit: number; label: string | null } {
  if (!n.subscription_starts_at || isClosed(n, now)) return { fit: 0, label: null };
  const start = new Date(n.subscription_starts_at);
  if (start.getTime() <= now.getTime()) return { fit: 1, label: '지금 접수 중' };
  const days = (start.getTime() - now.getTime()) / DAY;
  const dday = kstDay(start) - kstDay(now);
  const label = dday === 0 ? '오늘 접수 시작' : `${dday}일 뒤 접수 시작`;
  if (days <= c.urgentDays) return { fit: 1, label };
  if (days <= c.soonDays) return { fit: 0.5, label };
  return { fit: 0, label: null };
}

function freshness(n: RecoNotice, now: Date, c: Config): number {
  if (!n.announce_date) return 0;
  const days = kstDay(now) - kstDay(new Date(`${n.announce_date}T00:00:00+09:00`));
  if (days <= c.freshFullDays) return 1;
  return clamp01(1 - (days - c.freshFullDays) / (c.freshZeroDays - c.freshFullDays));
}

export function scoreNotice(profile: RecoProfile, n: RecoNotice, now: Date, c: Config = recoConfig.score): ScoreResult {
  const w = c.weights;
  const region = regionFit(profile, n, c);
  const budget = budgetFit(profile, n, c);
  const area = areaFit(profile, n, c);
  const urg = urgency(n, now, c);
  const fresh = freshness(n, now, c);
  const parts: Record<ScorePart, number> = {
    region: w.region * region.fit,
    type: w.type * typeFit(profile, n, c),
    budget: w.budget * (budget ?? c.neutral),
    area: w.area * (area ?? c.neutral),
    urgency: w.urgency * urg.fit,
    freshness: w.freshness * fresh,
  };
  const explanations: string[] = [];
  if (region.label) explanations.push(`희망 지역(${region.label})`);
  if (profile.preferred_types.length > 0 && parts.type === w.type) explanations.push(`희망 유형(${n.house_type ?? (n.category === 'sale' ? '분양' : '임대')})`);
  if (budget === 1) explanations.push('예산 안');
  if (area === 1) explanations.push('희망 면적');
  if (urg.label) explanations.push(urg.label);
  if (fresh === 1) explanations.push('새 공고');
  const sum = Object.values(parts).reduce((a, b) => a + b, 0);
  return { score: Math.round(Math.min(100, Math.max(0, sum))), parts, mismatch: region.fit === 0 || (budget !== null && budget < 1), explanations };
}
