// 추천 결과 검사 규칙 (순수 함수). 추천 엔진의 판정 코드를 쓰지 않고 자격 조건 값으로 다시 따진다.
import type { NoticeEligibility, RankedNotice, RecoNotice, RecoProfile } from '../../packages/reco/src/types.ts';

export interface Persona {
  name: string;
  age: number;
  profile: RecoProfile;
}

const YEAR = new Date().getFullYear();
function persona(name: string, age: number, p: Partial<RecoProfile>): Persona {
  return {
    name,
    age,
    profile: {
      birth_year: YEAR - age, household_size: 1, monthly_income_bracket: 70, total_assets_bracket: 10_000, car_value_bracket: 0, is_homeless: true,
      marital_status: 'single', marriage_years: null, children_count: 0, dual_income: null, recent_births: null, has_subscription_account: true, subscription_months: 36,
      residence_sido: '서울특별시', residence_sigungu: null, preferred_regions: ['서울특별시'], preferred_types: [],
      budget_deposit_max: 100_000_000, budget_rent_max: 500_000, area_min: null, area_max: null, ...p,
    },
  };
}

/** 나이·혼인·지역·소득이 골고루 섞이게. 실제 사용자 정보가 아니다 */
export const PERSONAS: readonly Persona[] = [
  persona('서울 27세 미혼', 27, {}),
  persona('부산 24세 미혼', 24, { residence_sido: '부산광역시', preferred_regions: ['부산광역시'], monthly_income_bracket: 50 }),
  persona('경기 33세 신혼 2년', 33, { marital_status: 'married', marriage_years: 2, household_size: 2, residence_sido: '경기도', preferred_regions: ['경기도'], monthly_income_bracket: 100, budget_deposit_max: 300_000_000 }),
  persona('서울 31세 예비신혼', 31, { marital_status: 'engaged', household_size: 2, monthly_income_bracket: 100, budget_deposit_max: 300_000_000 }),
  persona('경남 38세 기혼 5년 자녀 2', 38, { marital_status: 'married', marriage_years: 5, children_count: 2, household_size: 4, residence_sido: '경상남도', preferred_regions: ['경상남도'] }),
  persona('서울 34세 맞벌이 신혼 120%', 34, { marital_status: 'married', marriage_years: 3, household_size: 2, dual_income: true, monthly_income_bracket: 120, budget_deposit_max: 300_000_000 }),
  persona('경기 36세 기혼 9년 어린 자녀', 36, { marital_status: 'married', marriage_years: 9, children_count: 1, recent_births: 1, dual_income: false, household_size: 3, residence_sido: '경기도', preferred_regions: ['경기도'], monthly_income_bracket: 100, budget_deposit_max: 300_000_000 }),
  persona('충북 68세 1인', 68, { residence_sido: '충청북도', preferred_regions: ['충청북도'], monthly_income_bracket: 50 }),
  persona('서울 45세 미혼', 45, { monthly_income_bracket: 100 }),
  persona('서울 29세 집 있음', 29, { is_homeless: false }),
  persona('서울 30세 고소득', 30, { monthly_income_bracket: 999, total_assets_bracket: 99_999_999 }),
];

/** 이 조건 줄을 어기는 이유. 모르는 값은 어겼다고 하지 않는다 */
export function violations(p: Persona, r: NoticeEligibility): string[] {
  const out: string[] = [];
  const a = p.profile;
  if (r.age_min !== null && p.age < r.age_min) out.push(`나이 ${p.age} < ${r.age_min}`);
  if (r.age_max !== null && p.age - 1 > r.age_max) out.push(`나이 ${p.age} > ${r.age_max}`);
  if (r.homeless_required && a.is_homeless === false) out.push('무주택이 아님');
  if (r.unmarried_required && a.marital_status === 'married') out.push('기혼');
  if (r.marriage_years_max !== null && a.marital_status === 'single') out.push('신혼부부가 아님');
  // 6세 이하 자녀가 있으면 혼인 기간을 보지 않는다. 맞벌이 가산을 아는 유형의 근거 조항에만 있다 (docs/eligibility.md)
  const youngChild = r.target_group === 'newlywed' && (a.recent_births ?? 0) > 0 && typeof r.income_dual_plus === 'number';
  if (!youngChild && r.marriage_years_max !== null && a.marriage_years !== null && a.marriage_years > r.marriage_years_max) out.push('혼인 기간 초과');
  if (r.target_group === 'newlywed' && a.marital_status === 'single' && !a.children_count) out.push('신혼 계층이 아님');
  if (r.target_group === 'student' && p.age > 40) out.push('대학생 계층이 아님');
  if (r.children_min !== null && (a.children_count ?? 0) < r.children_min) out.push('자녀 수 부족');
  // 가산(1인 +20%p, 2인 +10%p)을 다 더해도 넘는 소득
  if (r.income_limit_pct !== null && r.income_basis !== 'median' && a.monthly_income_bracket === 999 && r.income_limit_pct + 20 < 150) out.push('소득 초과');
  return out;
}

