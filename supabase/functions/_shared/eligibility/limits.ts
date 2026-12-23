// 해마다 바뀌는 총자산·자동차 한도 (원). 공고문에서 읽은 값이 있으면 그 값이 우선한다.
// 근거: 마이홈포털 유형별 안내 "자산기준 (2026년도 적용기준)" (국민임대·행복주택·통합공공임대·매입임대), 2026-12-23 확인.
//   적용 시작: "자산기준은 '26.2.27. 입주자모집 공고문부터 적용".
//   매입·전세임대 계층별로 어느 유형의 자산 기준을 쓰는지는 같은 사이트 전세임대 안내의 순위 설명을 따른다.
// 해가 바뀌면 PERIODS에 새 줄을 더한다. 기간 밖 공고는 비워 둔다 (지난 금액으로 잘못 판정하지 않게).
export interface AssetLimit {
  asset: number;
  car: number;
}

const man = (v: number) => v * 10_000;

const PERIODS = [
  {
    from: '2026-02-27',
    /** 이 날부터는 쓰지 않는다. 새 금액은 보통 2월 말에 나온다 */
    until: '2027-02-27',
    limits: {
      /** 국민임대·통합공공임대, 행복주택 신혼부부·고령자 */
      national: { asset: man(34_500), car: man(4_542) },
      /** 영구임대 (매입·전세임대 2순위도 이 기준) */
      permanent: { asset: man(24_500), car: man(4_542) },
      /** 행복주택 청년 */
      happyYouth: { asset: man(25_100), car: man(4_542) },
      /** 행복주택 대학생: 자동차가 없어야 한다 */
      happyStudent: { asset: man(10_800), car: 0 },
    },
  },
] as const;

export type AssetKind = keyof (typeof PERIODS)[number]['limits'];

/** 공고일(YYYY-MM-DD)에 적용되는 한도. 공고일을 모르거나 표에 없는 해면 null */
export function assetLimitFor(kind: AssetKind | undefined, announceDate: string | null | undefined): AssetLimit | null {
  if (!kind || !announceDate) return null;
  return PERIODS.find((p) => announceDate >= p.from && announceDate < p.until)?.limits[kind] ?? null;
}
