// 유형별 법정 자격 기준 (기본값). 공고문에서 더 정확한 값을 읽으면 그 값이 우선한다.
// 근거: 공공주택 특별법 시행규칙 [시행 2026. 11. 13.] [국토교통부령 제1637호] 별표 3·4·5·5의2(각 개정 2026. 6. 22.), 제18조.
// 2026-12-20 국가법령정보센터 원문(별표 이미지)을 읽고 옮겼다. 연도마다 바뀌는 자산·자동차 한도는 limits.ts에 둔다.
// 매입임대: 기존주택등 매입임대주택 업무처리지침 [시행 2026. 12. 8.] [국토교통부훈령 제2024호] 제3조·제9조~제14조.
// 전세임대: 기존주택 전세임대 업무처리지침 [시행 2026. 12. 8.] [국토교통부훈령 제2025호] 제2조·제7조~제7조의4.
// 안심주택: 서울특별시 안심주택 공급 지원에 관한 조례 [시행 2026. 1. 5.] [조례 제9960호] 제2조·제17조. 소득·자산은 시장이 따로 정해(운영기준) 넣지 않는다.
// 셋 다 2026-12-20 국가법령정보센터 원문을 읽고 옮겼다. 장기안심주택(전세보증금 지원)은 다른 제도라 넣지 않았다.
// 순위가 여럿이면 일반 신청자가 들어갈 수 있는 가장 넓은 소득 기준을 쓴다 (좁은 기준으로 맞는 공고를 빼지 않게).
import type { AssetKind } from './limits.ts';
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
  /**
   * 1인 가구 +20%p, 2인 가구 +10%p를 더하는 계층 (2026-12-22 원문 확인).
   * 여기 없는 계층은 법에 가산이 없거나, 1인 기준(50+20=70%)이 이미 groups의 값에 들어 있다.
   */
  smallPlus?: TargetGroup[];
  /** 기준이 50%일 때만 가산하는 계층 (1인 70%·2인 60%). 공고문에서 70%를 읽었으면 다른 순위의 기준이라 더하지 않는다 */
  fiftyPlus?: TargetGroup[];
  /**
   * 본인과 배우자 모두 소득이 있을 때 더하는 %p. 계층 → 기준 % → 가산 (2026-12-25 원문 확인).
   * 같은 유형이라도 기준마다 가산이 달라(신혼 매입 70→90, 130→200) 기준 %가 맞을 때만 쓴다
   */
  dualPlus?: Partial<Record<TargetGroup, Readonly<Record<number, number>>>>;
  /** 2023.3.28. 이후 태어난 자녀 1명 +10%p, 2명 이상(또는 그 전에 태어난 자녀도 있으면) +20%p. 모든 계층 */
  birthPlus?: boolean;
  /** 계층별 총자산·자동차 한도 종류 (limits.ts). 없으면 공고문에서만 알 수 있다 */
  assets?: Partial<Record<TargetGroup, AssetKind>>;
  /** 전용면적이 모두 이 값(㎡) 이하인 공고에만 더하는 기준 */
  small?: { maxArea: number; groups: Partial<Record<TargetGroup, EligibilityRule>> };
}

const urban = (pct: number) => ({ income_limit_pct: pct, income_basis: 'urban_worker' as const });
const median = (pct: number) => ({ income_limit_pct: pct, income_basis: 'median' as const });

