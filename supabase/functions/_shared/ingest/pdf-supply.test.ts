import { supplyFromNoticeText } from './pdf-supply.ts';

// 공고문 글자를 본뜬 짧은 합성 글자
describe('supplyFromNoticeText', () => {
  it('문장', () => {
    expect(supplyFromNoticeText('■ 공급대상 주택 : 총 389호')).toBe(389);
    expect(supplyFromNoticeText('모집호수 : 12세대')).toBe(12);
  });
  it('[공급현황]이 있으면 합계만 쓰고 단지 전체 수는 쓰지 않는다', () => {
    expect(supplyFromNoticeText('모집세대 : 782세대\n[공급현황]\n23A 1107호 1 8,900 40\n합 계 3\n[일정]')).toBe(3);
    expect(supplyFromNoticeText('모집세대 : 782세대\n[공급현황]\n[일정]')).toBeNull();
  });
  it('모집할 예비자 수 칸을 더하고, 총계와 다르면 쓰지 않는다', () => {
    const table = (total: number) => ['주택형 공급 거주 모집할 예비자 수', '19A 100 90 10', '26A 50 45 5', `총계 150 135 ${total}`].join('\n');
    expect(supplyFromNoticeText(table(15))).toBe(15);
    expect(supplyFromNoticeText(table(16))).toBeNull();
  });
  it('없으면 null', () => expect(supplyFromNoticeText('입주자를 모집합니다')).toBeNull());
});
