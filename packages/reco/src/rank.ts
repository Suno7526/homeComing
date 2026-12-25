// 추천 순위: 자격 판정 → 콘텐츠 점수 × 행동 보정 → 정렬. 부적합·마감 공고는 기본으로 뺀다.
import { behaviorMultiplier, behaviorReason } from './behavior';
import { evaluateNotice } from './eligibility';
import { recoConfig, type RecoConfig } from './reco.config';
import { isClosed, scoreNotice } from './score';
import type { EligibilityResult, EligibilityStatus, PreferenceVector, RankedNotice, ReasonField, RecoNotice, RecoProfile, TargetGroup } from './types';

/** 자격 판정·추천은 참고용이다. 화면에 항상 함께 보여 준다 */
export const RECO_DISCLAIMER = '자격 판정은 참고용이에요. 신청 전에 공고문 원문을 꼭 확인해 주세요.';

const FIELD_LABEL: Record<ReasonField, string> = {
  notice: '자격 조건',
  confidence: '공고문 원문',
  age: '나이',
  income: '소득',
  assets: '총자산',
  car: '자동차가액',
  homeless: '무주택',
  subscription_account: '청약통장',
  subscription_months: '청약통장 납입 기간',
  residence: '거주지',
  marriage: '혼인 기간',
  unmarried: '미혼 요건',
  children: '자녀 수',
};

const STATUS_LINE: Record<EligibilityStatus, string> = {
  eligible: '자격 조건 충족 (참고용)',
  maybe: '자격 확인 필요 (참고용)',
  ineligible: '자격 조건 미충족 (참고용)',
};

/** 계층 이름 (일반은 따로 적지 않는다) */
export const GROUP_LABEL: Record<TargetGroup, string> = {
  student: '대학생',
  youth: '청년',
  newlywed: '신혼부부·한부모',
  elderly: '고령자',
  general: '일반',
};

const STATUS_ORDER: Record<EligibilityStatus, number> = { eligible: 0, maybe: 1, ineligible: 2 };

function eligibilityLines(e: EligibilityResult): string[] {
  const lines = [STATUS_LINE[e.status]];
  if (e.group && e.group !== 'general') lines.push(`${GROUP_LABEL[e.group]} 계층 기준`);
  for (const r of e.reasons) {
    if (r.level === 'fail') lines.push(`미충족: ${FIELD_LABEL[r.field]}`);
    else if (r.level === 'check') lines.push(`확인 필요: ${FIELD_LABEL[r.field]}`);
  }
  return lines;
}

export interface RankOptions {
  now: Date;
  /** "전체 보기": 부적합 공고도 맨 뒤에 넣는다 */
  includeIneligible?: boolean;
  /** 접수가 끝난 공고도 넣는다 */
  includeClosed?: boolean;
  config?: RecoConfig;
}

export function rankNotices<N extends RecoNotice>(
  profile: RecoProfile,
  prefs: PreferenceVector | null,
  notices: readonly N[],
  opts: RankOptions,
): RankedNotice<N>[] {
  const config = opts.config ?? recoConfig;
  const out: RankedNotice<N>[] = [];
  for (const notice of notices) {
    if (!opts.includeClosed && isClosed(notice, opts.now)) continue;
    const eligibility = evaluateNotice(profile, notice, opts.now, config.eligibility);
    if (eligibility.status === 'ineligible' && !opts.includeIneligible) continue;
    const content = scoreNotice(profile, notice, opts.now, config.score);
    const score = Math.round(Math.min(100, Math.max(0, content.score * behaviorMultiplier(prefs, notice, config.behavior))));
    const explanations = [...eligibilityLines(eligibility), ...content.explanations];
    const reason = behaviorReason(prefs, notice, config.behavior);
    if (reason) explanations.push(reason);
    out.push({ notice, score, match: content.score, mismatch: content.mismatch, eligibility, explanations });
  }
  const startOf = (r: RankedNotice<N>) => (r.notice.subscription_starts_at ? new Date(r.notice.subscription_starts_at).getTime() : Number.POSITIVE_INFINITY);
  return out.sort(
    (a, b) =>
      Number(a.eligibility.status === 'ineligible') - Number(b.eligibility.status === 'ineligible') ||
      b.score - a.score ||
      STATUS_ORDER[a.eligibility.status] - STATUS_ORDER[b.eligibility.status] ||
      startOf(a) - startOf(b),
  );
}
