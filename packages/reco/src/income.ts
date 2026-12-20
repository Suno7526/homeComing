// 소득 기준표 (원/월). 프로필에는 % 구간만 저장하고, 화면에 금액을 보여 주거나 기준 중위소득과 비교할 때 쓴다.
//
// 도시근로자 가구원수별 가구당 월평균소득 100%: 마이홈포털 국민임대 안내 "소득기준 (2026년도 적용기준)" 표 (2026-12-20 확인).
//   표의 1인(120%)·2인(110%) 칸은 가산 비율로 나눠 100%로 되돌렸다: 1인 4,576,036 ÷ 1.2, 2인 6,452,897 ÷ 1.1.
// 기준 중위소득: 보건복지부 "연도별 기준중위소득" 표 (2026-12-20 확인). 해마다 1월 1일부터 적용한다.
// 8인 이상은 공고마다 계산법이 달라 7인 값을 쓴다 (실제 한도보다 낮게 보여 조건을 넉넉히 보지 않는다).
// 해마다 표를 새로 받아 고친다 (docs/eligibility.md).

export const URBAN_WORKER_INCOME = {
  /** 이 표를 적용하는 해 */
  appliesYear: 2026,
  source: '마이홈포털 소득기준 (2026년도 적용기준)',
  /** 1인~7인, 100% */
  byHousehold: [3_813_363, 5_866_270, 8_168_429, 8_802_202, 9_326_985, 9_906_263, 10_485_541],
} as const;

export const MEDIAN_INCOME: Readonly<Record<number, readonly number[]>> = {
  2026: [2_564_238, 4_199_292, 5_359_036, 6_494_738, 7_556_719, 8_555_952, 9_515_150],
  2027: [2_736_042, 4_480_645, 5_718_091, 6_929_885, 8_063_019, 9_129_201, 10_152_665],
};

const pick = (table: readonly number[], householdSize: number): number => {
  const i = Math.min(Math.max(Math.round(householdSize), 1), table.length) - 1;
  return table[i] as number;
};

/** 도시근로자 월평균소득 100% (원/월) */
export function urbanWorkerIncome(householdSize: number): number {
  return pick(URBAN_WORKER_INCOME.byHousehold, householdSize);
}

/** 기준 중위소득 (원/월). 표에 없는 해는 가장 가까운 해의 값 */
export function medianIncome(householdSize: number, year: number): number {
  const years = Object.keys(MEDIAN_INCOME).map(Number).sort((a, b) => a - b);
  const y = years.reduce((best, cur) => (Math.abs(cur - year) < Math.abs(best - year) ? cur : best), years[0] as number);
  return pick(MEDIAN_INCOME[y] as readonly number[], householdSize);
}

/** 도시근로자 월평균소득 pct% (원/월, 원 단위 반올림) */
export function urbanWorkerAmount(pct: number, householdSize: number): number {
  return Math.round((urbanWorkerIncome(householdSize) * pct) / 100);
}

/** "월 381만 원": 만 원 아래는 버린다 (한도를 넘겨 보이지 않게) */
export function monthlyManwon(won: number): string {
  return `월 ${Math.floor(won / 10_000).toLocaleString('ko-KR')}만 원`;
}
