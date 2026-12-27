// 자격 판정: 프로필(구간값) × 공고 자격 조건 → eligible / maybe / ineligible + 항목별 사유.
// 구간값만 알기 때문에 "구간 전체가 조건 안"이면 충족, "구간 전체가 조건 밖"이면 미충족, 걸치면 확인 필요로 본다.
// 결과는 언제나 참고용이다 (화면에 "원문 확인 필요"를 함께 보여 준다).
import { medianIncome, monthlyManwon, urbanWorkerAmount } from './income';
import { recoConfig, type RecoConfig } from './reco.config';
import { matchRegion, parseRegion } from './region';
import type { EligibilityReason, EligibilityResult, NoticeEligibility, ReasonField, ReasonLevel, RecoProfile } from './types';

type Config = RecoConfig['eligibility'];

const won = (manwon: number) => manwon * 10_000;
/** 한도는 만 원 단위까지 그대로 보여 준다: "3억 4,500만 원" */
const eok = (v: number) => {
  const m = Math.round(v / 10_000);
  const rest = m % 10_000;
  return `${[m >= 10_000 ? `${Math.floor(m / 10_000)}억` : null, rest || m < 10_000 ? `${rest.toLocaleString('ko-KR')}만` : null].filter(Boolean).join(' ')} 원`;
};

const kstYear = (now: Date) => new Date(now.getTime() + 9 * 3_600_000).getUTCFullYear();

/** KST 기준 올해 - 출생연도. 생일을 모르므로 만 나이는 [올해-출생-1, 올해-출생] 둘 중 하나 */
export function possibleAges(birthYear: number, now: Date): [number, number] {
  const y = kstYear(now);
  return [y - birthYear - 1, y - birthYear];
}

/** 값이 (lower, upper] 구간에 있을 때 한도(limit) 이하인지: 전부 이하 ok, 전부 초과 fail, 걸치면 check */
function bracketLevel(upper: number, brackets: readonly number[], limit: number): ReasonLevel {
  if (upper <= limit) return 'ok';
  const idx = brackets.indexOf(upper);
  const lower = idx > 0 ? (brackets[idx - 1] as number) : idx === 0 ? 0 : null;
  if (lower !== null && lower >= limit) return 'fail';
  return 'check';
}

/** 가구원 수별 소득 기준 가산 (%p). 공공주택 특별법 시행규칙 별표 3·4·5·5의2, 매입임대 지침 제14조의3, 전세임대 지침 제7조의6 */
const smallHouseholdPlus = (size: number): number => (size === 1 ? 20 : size === 2 ? 10 : 0);

/** 2023.3.28. 이후 태어난 자녀 가산 (%p). 그 전에 태어난 자녀도 있으면 한 명이어도 20. 별표 4 제3호사목 등 */
function birthPlus(p: Pick<RecoProfile, 'recent_births' | 'children_count'>): number {
  const n = p.recent_births ?? 0;
  return n === 0 ? 0 : n >= 2 || (p.children_count ?? 0) >= 2 ? 20 : 10;
}

const isCouple = (p: Pick<RecoProfile, 'marital_status'>) => p.marital_status === 'married' || p.marital_status === 'engaged';

const STATUS_RANK: Record<EligibilityResult['status'], number> = { eligible: 0, maybe: 1, ineligible: 2 };
const count = (r: EligibilityResult, level: ReasonLevel) => r.reasons.filter((x) => x.level === level).length;

/**
 * 계층별 자격 조건(공고 하나에 여러 줄)을 각각 판정해 가장 유리한 결과를 쓴다.
 * 유리함: 충족 > 확인 필요 > 미충족, 같으면 확인 필요 항목이 적은 것, 그다음 미충족 항목이 적은 것.
 */
export function evaluateEligibility(
  profile: RecoProfile,
  rules: NoticeEligibility | readonly NoticeEligibility[] | null,
  now: Date,
  config: Config = recoConfig.eligibility,
): EligibilityResult {
  const list = rules === null ? [] : Array.isArray(rules) ? rules : [rules as NoticeEligibility];
  if (list.length === 0) {
    return { status: 'maybe', group: null, reasons: [{ field: 'notice', level: 'check', message: '자격 조건을 아직 정리하지 못했어요. 공고문을 확인해 주세요.' }] };
  }
  return list
    .map((rule) => evaluateRule(profile, rule, now, config))
    .reduce((best, r) =>
      (STATUS_RANK[r.status] - STATUS_RANK[best.status] || count(r, 'check') - count(best, 'check') || count(r, 'fail') - count(best, 'fail')) < 0 ? r : best,
    );
}