export function checkRanked(p: Persona, r: RankedNotice<RecoNotice>): string[] {
  const out: string[] = [];
  const n = r.notice;
  const status = r.eligibility.status;
  if (status === 'eligible') {
    const list = n.eligibility ?? [];
    if (!list.length) out.push('자격 조건이 없는데 "맞음"');
    else if (list.every((e) => violations(p, e).length)) out.push(`"맞음"인데 모든 계층에서 어긋남 (${violations(p, list[0]!).join(', ')})`);
    if (/신혼|미리내집/.test(n.title) && !/청년|일반|한부모/.test(n.title) && p.profile.marital_status === 'single' && !p.profile.children_count) out.push('신혼부부 공고인데 미혼에게 "맞음"');
    if (/청년/.test(n.title) && !/신혼|고령|일반/.test(n.title) && p.age >= 45) out.push(`청년 공고인데 ${p.age}세에게 "맞음"`);
    if (/고령자/.test(n.title) && !/청년|신혼|일반/.test(n.title) && p.age < 60) out.push(`고령자 공고인데 ${p.age}세에게 "맞음"`);
  }
  const strong = status === 'eligible' && !r.mismatch && r.match >= 70;
  if (strong) {
    const sido = n.region_sido;
    if (sido && p.profile.preferred_regions.length && !p.profile.preferred_regions.includes(sido)) out.push(`"잘 맞아요"인데 원하는 지역이 아님 (${sido})`);
    if (n.price_deposit_min !== null && n.price_deposit_min > (p.profile.budget_deposit_max ?? Infinity)) out.push('"잘 맞아요"인데 보증금이 예산 초과');
    if (n.price_rent_min !== null && n.price_rent_min > (p.profile.budget_rent_max ?? Infinity)) out.push('"잘 맞아요"인데 월세가 예산 초과');
    if (n.price_pairs?.length && !n.price_pairs.some(([d, m]) => d <= (p.profile.budget_deposit_max ?? Infinity) && m <= (p.profile.budget_rent_max ?? Infinity))) out.push('"잘 맞아요"인데 예산에 맞는 방이 없음');
  }
  // 맞는 계층이 하나라도 있는데 숨긴 공고 = 놓친 추천
  if (status === 'ineligible' && (n.eligibility ?? []).some((e) => !violations(p, e).length && e.income_limit_pct === null && !e.residence_region_required?.length && !e.asset_limit)) out.push('맞는 계층이 있는데 "안 맞음"');
  return out;
}

/**
 * 제목만으로 소득 기준이 정해지는 유형 (docs/eligibility.md). 수집기의 law.ts를 쓰지 않고 따로 적어 서로 확인한다.
 * 신혼 매입임대는 Ⅰ·Ⅱ가 "매입임대" 앞에도 뒤에도 온다
 */
const LAW_INCOME: readonly [RegExp, number, 'urban_worker' | 'median'][] = [
  [/통합\s*공공\s*임대/, 150, 'median'],
  [/행복\s*주택/, 100, 'urban_worker'],
  [/^(?=.*신혼)(?=.*매입\s*임대).*(?:Ⅱ|II)/, 130, 'urban_worker'],
  [/^(?=.*신혼)(?=.*매입\s*임대).*(?:Ⅰ|I)/, 70, 'urban_worker'],
];

/** 제목이 말하는 대상과 읽어 낸 조건이 서로 다른 공고 */
export function titleConflicts(n: Pick<RecoNotice, 'title' | 'eligibility'>): string[] {
  const list = n.eligibility ?? [];
  if (!list.length) return [];
  const groups = new Set(list.map((e) => e.target_group));
  const out: string[] = [];
  const want: [RegExp, string, string][] = [
    [/청년/, 'youth', '청년'],
    [/신혼|미리내집/, 'newlywed', '신혼부부'],
    [/고령자/, 'elderly', '고령자'],
  ];
  for (const [re, g, label] of want) {
    if (!re.test(n.title) || groups.has(g as never)) continue;
    // 계층 이름 없이 나이·혼인 조건만 적힌 줄도 같은 뜻이다
    const same = list.some((e) => (g === 'youth' && e.age_max !== null && e.age_max <= 45) || (g === 'newlywed' && e.marriage_years_max !== null) || (g === 'elderly' && (e.age_min ?? 0) >= 60));
    if (!same) out.push(`제목은 ${label} 대상인데 조건은 ${[...groups].join('·')}`);
  }
  const law = /완화/.test(n.title) ? undefined : LAW_INCOME.find(([re]) => re.test(n.title));
  for (const e of list) {
    if (law && e.income_limit_pct !== null && (e.income_limit_pct !== law[1] || e.income_basis !== law[2])) {
      out.push(`소득 한도 ${e.income_limit_pct}%(${e.income_basis})가 제목 유형의 법정 기준 ${law[1]}%(${law[2]})와 다름`);
    }
    if (e.income_limit_pct !== null && (e.income_limit_pct < 30 || e.income_limit_pct > 250)) out.push(`소득 한도 ${e.income_limit_pct}%는 범위 밖`);
    if (e.age_min !== null && e.age_max !== null && e.age_min > e.age_max) out.push(`나이 ${e.age_min}~${e.age_max} 뒤집힘`);
    if (e.asset_limit !== null && (e.asset_limit < 50_000_000 || e.asset_limit > 1_500_000_000)) out.push(`자산 한도 ${e.asset_limit.toLocaleString('ko-KR')}원은 범위 밖`);
  }
  return out;
}
