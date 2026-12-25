import { activityTags, isStrongMatch, matchReasons, reasonTags, STRONG_MATCH_SCORE } from './tags';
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

describe('matchReasons', () => {
  it('내 희망 조건과 맞은 것만 짧게', () => {
    expect(matchReasons({ explanations: ['자격 조건 충족 (참고용)', '희망 지역(관악구)', '예산 안', '지금 접수 중', '새 공고', '자주 본 지역이에요'] })).toEqual(['원하는 지역', '예산 안']);
    expect(matchReasons({ explanations: ['희망 유형(행복주택)', '희망 면적'] })).toEqual(['원하는 유형', '원하는 넓이']);
    expect(matchReasons({ explanations: ['지금 접수 중'] })).toEqual([]);
  });
});

describe('isStrongMatch', () => {
  it('자격이 맞아 보이고 점수가 기준 이상일 때만', () => {
    expect(isStrongMatch({ eligibility: el('eligible'), match: STRONG_MATCH_SCORE, mismatch: false })).toBe(true);
    expect(isStrongMatch({ eligibility: el('eligible'), match: STRONG_MATCH_SCORE - 1, mismatch: false })).toBe(false);
    expect(isStrongMatch({ eligibility: el('maybe'), match: 95, mismatch: false })).toBe(false);
  });
  it('점수가 높아도 지역 밖이거나 예산을 넘으면 아니다', () => {
    expect(isStrongMatch({ eligibility: el('eligible'), match: 95, mismatch: true })).toBe(false);
  });
});
