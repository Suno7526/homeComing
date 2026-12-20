// 자격 판정: 프로필(구간값) × 공고 자격 조건 → eligible / maybe / ineligible + 항목별 사유.
// 구간값만 알기 때문에 "구간 전체가 조건 안"이면 충족, "구간 전체가 조건 밖"이면 미충족, 걸치면 확인 필요로 본다.
// 결과는 언제나 참고용이다 (화면에 "원문 확인 필요"를 함께 보여 준다).
import { recoConfig, type RecoConfig } from './reco.config';
import { matchRegion, parseRegion } from './region';
import type { EligibilityReason, EligibilityResult, NoticeEligibility, ReasonField, ReasonLevel, RecoProfile } from './types';

type Config = RecoConfig['eligibility'];

const won = (manwon: number) => manwon * 10_000;
const eok = (v: number) => (v >= 100_000_000 ? `${Math.round(v / 10_000_000) / 10}억 원` : `${Math.round(v / 10_000).toLocaleString('ko-KR')}만 원`);

/** KST 기준 올해 - 출생연도. 생일을 모르므로 만 나이는 [올해-출생-1, 올해-출생] 둘 중 하나 */
export function possibleAges(birthYear: number, now: Date): [number, number] {
  const kstYear = new Date(now.getTime() + 9 * 3_600_000).getUTCFullYear();
  return [kstYear - birthYear - 1, kstYear - birthYear];
}

/** 값이 (lower, upper] 구간에 있을 때 한도(limit) 이하인지: 전부 이하 ok, 전부 초과 fail, 걸치면 check */
function bracketLevel(upper: number, brackets: readonly number[], limit: number): ReasonLevel {
  if (upper <= limit) return 'ok';
  const idx = brackets.indexOf(upper);
  const lower = idx > 0 ? (brackets[idx - 1] as number) : idx === 0 ? 0 : null;
  if (lower !== null && lower >= limit) return 'fail';
  return 'check';
}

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

  // 소득 (도시근로자 월평균소득 대비 %)
  if (rule.income_limit_pct !== null && rule.income_basis === 'median') {
    // 프로필 소득 구간은 도시근로자 월평균소득 기준이라 중위소득 기준과 바로 비교할 수 없다
    add('income', 'check', `소득 조건(기준 중위소득 ${rule.income_limit_pct}% 이하)을 확인해 주세요`);
  } else if (rule.income_limit_pct !== null) {
    const limit = rule.income_limit_pct;
    if (profile.monthly_income_bracket === null) add('income', 'check', `소득 조건(월평균소득 ${limit}% 이하)을 확인해 주세요`);
    else {
      const b = profile.monthly_income_bracket;
      const mine = b >= 999 ? '150% 초과' : `${b}% 이하`;
      add('income', bracketLevel(b, config.incomeBrackets, limit), `소득 ${mine} · 조건 ${limit}% 이하`);
    }
  }

  // 총자산·자동차가액 (구간은 만 원, 조건은 원)
  const money = (field: 'assets' | 'car', label: string, bracket: number | null, brackets: readonly number[], limit: number | null) => {
    if (limit === null) return;
    if (bracket === null) {
      add(field, 'check', `${label} 조건(${eok(limit)} 이하)을 확인해 주세요`);
      return;
    }
    const level = bracketLevel(won(bracket), brackets.map(won), limit);
    add(field, level, `${label} ${eok(won(bracket))} 이하 구간 · 조건 ${eok(limit)} 이하`);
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
  if (rule.marriage_years_max !== null) {
    const max = rule.marriage_years_max;
    const s = profile.marital_status;
    if (s === 'engaged') add('marriage', 'ok', '예비신혼부부');
    else if (s === 'married' && profile.marriage_years !== null) {
      add('marriage', profile.marriage_years <= max ? 'ok' : 'fail', `혼인 ${profile.marriage_years}년 · 조건 ${max}년 이내`);
    } else if (s === 'single' || s === 'other') add('marriage', 'fail', `혼인 ${max}년 이내(예비 포함) 대상이에요`);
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

  // 대학생 계층은 재학·휴학 여부를 묻지 않으므로 늘 확인 필요 (청년 계층이 맞으면 그쪽이 먼저 고른다)
  if (rule.target_group === 'student') add('notice', 'check', '대학생(재학·휴학) 계층이에요. 해당하는지 확인해 주세요');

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
