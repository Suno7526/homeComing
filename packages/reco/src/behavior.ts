// 행동 기반 보정: user_events로 차원별(지역·유형·가격대·면적대) 지수 감쇠 가중 빈도를 만들고,
// 공고가 그 선호와 얼마나 닮았는지(-1~1)에 따라 점수를 최대 ±maxAdjust 보정한다. 콜드스타트에는 보정하지 않는다.
// dismiss는 음수 가중치라 dismiss한 공고와 닮은 공고는 감점된다.
import { recoConfig, type RecoConfig } from './reco.config';
import type { FeatureDim, PreferenceVector, RecoEvent, RecoNotice } from './types';

type Config = RecoConfig['behavior'];
const DIMS: FeatureDim[] = ['region', 'type', 'price', 'area'];

function band(value: number, bounds: readonly number[]): number {
  return bounds.filter((b) => value >= b).length;
}

export function noticeFeatures(n: RecoNotice, c: Config = recoConfig.behavior): Partial<Record<FeatureDim, string>> {
  const out: Partial<Record<FeatureDim, string>> = {};
  if (n.region_sido) out.region = n.region_sigungu ? `${n.region_sido} ${n.region_sigungu}` : n.region_sido;
  out.type = n.house_type ?? n.category;
  const price = n.category === 'sale' ? n.price_sale_min : n.price_deposit_min;
  if (price !== null) out.price = `p${band(price, c.priceBands)}`;
  if (n.area_min !== null) out.area = `a${band(n.area_min, c.areaBands)}`;
  return out;
}

export function buildPreferences(
  events: readonly RecoEvent[],
  notices: ReadonlyMap<string, RecoNotice>,
  now: Date,
  c: Config = recoConfig.behavior,
): PreferenceVector {
  const dims: PreferenceVector['dims'] = { region: {}, type: {}, price: {}, area: {} };
  for (const e of events) {
    const n = notices.get(e.notice_id);
    if (!n) continue;
    const ageDays = Math.max(0, (now.getTime() - new Date(e.created_at).getTime()) / 86_400_000);
    const w = c.eventWeights[e.type] * Math.pow(0.5, ageDays / c.halfLifeDays);
    const f = noticeFeatures(n, c);
    for (const d of DIMS) {
      const key = f[d];
      if (key !== undefined) dims[d][key] = (dims[d][key] ?? 0) + w;
    }
  }
  return { eventCount: events.length, dims };
}

/** 1 ± maxAdjust 사이의 배수. 선호가 없거나 이벤트가 적으면 1 */
export function behaviorMultiplier(prefs: PreferenceVector | null, n: RecoNotice, c: Config = recoConfig.behavior): number {
  if (!prefs || prefs.eventCount < c.coldStartEvents) return 1;
  const f = noticeFeatures(n, c);
  const sims: number[] = [];
  for (const d of DIMS) {
    const key = f[d];
    const values = Object.values(prefs.dims[d]);
    if (key === undefined || values.length === 0) continue;
    const maxAbs = Math.max(...values.map(Math.abs));
    if (maxAbs === 0) continue;
    sims.push((prefs.dims[d][key] ?? 0) / maxAbs);
  }
  if (sims.length === 0) return 1;
  const sim = Math.min(1, Math.max(-1, sims.reduce((a, b) => a + b, 0) / sims.length));
  return 1 + c.maxAdjust * sim;
}
