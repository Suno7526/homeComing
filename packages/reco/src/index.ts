/**
 * 추천 패키지 (M4).
 * 순수 함수만 둔다: evaluateEligibility → scoreNotice → behaviorMultiplier → rankNotices.
 * 앱과 Supabase Edge Function이 같은 코드를 공유한다.
 */
export { behaviorMultiplier, behaviorReason, buildPreferences, noticeFeatures, type FeatureSource } from './behavior';
export { chanceTag, estimateChance, rateText, userKinds, type ChanceResult, type ChanceRow } from './chance';
export { evaluateEligibility, evaluateNotice, possibleAges, specialTarget } from './eligibility';
export { MEDIAN_INCOME, URBAN_WORKER_INCOME, medianIncome, monthlyManwon, urbanWorkerAmount, urbanWorkerIncome } from './income';
export { GROUP_LABEL, RECO_DISCLAIMER, rankNotices, type RankOptions } from './rank';
export { areaBucket, estimateOdds, liveDemand, type CutoffLine, type LiveDemand, type Odds, type OddsGroup, type OddsOptions, type OddsTip, type PastRow, type RankOdds } from './odds';
export { recoConfig, type RecoConfig } from './reco.config';
export { matchRegion, normalizeSido, parseRegion } from './region';
export { isClosed, scoreNotice } from './score';
export type * from './types';
export { activityTags, isStrongMatch, matchReasons, reasonTags, STRONG_MATCH_SCORE, type ReasonTag } from './tags';