/** 제목에만 드러나는 특정 대상. 프로필에서 묻지 않으므로 우리가 맞다고 말할 수 없다 */
const SPECIAL_TARGETS: readonly [RegExp, string][] = [
  [/장애인|주거약자/, '장애인·고령자 같은 주거약자가 대상이에요'],
  [/창업(지원|특화)/, '창업했거나 창업을 준비하는 사람이 대상이에요'],
  [/자립준비청년|보호종료/, '자립준비청년(보호종료아동)이 대상이에요'],
  [/중소기업|기관공급|대상기업/, '중소기업이나 그곳에서 일하는 사람이 대상이에요'],
  [/어린이집/, '어린이집 운영자를 찾는 공고예요'],
  [/철거민|지구주민/, '그 사업지구에 살던 주민이 대상이에요'],
  [/남성\s*전용/, '남성만 신청할 수 있어요'],
  [/여성\s*전용/, '여성만 신청할 수 있어요'],
];

/** 공고 제목이 특정 대상만 모집한다고 하면 그 말. 다자녀는 자녀가 둘 이상이면 해당하는 것으로 본다 */
export function specialTarget(profile: Pick<RecoProfile, 'children_count'>, title: string): string | null {
  const hit = SPECIAL_TARGETS.find(([re]) => re.test(title));
  if (hit) return hit[1];
  return /다자녀/.test(title) && (profile.children_count ?? 0) < 2 ? '자녀가 둘 이상인 가구가 대상이에요' : null;
}

/**
 * 소득 기준을 숫자로 읽지 못한 공공임대(장기전세·입주자격완화 등): 기준이 없는 것이 아니라 공고문에만 있다.
 * 소득이 월평균 100%를 넘으면 "맞음"이라고 하지 않고, 그 아래면 알려 주기만 한다.
 */
function withUnknownIncome(profile: RecoProfile, notice: { category?: 'rent' | 'sale'; eligibility: readonly NoticeEligibility[] | null }, result: EligibilityResult): EligibilityResult {
  const rule = notice.eligibility?.find((e) => e.target_group === result.group);
  if (notice.category !== 'rent' || result.status !== 'eligible' || !rule?.homeless_required || rule.income_limit_pct !== null) return result;
  const high = (profile.monthly_income_bracket ?? 0) > 100;
  return {
    ...result,
    status: high ? 'maybe' : 'eligible',
    reasons: [...result.reasons, { field: 'income', level: high ? 'check' : 'info', message: '소득 기준은 공고문에서 확인해 주세요' }],
  };
}

/** 공고 하나의 판정: 자격 조건 + 제목의 특정 대상. 특정 대상 공고는 나머지가 다 맞아도 "확인 필요"까지만 */
export function evaluateNotice(
  profile: RecoProfile,
  notice: { title: string; category?: 'rent' | 'sale'; eligibility: readonly NoticeEligibility[] | null },
  now: Date,
  config: Config = recoConfig.eligibility,
): EligibilityResult {
  const result = withUnknownIncome(profile, notice, evaluateEligibility(profile, notice.eligibility, now, config));
  const special = specialTarget(profile, notice.title);
  if (!special) return result;
  return {
    ...result,
    status: result.status === 'eligible' ? 'maybe' : result.status,
    reasons: [{ field: 'notice', level: 'check', message: `${special}. 해당하는지 확인해 주세요` }, ...result.reasons],
  };
}

