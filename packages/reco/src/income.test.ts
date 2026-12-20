import { medianIncome, monthlyManwon, urbanWorkerAmount, urbanWorkerIncome } from './income';

describe('소득 기준표', () => {
  it('도시근로자 100%: 마이홈 표의 가산 칸을 되돌린 값과 같다', () => {
    // 표: 1인 120% 4,576,036원 · 90% 3,432,027원, 2인 110% 6,452,897원 · 80% 4,693,016원, 3인 70% 5,717,900원
    expect(urbanWorkerAmount(120, 1)).toBe(4_576_036);
    expect(urbanWorkerAmount(90, 1)).toBe(3_432_027);
    expect(urbanWorkerAmount(110, 2)).toBe(6_452_897);
    expect(urbanWorkerAmount(80, 2)).toBe(4_693_016);
    expect(urbanWorkerAmount(70, 3)).toBe(5_717_900);
  });

  it('가구원 수는 1~7명으로 자른다', () => {
    expect(urbanWorkerIncome(0)).toBe(urbanWorkerIncome(1));
    expect(urbanWorkerIncome(9)).toBe(urbanWorkerIncome(7));
  });

  it('기준 중위소득: 해마다, 표에 없는 해는 가까운 해', () => {
    expect(medianIncome(1, 2026)).toBe(2_564_238);
    expect(medianIncome(4, 2027)).toBe(6_929_885);
    expect(medianIncome(1, 2030)).toBe(medianIncome(1, 2027));
  });

  it('금액 표시는 만 원 아래를 버린다', () => {
    expect(monthlyManwon(3_813_363)).toBe('월 381만 원');
    expect(monthlyManwon(10_485_541)).toBe('월 1,048만 원');
  });
});
