// 유형별 법정 자격 기준 (기본값). 공고문에서 더 정확한 값을 읽으면 그 값이 우선한다.
// 근거: 공공주택 특별법 시행규칙 [시행 2026. 11. 13.] [국토교통부령 제1637호] 별표 3·4·5·5의2(각 개정 2026. 6. 22.), 제18조.
// 2026-12-20 국가법령정보센터 원문(별표 이미지)을 읽고 옮겼다. 연도마다 바뀌는 금액(소득 원 단위, 자산·자동차 한도)은 넣지 않는다.
// 매입임대: 기존주택등 매입임대주택 업무처리지침 [시행 2026. 12. 8.] [국토교통부훈령 제2024호] 제3조·제9조~제14조.
// 전세임대: 기존주택 전세임대 업무처리지침 [시행 2026. 12. 8.] [국토교통부훈령 제2025호] 제2조·제7조~제7조의4.
// 안심주택: 서울특별시 안심주택 공급 지원에 관한 조례 [시행 2026. 1. 5.] [조례 제9960호] 제2조·제17조. 소득·자산은 시장이 따로 정해(운영기준) 넣지 않는다.
// 셋 다 2026-12-20 국가법령정보센터 원문을 읽고 옮겼다. 장기안심주택(전세보증금 지원)은 다른 제도라 넣지 않았다.
// 순위가 여럿이면 일반 신청자가 들어갈 수 있는 가장 넓은 소득 기준을 쓴다 (좁은 기준으로 맞는 공고를 빼지 않게).
import type { EligibilityRule, TargetGroup } from './types.ts';

export interface LawEntry {
  match: RegExp;
  ref: string;
  groups: Partial<Record<TargetGroup, EligibilityRule>>;
  /**
   * 제목·본문에서 계층을 못 찾았을 때 쓸 계층. 없으면 groups의 모든 계층.
   * 매입임대·전세임대·안심주택은 계층마다 사업이 따로라, 계층 표시가 없는 공고는 일반 공급으로 본다.
   */
  fallback?: TargetGroup[];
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
  {
    // 자립준비청년·보호종료아동 우선 공급 (매입 제10조⑤, 전세 제7조의3①1호나목): 소득 기준 없이 무주택만, 나이 제한도 없다
    match: /자립\s*준비\s*청년|보호\s*종료/,
    ref: '기존주택등 매입임대주택 업무처리지침 제10조⑤ · 기존주택 전세임대 업무처리지침 제7조의3',
    groups: { youth: { homeless_required: true } },
  },
  {
    // 신혼·신생아 Ⅱ(제12조): 130%(맞벌이 200%). Ⅰ보다 먼저 맞춘다
    match: /매입\s*임대\s*(Ⅱ|II)/,
    ref: '기존주택등 매입임대주택 업무처리지침 제12조',
    groups: { newlywed: { marriage_years_max: 7, homeless_required: true, ...urban(130) } },
  },
  {
    // 신혼·신생아 Ⅰ(제11조): 70%(맞벌이 90%)
    match: /매입\s*임대\s*(Ⅰ|I(?!I))/,
    ref: '기존주택등 매입임대주택 업무처리지침 제11조',
    groups: { newlywed: { marriage_years_max: 7, homeless_required: true, ...urban(70) } },
  },
  {
    // 제3조: 청년 19~39세(대학생·취업준비생 포함), 신혼 7년, 고령자 65세.
    // 청년(제10조): 미혼 무주택, 2순위 본인+부모 100%·3순위 본인 100%.
    // 신혼(제11·12조): Ⅰ 70%·Ⅱ 130% — 어느 쪽인지 모르면 넓은 130%.
    // 일반·고령자(제9·14조): 1순위 수급자 등, 2순위 50% — 영구임대처럼 무주택만 둔다
    match: /매입\s*임대/,
    ref: '기존주택등 매입임대주택 업무처리지침 제3조·제9조~제14조',
    fallback: ['general'],
    groups: {
      youth: { age_min: 19, age_max: 39, unmarried_required: true, homeless_required: true, ...urban(100) },
      newlywed: { marriage_years_max: 7, homeless_required: true, ...urban(130) },
      elderly: { age_min: 65, homeless_required: true },
      general: { homeless_required: true },
    },
  },
  {
    // 제2조: 청년 19~39세, 신혼 7년. 청년(제7조의3): 미혼 무주택, 2·3순위 100%.
    // 신혼·신생아(제7조의4): Ⅰ 70%·Ⅱ 130% → 130%. 일반(제7조): 1순위 수급자 등, 2순위 50% → 무주택만
    match: /전세\s*임대/,
    ref: '기존주택 전세임대 업무처리지침 제2조·제7조~제7조의4',
    fallback: ['general'],
    groups: {
      youth: { age_min: 19, age_max: 39, unmarried_required: true, homeless_required: true, ...urban(100) },
      newlywed: { marriage_years_max: 7, homeless_required: true, ...urban(130) },
      general: { homeless_required: true },
    },
  },
  {
    // 청년안심주택(옛 역세권 청년주택)은 청년·신혼부부에게 공급한다. 제목에 계층이 없어도 이 둘로 본다
    match: /청년\s*안심\s*주택|역세권\s*청년\s*주택/,
    ref: '서울특별시 안심주택 공급 지원에 관한 조례 제2조·제17조',
    fallback: ['youth', 'newlywed'],
    groups: {
      youth: { age_min: 19, age_max: 39, unmarried_required: true, homeless_required: true },
      newlywed: { marriage_years_max: 7, homeless_required: true },
    },
  },
  {
    // 제2조: 청년 19~39세 미혼 무주택, 신혼 7년 이내 세대 무주택, 어르신 65세 무주택. 제17조: 소득·자산은 시장이 정한다
    match: /(?<!장기\s*)안심\s*주택/,
    ref: '서울특별시 안심주택 공급 지원에 관한 조례 제2조·제17조',
    fallback: ['general'],
    groups: {
      youth: { age_min: 19, age_max: 39, unmarried_required: true, homeless_required: true },
      newlywed: { marriage_years_max: 7, homeless_required: true },
      elderly: { age_min: 65, homeless_required: true },
      general: { homeless_required: true },
    },
  },
];

export function lawFor(houseType: string | null, title: string): LawEntry | null {
  const text = `${houseType ?? ''} ${title}`;
  return LAW.find((e) => e.match.test(text)) ?? null;
}
