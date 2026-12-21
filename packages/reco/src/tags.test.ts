import { activityTags, isStrongMatch, reasonTags, STRONG_MATCH_SCORE } from './tags';
import type { EligibilityResult } from './types';

const el = (status: EligibilityResult['status'], group: EligibilityResult['group'] = null): EligibilityResult => ({ status, group, reasons: [] });

describe('reasonTags', () => {
  it('자격 상태 → 계층 → 맞는 이유, 최대 3개', () => {
    const tags = reasonTags({
      eligibility: el('eligible', 'youth'),
      explanations: ['자격 조건 충족 (참고용)', '청년 계층 기준', '희망 지역(관악구)', '예산 안', '지금 접수 중'],
    });
    expect(tags.map((t) => t.label)).toEqual(['조건이 맞아 보여요', '청년 계층', '관악구']);
  });
  it('확인 필요·미충족 줄은 태그로 만들지 않는다', () => {
    const tags = reasonTags({
      eligibility: el('maybe'),
      explanations: ['자격 확인 필요 (참고용)', '확인 필요: 소득', '희망 유형(행복주택)'],
    });
    expect(tags).toEqual([
      { label: '확인이 필요해요', kind: 'status' },
      { label: '행복주택', kind: 'fit' },
    ]);
  });
});

describe('activityTags', () => {
  it('활동 기반 사유만 태그로 만든다', () => {
    const tags = activityTags({ explanations: ['자격 확인 필요 (참고용)', '지금 접수 중', '자주 본 지역이에요'] });
    expect(tags).toEqual([{ label: '자주 본 지역이에요', kind: 'fit' }]);
  });
  it('활동 사유가 없으면 빈 배열', () => {
    expect(activityTags({ explanations: ['희망 지역(관악구)', '예산 안'] })).toEqual([]);
  });
});

describe('isStrongMatch', () => {
  it('자격이 맞아 보이고 점수가 기준 이상일 때만', () => {
    expect(isStrongMatch({ eligibility: el('eligible'), score: STRONG_MATCH_SCORE })).toBe(true);
    expect(isStrongMatch({ eligibility: el('eligible'), score: STRONG_MATCH_SCORE - 1 })).toBe(false);
    expect(isStrongMatch({ eligibility: el('maybe'), score: 95 })).toBe(false);
  });
});
