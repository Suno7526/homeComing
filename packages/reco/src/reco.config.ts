// 추천 설정값. A/B 테스트나 조정이 쉽도록 숫자는 모두 여기에 둔다.
import type { ScorePart, UserEventType } from './types';

export interface RecoConfig {
  eligibility: {
    minConfidence: number;
    incomeBrackets: readonly number[];
    assetBrackets: readonly number[];
    carBrackets: readonly number[];
  };
  score: {
    weights: Readonly<Record<ScorePart, number>>;
    neutral: number;
    regionSidoOnly: number;
    budgetZeroAt: number;
    areaZeroGap: number;
    urgentDays: number;
    soonDays: number;
    freshFullDays: number;
    freshZeroDays: number;
  };
  behavior: {
    coldStartEvents: number;
    maxAdjust: number;
    halfLifeDays: number;
    reasonMinSimilarity: number;
    eventWeights: Readonly<Record<UserEventType, number>>;
    priceBands: readonly number[];
    areaBands: readonly number[];
  };
}

export const recoConfig: RecoConfig = {
  eligibility: {
    /** 이보다 낮은 추출 확신도는 "미충족"을 "확인 필요"로 낮춘다 (잘못 뽑힌 조건으로 공고를 숨기지 않게) */
    minConfidence: 0.6,
    /** user_profiles.monthly_income_bracket 구간 상한(도시근로자 월평균소득 대비 %). 999는 150% 초과 */
    incomeBrackets: [50, 70, 100, 120, 150, 999],
    /** user_profiles.total_assets_bracket 구간 상한(만 원) */
    assetBrackets: [5_000, 10_000, 20_000, 25_400, 34_500, 50_000, 99_999_999],
    /** user_profiles.car_value_bracket 구간 상한(만 원) */
    carBrackets: [0, 1_000, 2_000, 3_708, 4_563, 99_999_999],
  },
  score: {
    /** 합이 100 */
    weights: { region: 30, type: 15, budget: 25, area: 10, urgency: 12, freshness: 8 },
    /** 사용자가 선호를 입력하지 않았거나 공고 값이 없을 때 주는 비율 */
    neutral: 0.5,
    /** 희망 시도만 맞을 때 비율 (시군구까지 맞으면 1) */
    regionSidoOnly: 0.6,
    /** 예산의 이 배수에서 예산 점수가 0이 된다 */
    budgetZeroAt: 1.5,
    /** 희망 면적 범위에서 이만큼(㎡) 벗어나면 면적 점수 0 */
    areaZeroGap: 20,
    /** 접수 시작까지 이 일수 안이면 임박 만점 */
    urgentDays: 7,
    /** 이 일수 안이면 임박 절반 */
    soonDays: 30,
    /** 공고 후 이 일수 안이면 신규 만점, freshZeroDays에서 0 */
    freshFullDays: 3,
    freshZeroDays: 30,
  },
  behavior: {
    /** 이벤트가 이보다 적으면 보정하지 않는다 (콜드스타트) */
    coldStartEvents: 20,
    /** 보정 강도: 점수에 최대 ±이 비율 */
    maxAdjust: 0.2,
    /** 이벤트 가중치가 반으로 주는 기간(일) */
    halfLifeDays: 30,
    /** 행동 사유("자주 본 지역이에요")를 붙이는 기준: 가장 많이 반응한 값 대비 이 비율 이상 */
    reasonMinSimilarity: 0.6,
    eventWeights: { view: 1, bookmark: 3, unbookmark: -2, dismiss: -3, push_open: 2, apply_click: 4, compare: 2 },
    /** 가격대(보증금·분양가, 원) 경계 */
    priceBands: [10_000_000, 30_000_000, 50_000_000, 100_000_000, 200_000_000, 400_000_000],
    /** 면적대(㎡) 경계 */
    areaBands: [30, 45, 60, 85],
  },
};