function evaluateRule(profile: RecoProfile, rule: NoticeEligibility, now: Date, config: Config): EligibilityResult {
  const reasons: EligibilityReason[] = [];
  const add = (field: ReasonField, level: ReasonLevel, message: string) => {
    reasons.push({ field, level, message });
  };

  // 나이
  if (rule.age_min !== null || rule.age_max !== null) {
    const range = `${rule.age_min ?? ''}~${rule.age_max ?? ''}세`;
    if (profile.birth_year === null) add('age', 'check', `나이 조건(만 ${range})을 확인해 주세요`);
    else {
      const ages = possibleAges(profile.birth_year, now);
      const fits = ages.map((a) => (rule.age_min === null || a >= rule.age_min) && (rule.age_max === null || a <= rule.age_max));
      const level: ReasonLevel = fits.every(Boolean) ? 'ok' : fits.some(Boolean) ? 'check' : 'fail';
      const suffix = level === 'check' ? ' (생일에 따라 달라요)' : '';
      add('age', level, `나이 만 ${ages[0]}~${ages[1]}세 · 조건 만 ${range}${suffix}`);
    }
  }

  // 소득: 프로필은 도시근로자 월평균소득 대비 % 구간. 가구원 수를 알면 금액으로 보여 주고 기준 중위소득과도 비교한다
  if (rule.income_limit_pct !== null) {
    const b = profile.monthly_income_bracket;
    const size = profile.household_size;
    const plus = rule.income_small_plus && size !== null ? smallHouseholdPlus(size) : 0;
    const couple = isCouple(profile);
    const dual = couple && profile.dual_income ? (rule.income_dual_plus ?? 0) : 0;
    const births = rule.income_birth_plus ? birthPlus(profile) : 0;
    const limit = rule.income_limit_pct + plus + dual + births;
    const family = [dual > 0 && '맞벌이', births > 0 && '출산'].filter(Boolean).join('·');
    const limitLabel = `${[plus > 0 && `${size}인 가구`, family].filter(Boolean).join(' ')} ${limit}%`.trim();
    // 답하지 않았거나 공고문에만 있는 가산. 이만큼 더하면 맞을 수 있는 소득은 "안 맞음" 대신 확인 필요로 둔다
    const dualMaybe = !couple || profile.dual_income === false ? 0 : profile.dual_income === null ? (rule.income_dual_plus ?? 0) : (rule.income_dual_plus ?? null) === null && rule.target_group === 'newlywed' ? 100 : 0;
    const birthMaybe = rule.income_birth_plus && profile.recent_births === null && (profile.children_count ?? 0) > 0 ? 20 : 0;
    const sizeMaybe = rule.income_small_plus && size === null ? smallHouseholdPlus(1) : 0;
    const soften = (levelAt: (pct: number) => ReasonLevel): { level: ReasonLevel; note: string } => {
      const level = levelAt(limit);
      if (level !== 'fail' || levelAt(limit + dualMaybe + birthMaybe + sizeMaybe) === 'fail') return { level, note: '' };
      const why = [dualMaybe > 0 && '맞벌이', birthMaybe > 0 && '어린 자녀'].filter(Boolean).join('·');
      return { level: 'check', note: why ? ` (${why} 가구는 더 높아요)` : '' };
    };
    const median = rule.income_basis === 'median';
    if (b === null || (median && size === null)) {
      add('income', 'check', `소득 조건(${median ? '기준 중위소득' : '월평균소득'} ${limit}% 이하)을 확인해 주세요`);
    } else {
      const top = config.incomeBrackets.filter((x) => x < 999).at(-1) ?? 150;
      const mine =
        size === null
          ? b >= 999 ? `${top}% 초과` : `${b}% 이하`
          : b >= 999 ? `${monthlyManwon(urbanWorkerAmount(top, size))} 초과` : `${monthlyManwon(urbanWorkerAmount(b, size))} 이하`;
      if (!median) {
        const cond = size === null ? `${limit}%` : `${monthlyManwon(urbanWorkerAmount(limit, size))}(${limitLabel})`;
        const { level, note } = soften((pct) => bracketLevel(b, config.incomeBrackets, pct));
        add('income', level, `소득 ${mine} · 조건 ${cond} 이하${note}`);
      } else if (size !== null) {
        const wonAt = (pct: number) => (medianIncome(size, kstYear(now)) * pct) / 100;
        const idx = config.incomeBrackets.indexOf(b);
        const lowerPct = idx > 0 ? (config.incomeBrackets[idx - 1] as number) : idx === 0 ? 0 : null;
        const upperWon = b >= 999 ? Infinity : urbanWorkerAmount(b, size);
        const { level, note } = soften((pct) =>
          upperWon <= wonAt(pct) ? 'ok' : lowerPct !== null && urbanWorkerAmount(lowerPct, size) >= wonAt(pct) ? 'fail' : 'check',
        );
        add('income', level, `소득 ${mine} · 조건 ${monthlyManwon(wonAt(limit))}(기준 중위소득 ${limitLabel}) 이하${note}`);
      }
    }
  }

  // 총자산·자동차가액 (구간은 만 원, 조건은 원)
  const money = (field: 'assets' | 'car', label: string, bracket: number | null, brackets: readonly number[], limit: number | null) => {
    if (limit === null) return;
    if (bracket === null && field === 'car') {
      // 자동차를 묻지 않은 프로필: 조건은 알려 주되 판정은 바꾸지 않는다 (차가 없는 사람이 많다)
      add('car', 'info', limit === 0 ? '자동차가 없어야 해요' : `자동차가 있다면 ${eok(limit)} 이하여야 해요`);
      return;
    }
    if (field === 'car' && bracket === 0) {
      add('car', 'ok', '자동차 없음');
      return;
    }
    if (field === 'car' && limit === 0) {
      add('car', 'fail', '자동차가 없어야 해요');
      return;
    }
    if (bracket === null) {
      add(field, 'check', `${label} 조건(${eok(limit)} 이하)을 확인해 주세요`);
      return;
    }
    const levelAt = (x: number) => bracketLevel(won(bracket), brackets.map(won), x);
    // 출생 자녀 가산: 한도의 110%·120% (공공주택 입주자 보유 자산 관련 업무처리기준). 고시 금액은 끝수가 달라 배율로만 판정한다
    const boost = 1 + birthPlus(profile) / 100;
    let level = levelAt(limit);
    let note = '';
    if (level === 'fail' && boost > 1) {
      const up = levelAt(limit * boost);
      if (up !== 'fail') {
        level = up === 'ok' && rule.income_birth_plus ? 'ok' : 'check';
        note = ' (어린 자녀가 있으면 더 높아요)';
      }
    }
    // 맨 위 구간은 상한이 없다 ("…보다 비싸요")
    const over = bracket >= 99_999_999;
    const mine = over ? `${eok(won(brackets.at(-2) ?? 0))} 초과` : `${eok(won(bracket))} 이하`;
    add(field, level, `${label} ${mine} · 조건 ${eok(limit)} 이하${note}`);
  };
  money('assets', '총자산', profile.total_assets_bracket, config.assetBrackets, rule.asset_limit);
  money('car', '자동차가액', profile.car_value_bracket, config.carBrackets, rule.car_asset_limit);

  // 무주택
  if (rule.homeless_required) {
    if (profile.is_homeless === null) add('homeless', 'check', '무주택 요건을 확인해 주세요');
    else add('homeless', profile.is_homeless ? 'ok' : 'fail', profile.is_homeless ? '무주택' : '무주택 요건 미충족');
  }

  // 청약통장
  if (rule.subscription_account_required) {
    if (profile.has_subscription_account === null) add('subscription_account', 'check', '청약통장이 필요해요');
    else add('subscription_account', profile.has_subscription_account ? 'ok' : 'fail', profile.has_subscription_account ? '청약통장 있음' : '청약통장이 필요해요');
  }
  if (rule.subscription_months_min !== null && profile.has_subscription_account !== false) {
    const min = rule.subscription_months_min;
    if (profile.subscription_months === null) add('subscription_months', 'check', `청약통장 납입 ${min}개월 이상인지 확인해 주세요`);
    else add('subscription_months', profile.subscription_months >= min ? 'ok' : 'fail', `청약통장 납입 ${profile.subscription_months}개월 · 조건 ${min}개월 이상`);
  }

  // 거주지
  const required = (rule.residence_region_required ?? []).map(parseRegion).filter((r) => r !== null);
  if (required.length > 0) {
    const label = (rule.residence_region_required ?? []).join(', ');
    const matches = required.map((r) => matchRegion(r, { sido: profile.residence_sido, sigungu: profile.residence_sigungu }));
    if (matches.includes('sigungu')) add('residence', 'ok', `거주지 조건(${label}) 충족`);
    else if (matches.includes('unknown')) add('residence', 'check', `거주지 조건(${label})을 확인해 주세요`);
    else add('residence', 'fail', `거주지 조건(${label}) 미충족`);
  }

  // 혼인 기간 (신혼부부). 예비신혼부부는 충족으로 본다
  // 신혼 계층인데 기간을 못 읽었으면 법정 기준(7년)으로 본다. 비워 두면 미혼도 맞는 공고가 된다
  const marriageMax = rule.marriage_years_max ?? (rule.target_group === 'newlywed' ? 7 : null);
  if (marriageMax !== null) {
    const max = marriageMax;
    const s = profile.marital_status;
    // 신혼 계층에는 한부모와 어린 자녀가 있는 가구도 들어간다. 자녀 나이를 묻지 않으므로 확인 필요로 둔다
    const withChild = rule.target_group === 'newlywed' && (profile.children_count ?? 0) > 0;
    // 6세 이하 자녀가 있으면 혼인 기간과 관계없이 신혼 계층이다. 맞벌이 가산이 있는 유형(행복주택·통합공공·매입·전세)의 근거 조항에 모두 있다
    // 가산 열이 없는 서버에서는 값이 undefined로 온다. 모르는 것(null)과 똑같이 본다
    const youngChild = withChild && (profile.recent_births ?? 0) > 0 && (rule.income_dual_plus ?? null) !== null;
    if (s === 'engaged') add('marriage', 'ok', '예비신혼부부');
    else if (youngChild && !(s === 'married' && profile.marriage_years !== null && profile.marriage_years <= max)) add('marriage', 'ok', '6세 이하 자녀가 있는 가구');
    else if (s === 'married' && profile.marriage_years !== null) {
      const over = withChild ? 'check' : 'fail';
      add('marriage', profile.marriage_years <= max ? 'ok' : over, `혼인 ${profile.marriage_years}년 · 조건 ${max}년 이내${withChild && profile.marriage_years > max ? ' (어린 자녀가 있으면 될 수 있어요)' : ''}`);
    } else if ((s === 'single' || s === 'other') && withChild) add('marriage', 'check', '어린 자녀가 있는 한부모 가구면 신청할 수 있어요. 자녀 나이 조건을 확인해 주세요');
    else if (s === 'single' || s === 'other') add('marriage', 'fail', `혼인 ${max}년 이내(예비 포함) 대상이에요`);
    else add('marriage', 'check', `혼인 기간(${max}년 이내)을 확인해 주세요`);
  }

  // 미혼 요건 (예비신혼부부는 아직 혼인 전이라 충족)
  if (rule.unmarried_required) {
    const s = profile.marital_status;
    if (s === null || s === 'other') add('unmarried', 'check', '혼인 중이 아닌 사람이 대상이에요');
    else add('unmarried', s === 'married' ? 'fail' : 'ok', s === 'married' ? '혼인 중이 아닌 사람이 대상이에요' : '미혼');
  }

  // 자녀 수
  if (rule.children_min !== null) {
    const min = rule.children_min;
    if (profile.children_count === null) add('children', 'check', `자녀 ${min}명 이상 조건을 확인해 주세요`);
    else add('children', profile.children_count >= min ? 'ok' : 'fail', `자녀 ${profile.children_count}명 · 조건 ${min}명 이상`);
  }

  // 대학생 계층은 재학·휴학 여부를 묻지 않으므로 확인 필요 (청년 계층이 맞으면 그쪽이 먼저 고른다).
  // 나이 상한은 없지만 40세부터는 거의 해당하지 않아, 행복주택마다 추천하지 않도록 안 맞음으로 본다
  if (rule.target_group === 'student') {
    const old = profile.birth_year !== null && possibleAges(profile.birth_year, now)[0] >= 40;
    add('notice', old ? 'fail' : 'check', old ? '대학생(재학·휴학) 계층이에요. 재학 중이면 신청할 수 있어요' : '대학생(재학·휴학) 계층이에요. 해당하는지 확인해 주세요');
  }

  // 추출 확신도가 낮으면 미충족을 확인 필요로 (잘못 뽑힌 조건으로 공고를 숨기지 않는다)
  if (rule.parse_confidence !== null && rule.parse_confidence < config.minConfidence) {
    for (const r of reasons) if (r.level === 'fail') r.level = 'check';
    add('confidence', 'check', '공고문에서 자격 조건을 정확히 읽지 못했어요. 원문을 확인해 주세요.');
  }

  if (reasons.length === 0) {
    return { status: 'maybe', group: rule.target_group, reasons: [{ field: 'notice', level: 'check', message: '확인할 수 있는 자격 조건이 없어요. 공고문을 확인해 주세요.' }] };
  }
  const status = reasons.some((r) => r.level === 'fail') ? 'ineligible' : reasons.some((r) => r.level === 'check') ? 'maybe' : 'eligible';
  return { status, group: rule.target_group, reasons };
}
