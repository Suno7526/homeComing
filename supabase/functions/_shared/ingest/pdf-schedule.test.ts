import { describe, expect, it } from '@jest/globals';

import { winnerFromNoticeText } from './pdf-schedule';

describe('공고문 PDF 당첨자 발표', () => {
  it('같은 줄: "■ 당첨자 발표 : 2026.12.24.(목) 17:00"', () => {
    expect(winnerFromNoticeText('6. 당첨자 발표 및 계약 안내\n■ 당첨자 발표 : 2027.04.01.(목) 17:00 이후\n■ 계약 : 2027.04.12.')).toBe(
      '2027-04-01T17:00:00+09:00',
    );
  });

  it('제목 다음 줄: "[당첨자발표]" → "■ 2026.12.24.(목) 17시 이후에 …"', () => {
    expect(winnerFromNoticeText('[당첨자발표]\n■ 2026.12.24.(목) 17시 이후에 단지 홈페이지에 게시합니다.')).toBe('2026-12-24T17:00:00+09:00');
    expect(winnerFromNoticeText('[당첨자발표]\n■ 단지 홈페이지 2026.12.23.(수) 17:00 예정')).toBe('2026-12-23T17:00:00+09:00');
  });

  it('시각이 없으면 그날 0시, 띄어 쓴 날짜·오후 표기', () => {
    expect(winnerFromNoticeText('당첨자 발표: 2026. 1. 5.(월)')).toBe('2026-01-05T00:00:00+09:00');
    expect(winnerFromNoticeText('당첨자 발표 2026년 1월 5일 오후 2시')).toBe('2026-01-05T14:00:00+09:00');
  });

  it('다른 단계는 읽지 않는다', () => {
    expect(winnerFromNoticeText('- 서류제출대상자 발표일 : 2026.12.24.(목) 17:00 이후')).toBeNull();
    expect(winnerFromNoticeText('9. 예비입주자 당첨자 발표 및 계약안내\n■ 서류 제출 : 2027.01.04.')).toBeNull();
    expect(winnerFromNoticeText('순번 발표 2027. 3월 중 공사 홈페이지 게재')).toBeNull();
    expect(winnerFromNoticeText('- 당첨자 : 당첨자 발표 시 동·호수를 함께 발표합니다. 2026.12.24.')).toBeNull();
    expect(winnerFromNoticeText('(당첨자 및\n동호수 발표)\n2026.12.24')).toBeNull();
  });

  it('제목 다음 줄이 다른 단계면 쓰지 않는다, 범위 밖 해는 버린다', () => {
    expect(winnerFromNoticeText('[당첨자발표]\n■ 계약 체결 : 2027.01.04.')).toBeNull();
    expect(winnerFromNoticeText('당첨자 발표 : 2019.03.02.', { minYear: 2025 })).toBeNull();
    expect(winnerFromNoticeText('당첨자 발표 : 2026.02.30.')).toBeNull();
  });
});
