// 유형별 법정 자격 기준 (기본값). 공고문에서 더 정확한 값을 읽으면 그 값이 우선한다.
// 근거: 공공주택 특별법 시행규칙 [시행 2026. 11. 13.] [국토교통부령 제1637호] 별표 3·4·5·5의2(각 개정 2026. 6. 22.), 제18조.
// 2026-12-20 국가법령정보센터 원문(별표 이미지)을 읽고 옮겼다. 연도마다 바뀌는 금액(소득 원 단위, 자산·자동차 한도)은 넣지 않는다.
// 매입임대·전세임대(국토교통부 업무처리지침)와 서울시 청년안심주택·장기안심주택(조례·운영기준)은 원문을 확인하지 않아 넣지 않았다.
import type { EligibilityRule, TargetGroup } from './types.ts';

export interface LawEntry {
  match: RegExp;
  ref: string;
  groups: Partial<Record<TargetGroup, EligibilityRule>>;
}

const urban = (pct: number) => ({ income_limit_pct: pct, income_basis: 'urban_worker' as const });
const median = (pct: number) => ({ income_limit_pct: pct, income_basis: 'median' as const });

export const LAW: readonly LawEntry[] = [
  {
    // 별표 5의2: 소득은 기준 중위소득 대비 (1인 170%, 2인 160%, 맞벌이 신혼 180%는 가산)
    match: /통합\s*공공\s*임대/,
    ref: '공공주택 특별법 시행규칙 별표 5의2',
    groups: {
      youth: { age_min: 18, age_max: 39, unmarried_required: true, homeless_required: true, ...median(150) },
      newlywed: { marriage_years_max: 7, homeless_required: true, ...median(150) },
      elderly: { age_min: 65, homeless_required: true, ...median(150) },
      general: { homeless_required: true, ...median(150) },
    },
  },
  {
    // 별표 5 제1호가목(일반형): 1인 120%, 2인 110%는 가산. 대학생은 본인+부모 소득
    match: /행복\s*주택/,
    ref: '공공주택 특별법 시행규칙 별표 5',
    groups: {
      student: { unmarried_required: true, homeless_required: true, ...urban(100) },
      youth: { age_min: 19, age_max: 39, unmarried_required: true, homeless_required: true, subscription_account_required: true, ...urban(100) },
      newlywed: { marriage_years_max: 7, homeless_required: true, subscription_account_required: true, ...urban(100) },
      elderly: { age_min: 65, homeless_required: true, ...urban(100) },
    },
  },
  {
    // 별표 4: 전용 50㎡ 미만 50%(남으면 70%), 50~60㎡ 70%, 60㎡ 초과 100%. 가장 흔한 70%를 기본으로 둔다
    match: /국민\s*임대/,
    ref: '공공주택 특별법 시행규칙 별표 4',
    groups: { general: { homeless_required: true, ...urban(70) } },
  },
  {
    // 별표 3: 1순위는 수급자·유공자 등(대부분 70%), 2순위 50%. 계층이 복잡해 무주택만 기본으로 둔다
    match: /영구\s*임대/,
    ref: '공공주택 특별법 시행규칙 별표 3',
    groups: { general: { homeless_required: true } },
  },
  {
    // 제18조: 85㎡ 이하는 별표 4(국민임대) 준용 + 사업자가 소득요건을 따로 정할 수 있다
    match: /장기\s*전세/,
    ref: '공공주택 특별법 시행규칙 제18조',
    groups: { general: { homeless_required: true } },
  },
];

export function lawFor(houseType: string | null, title: string): LawEntry | null {
  const text = `${houseType ?? ''} ${title}`;
  return LAW.find((e) => e.match.test(text)) ?? null;
}
