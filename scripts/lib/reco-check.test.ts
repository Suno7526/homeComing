import { eligibility, notice } from '../../packages/reco/src/testing';
import type { RankedNotice, RecoNotice } from '../../packages/reco/src/types';
import { PERSONAS, checkRanked, titleConflicts, violations } from './reco-check';

const single = PERSONAS.find((p) => p.name === '서울 27세 미혼')!;
const ranked = (over: Partial<RecoNotice>, status: 'eligible' | 'ineligible', match = 50) =>
  ({ notice: notice(over), score: match, match, eligibility: { status, group: null, reasons: [] }, explanations: [] }) as RankedNotice<RecoNotice>;

describe('추천 결과 검사', () => {
  it('미혼에게 신혼 공고가 맞다고 나오면 잡는다', () => {
    const rule = eligibility({ target_group: 'newlywed' });
    expect(violations(single, rule)).toContain('신혼 계층이 아님');
    expect(checkRanked(single, ranked({ title: '제9차 장기전세주택2(미리내집)', eligibility: [rule] }, 'eligible')).length).toBeGreaterThan(0);
  });
  it('원하는 지역이 아닌데 "잘 맞아요"면 잡는다', () => {
    expect(checkRanked(single, ranked({ region_sido: '부산광역시', eligibility: [eligibility()] }, 'eligible', 80)).join()).toContain('원하는 지역이 아님');
  });
  it('맞는 계층이 있는데 숨기면 잡는다', () => {
    expect(checkRanked(single, ranked({ eligibility: [eligibility({ target_group: 'youth', age_min: 19, age_max: 39 })] }, 'ineligible'))).toHaveLength(1);
  });
  it('6세 이하 자녀가 있으면 혼인 7년이 넘어도 신혼 계층이다. 근거를 모르는 유형은 그대로 잡는다', () => {
    const family = PERSONAS.find((p) => p.name === '경기 36세 기혼 9년 어린 자녀')!;
    const rule = eligibility({ target_group: 'newlywed', marriage_years_max: 7, income_dual_plus: 20 });
    expect(violations(family, rule)).toEqual([]);
    expect(violations({ ...family, profile: { ...family.profile, recent_births: 0 } }, rule)).toContain('혼인 기간 초과');
    for (const plus of [null, undefined]) expect(violations(family, { ...rule, income_dual_plus: plus as null })).toContain('혼인 기간 초과');
  });
  it('제목의 유형과 소득 기준이 법과 다르면 잡는다. 완화 공고와 모르는 값은 넘어간다', () => {
    const at = (title: string, income_limit_pct: number | null, more = {}) =>
      titleConflicts({ title, eligibility: [eligibility({ target_group: 'newlywed', marriage_years_max: 7, income_limit_pct, ...more })] });
    expect(at('[부산]신혼부부Ⅰ 매입임대주택 예비입주자 모집 공고', 130).join()).toContain('70%');
    expect(at('[부산]신혼부부Ⅰ 매입임대주택 예비입주자 모집 공고', 70)).toEqual([]);
    expect(at('신혼·신생아 매입임대주택Ⅱ(전세형) 예비입주자 모집공고', 70).join()).toContain('130%');
    expect(at('신혼희망타운 행복주택 입주자 모집공고', 100)).toEqual([]);
    expect(at('신혼희망타운 행복주택 입주자 모집공고', 130)).toHaveLength(1);
    expect(at('신혼부부 통합공공임대주택 모집공고', 150, { income_basis: 'median' })).toEqual([]);
    expect(at('신혼부부 통합공공임대주택 모집공고', 150, { income_basis: 'urban_worker' })).toHaveLength(1);
    expect(at('신혼희망타운 행복주택 입주자격완화 모집공고', 150)).toEqual([]);
    expect(at('신혼희망타운 행복주택 입주자 모집공고', null)).toEqual([]);
  });
  it('제목과 조건의 대상이 다르면 잡는다', () => {
    expect(titleConflicts({ title: '청년 매입임대', eligibility: [eligibility({ target_group: 'elderly', age_min: 65 })] })).toHaveLength(1);
    expect(titleConflicts({ title: '청년 매입임대', eligibility: [eligibility({ target_group: 'youth' })] })).toEqual([]);
  });
});
