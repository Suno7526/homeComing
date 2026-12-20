// 추천 카드에 붙이는 짧은 태그 (최대 3개): 자격 상태 → 계층 → 맞는 이유. 확인 필요·미충족 항목은 상세 화면에서만 보여 준다.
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
