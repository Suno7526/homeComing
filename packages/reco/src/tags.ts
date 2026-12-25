// 추천 카드에 붙이는 짧은 태그 (최대 3개): 자격 상태 → 계층 → 맞는 이유. 확인 필요·미충족 항목은 상세 화면에서만 보여 준다.
import { BEHAVIOR_REASONS } from './behavior';
import { GROUP_LABEL } from './rank';
import { shortSido } from './region';
import type { RankedNotice } from './types';

export interface ReasonTag {
  label: string;
  /** 'status': 자격 상태, 'fit': 맞는 이유 */
  kind: 'status' | 'fit';
}

export function reasonTags(r: Pick<RankedNotice, 'eligibility' | 'explanations'>, max = 3): ReasonTag[] {
  const tags: ReasonTag[] = [];
  if (r.eligibility.status === 'eligible') tags.push({ label: '조건이 맞아 보여요', kind: 'status' });
  else if (r.eligibility.status === 'maybe') tags.push({ label: '확인이 필요해요', kind: 'status' });
  const g = r.eligibility.group;
  if (g && g !== 'general') tags.push({ label: `${GROUP_LABEL[g]} 계층`, kind: 'fit' });
  for (const line of r.explanations) {
    if (/^(자격 |미충족|확인 필요|.+ 계층 기준$)/.test(line)) continue;
    const label = line.replace(/^희망 (지역|유형)\((.+)\)$/, (_, _k: string, v: string) => shortSido(v));
    tags.push({ label, kind: 'fit' });
  }
  return tags.slice(0, max);
}

/** "정말 잘 맞는 공고" 기준 점수: 중립(선호 미입력·값 없음)이 50점쯤이라, 지역·예산 같은 큰 항목이 맞아야 넘는다 */
export const STRONG_MATCH_SCORE = 70;

/** 자격이 맞아 보이고 선호 점수도 높고, 지역·예산이 어긋나지 않는 공고. 카드를 강조해 먼저 눌러 보게 한다 */
export function isStrongMatch(r: Pick<RankedNotice, 'eligibility' | 'match' | 'mismatch'>): boolean {
  return r.eligibility.status === 'eligible' && !r.mismatch && r.match >= STRONG_MATCH_SCORE;
}

const MATCH_REASONS: readonly [RegExp, string][] = [
  [/^희망 지역/, '원하는 지역'],
  [/^희망 유형/, '원하는 유형'],
  [/^예산 안$/, '예산 안'],
  [/^희망 면적$/, '원하는 넓이'],
];

/** 잘 맞는 이유를 짧은 말로: ["원하는 지역", "예산 안"]. 마감·신규처럼 내 조건과 상관없는 것은 뺀다 */
export function matchReasons(r: Pick<RankedNotice, 'explanations'>): string[] {
  return MATCH_REASONS.filter(([re]) => r.explanations.some((line) => re.test(line))).map(([, label]) => label);
}

/**
 * 프로필 없이 쓰는 사용자용: 내 활동에서 나온 사유("자주 본 지역이에요")만 태그로.
 * 자격 상태·희망 조건 태그는 답한 조건이 없으면 의미가 없어서 뺀다.
 */
export function activityTags(r: Pick<RankedNotice, 'explanations'>, max = 1): ReasonTag[] {
  return r.explanations
    .filter((line) => BEHAVIOR_REASONS.has(line))
    .slice(0, max)
    .map((label) => ({ label, kind: 'fit' as const }));
}