export const LAW: readonly LawEntry[] = [
  {
    // 별표 6의3 (2026-12-22 원문 확인): 신혼 7년(또는 6세 이하 자녀)·예비신혼·한부모, 소득 130%(맞벌이 200%), 청약통장 6개월
    match: /공공\s*분양[^가-힣]{0,3}신혼희망|신혼희망타운[^가-힣]{0,3}공공\s*분양/,
    ref: '공공주택 특별법 시행규칙 별표 6의3',
    dualPlus: { newlywed: { 130: 70 } },
    fallback: ['newlywed'],
    groups: { newlywed: { marriage_years_max: 7, homeless_required: true, subscription_account_required: true, subscription_months_min: 6, ...urban(130) } },
  },
  {
    // 제19조⑦: 신혼희망타운 행복주택은 별표 5 제1호가목1)다)(신혼부부)만
    match: /행복\s*주택[^가-힣]{0,3}신혼희망|신혼희망타운[^가-힣]{0,3}행복\s*주택/,
    ref: '공공주택 특별법 시행규칙 제19조⑦·별표 5',
    assets: { newlywed: 'national' },
    smallPlus: ['newlywed'],
    dualPlus: { newlywed: { 100: 20 } },
    birthPlus: true,
    fallback: ['newlywed'],
    groups: { newlywed: { marriage_years_max: 7, homeless_required: true, subscription_account_required: true, ...urban(100) } },
  },
  {
    // 별표 5의2: 소득은 기준 중위소득 대비 150% (1인 170%, 2인 160%는 smallPlus. 맞벌이 신혼 180%는 dualPlus)
    match: /통합\s*공공\s*임대/,
    ref: '공공주택 특별법 시행규칙 별표 5의2',
    assets: { student: 'national', youth: 'national', newlywed: 'national', elderly: 'national', general: 'national' },
    smallPlus: ['student', 'youth', 'newlywed', 'elderly', 'general'],
    dualPlus: { newlywed: { 150: 30 } },
    birthPlus: true,
    groups: {
      youth: { age_min: 18, age_max: 39, unmarried_required: true, homeless_required: true, ...median(150) },
      newlywed: { marriage_years_max: 7, homeless_required: true, ...median(150) },
      elderly: { age_min: 65, homeless_required: true, ...median(150) },
      general: { homeless_required: true, ...median(150) },
    },
  },
  {
    // 별표 5 제1호가목(일반형): 100% (1인 120%, 2인 110%는 smallPlus). 대학생은 본인+부모 소득
    match: /행복\s*주택/,
    ref: '공공주택 특별법 시행규칙 별표 5',
    assets: { student: 'happyStudent', youth: 'happyYouth', newlywed: 'national', elderly: 'national' },
    smallPlus: ['student', 'youth', 'newlywed', 'elderly', 'general'],
    dualPlus: { newlywed: { 100: 20 } },
    birthPlus: true,
    groups: {
      student: { unmarried_required: true, homeless_required: true, ...urban(100) },
      youth: { age_min: 19, age_max: 39, unmarried_required: true, homeless_required: true, subscription_account_required: true, ...urban(100) },
      newlywed: { marriage_years_max: 7, homeless_required: true, subscription_account_required: true, ...urban(100) },
      elderly: { age_min: 65, homeless_required: true, ...urban(100) },
    },
  },
  {
    // 별표 4: 전용 50㎡ 미만 50%(남으면 70%), 50~60㎡ 70%, 60㎡ 초과 100%. 셋 다 1인 +20%p·2인 +10%p. 가장 흔한 70%를 기본으로 둔다
    match: /국민\s*(\(\s*매입\s*\))?\s*임대/,
    ref: '공공주택 특별법 시행규칙 별표 4',
    assets: { student: 'national', youth: 'national', newlywed: 'national', elderly: 'national', general: 'national' },
    smallPlus: ['student', 'youth', 'newlywed', 'elderly', 'general'],
    birthPlus: true,
    groups: { general: { homeless_required: true, ...urban(70) } },
  },
  {
    // 별표 3 (2026-12-22 원문 확인): 1순위 유공자·장애인 등 70%, 2순위 50%(1인 70%·2인 60%). 누구나 넣을 수 있는 2순위를 쓴다.
    // 고령자복지주택(별표 6의4 제1호)도 별표 3의 가·나·차목이라 같다
    match: /영구\s*임대/,
    ref: '공공주택 특별법 시행규칙 별표 3',
    fiftyPlus: ['general', 'elderly'],
    assets: { general: 'permanent', elderly: 'permanent' },
    fallback: ['general'],
    groups: {
      general: { homeless_required: true, ...urban(50) },
      elderly: { age_min: 65, homeless_required: true, ...urban(50) },
    },
  },
  {
    // 제18조: 85㎡ 이하는 별표 4(국민임대) + 50%p(맞벌이 100%p) 범위에서 사업자가 정한다 → 공고마다 달라 숫자를 넣지 않는다
    match: /장기\s*전세/,
    ref: '공공주택 특별법 시행규칙 제18조',
    // 공고문이 별표 4 제3호사목(출생 자녀 가산)을 그대로 쓴다 (GH 남광신우부영7·초지역센트럴포레)
    birthPlus: true,
    groups: { general: { homeless_required: true } },
  },
  {
    // 자립준비청년·보호종료아동 우선 공급 (매입 제10조⑤, 전세 제7조의3①1호나목): 소득 기준 없이 무주택만, 나이 제한도 없다
    match: /자립\s*준비\s*청년|보호\s*종료/,
    ref: '기존주택등 매입임대주택 업무처리지침 제10조⑤ · 기존주택 전세임대 업무처리지침 제7조의3',
    groups: { youth: { homeless_required: true } },
  },
  {
    // 제39조②: 대학생·대학원생, 19~39세. 본인 또는 본인+부모 소득 100%
    match: /기숙사형/,
    ref: '기존주택등 매입임대주택 업무처리지침 제39조',
    fallback: ['student', 'youth'],
    groups: {
      student: { homeless_required: true, ...urban(100) },
      youth: { age_min: 19, age_max: 39, homeless_required: true, ...urban(100) },
    },
  },
  {
    // 신혼·신생아 Ⅱ(제12조): 130%(맞벌이 200%). Ⅰ보다 먼저 맞춘다
    // 숫자가 앞에 오는 제목도 있다: "신혼부부Ⅱ(전세형) 매입임대주택" (LH 부산)
    match: /매입\s*임대\s*(?:주택)?\s*(Ⅱ|II)|신혼[^가-힣]{0,3}(?:부부|신생아)?\s*(Ⅱ|II)\s*(?:\([^)]*\))?\s*매입\s*임대/,
    ref: '기존주택등 매입임대주택 업무처리지침 제12조',
    assets: { newlywed: 'national' },
    smallPlus: ['newlywed'],
    dualPlus: { newlywed: { 130: 70 } },
    groups: { newlywed: { marriage_years_max: 7, homeless_required: true, ...urban(130) } },
  },
  {
    // 신혼·신생아 Ⅰ(제11조): 70%(맞벌이 90%)
    match: /매입\s*임대\s*(?:주택)?\s*(Ⅰ|I(?!I))|신혼[^가-힣]{0,3}(?:부부|신생아)?\s*(Ⅰ|I(?!I))\s*(?:\([^)]*\))?\s*매입\s*임대/,
    ref: '기존주택등 매입임대주택 업무처리지침 제11조',
    assets: { newlywed: 'national' },
    smallPlus: ['newlywed'],
    dualPlus: { newlywed: { 70: 20 } },
    groups: { newlywed: { marriage_years_max: 7, homeless_required: true, ...urban(70) } },
  },
  {
    // 제3조: 청년 19~39세(대학생·취업준비생 포함), 신혼 7년, 고령자 65세.
    // 청년(제10조): 미혼 무주택, 2순위 본인+부모 100%·3순위 본인 100%.
    // 신혼(제11·12조): Ⅰ 70%·Ⅱ 130% — 어느 쪽인지 모르면 넓은 130%.
    // 일반·고령자(제9·14조): 2순위 50%, 1인 70%·2인 60%(시행규칙 제20조), 고령자는 2순위 50%, 일반은 3순위 70%까지 있어 70%. 장애인 2순위 100%는 따로 두지 않는다
    // 제14조의3①: 제9조~제14조와 특화형(제38조)에 1인 +20%p·2인 +10%p. 일반 70%는 1인 기준까지 넣은 값이라 다시 더하지 않는다.
    // 자산: 청년은 2순위 국민임대 기준이 가장 넓다. 일반 3순위 자산 기준은 확인하지 못해 비워 둔다
    match: /매입\s*임대/,
    ref: '기존주택등 매입임대주택 업무처리지침 제3조·제9조~제14조',
    smallPlus: ['youth', 'newlywed'],
    dualPlus: { newlywed: { 70: 20, 130: 70 } },
    fiftyPlus: ['elderly'],
    assets: { youth: 'national', newlywed: 'national', elderly: 'permanent' },
    fallback: ['general'],
    groups: {
      youth: { age_min: 19, age_max: 39, unmarried_required: true, homeless_required: true, ...urban(100) },
      newlywed: { marriage_years_max: 7, homeless_required: true, ...urban(130) },
      elderly: { age_min: 65, homeless_required: true, ...urban(50) },
      general: { homeless_required: true, ...urban(70) },
    },
  },
  {
    // 제2조: 청년 19~39세, 신혼 7년. 청년(제7조의3): 미혼 무주택, 2·3순위 100%.
    // 신혼·신생아(제7조의4): Ⅰ 70%·Ⅱ 130% → 130%. 일반(제7조): 2순위 50%, 1인 70%·2인 60%(시행규칙 제21조) → 50% + 가산
    // 제7조의6: 1인 +20%p·2인 +10%p
    match: /전세\s*임대/,
    ref: '기존주택 전세임대 업무처리지침 제2조·제7조~제7조의4',
    smallPlus: ['youth', 'newlywed'],
    dualPlus: { newlywed: { 70: 20, 130: 70 } },
    fiftyPlus: ['general'],
    assets: { youth: 'national', newlywed: 'national', general: 'permanent' },
    fallback: ['general'],
    groups: {
      youth: { age_min: 19, age_max: 39, unmarried_required: true, homeless_required: true, ...urban(100) },
      newlywed: { marriage_years_max: 7, homeless_required: true, ...urban(130) },
      general: { homeless_required: true, ...urban(50) },
    },
  },
  {
    // 별표 6 (2026-12-22 원문 확인): 전용 60㎡ 이하만 소득 100%(맞벌이 200%), 60㎡ 초과 일반공급은 소득 기준이 없다. 1·2인 가산은 분양전환공공임대에만 있다
    match: /공공\s*분양/,
    ref: '공공주택 특별법 시행규칙 별표 6',
    dualPlus: { general: { 100: 100 } },
    fallback: ['general'],
    groups: { general: { homeless_required: true } },
    small: { maxArea: 60, groups: { general: { ...urban(100) } } },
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

/** 1인·2인 가산을 더할 공고인지. 매입·전세임대 일반은 70%를 넘는 기준을 글에서 읽었을 때만 (70%에는 1인 기준이 이미 들어 있다) */
export function smallPlusFor(law: LawEntry | null, group: TargetGroup, pct: number | null): boolean {
  if (!law || pct === null) return false;
  if (law.fiftyPlus?.includes(group) && pct === 50) return true;
  if (!law.smallPlus) return false;
  return law.smallPlus.includes(group) || pct > 70;
}

/** 제목·주택 유형에서 먼저 찾고, 없으면 공급 유형(LH "국민임대" 등)으로 찾는다 */
export function lawFor(houseType: string | null, title: string, supplyType: string | null = null): LawEntry | null {
  const text = `${houseType ?? ''} ${title}`;
  return LAW.find((e) => e.match.test(text)) ?? (supplyType ? LAW.find((e) => e.match.test(supplyType)) : null) ?? null;
}
