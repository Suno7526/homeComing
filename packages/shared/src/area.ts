// 전용면적 표시. 공고는 ㎡로만 주지만 평으로 가늠하는 사람이 많아 평을 크게, ㎡를 작게 보여 준다.

const PYEONG = 3.305785;

export const toPyeong = (m2: number) => Math.round(m2 / PYEONG);

export interface AreaView {
  /** "전용 46~55㎡". 주택형 이름(46A·84B)과 맞게 소수점은 버린다 */
  label: string;
  /** "14~17" */
  value: string;
  unit: string;
}

export function areaView(min: number | null | undefined, max?: number | null): AreaView | null {
  if (min == null || !(min > 0)) return null;
  const hi = max != null && max > min ? max : min;
  const span = (a: number, b: number) => (a === b ? `${a}` : `${a}~${b}`);
  return { label: `전용 ${span(Math.floor(min), Math.floor(hi))}㎡`, value: span(toPyeong(min), toPyeong(hi)), unit: '평' };
}
