import { areaView } from './area';

describe('areaView', () => {
  it('범위는 평과 ㎡ 모두 범위로 (과천주암 C2)', () => {
    expect(areaView(46.79, 55.99)).toEqual({ label: '전용 46~55㎡', value: '14~17', unit: '평' });
  });
  it('하나이거나 반올림해 같은 평이면 하나만', () => {
    expect(areaView(84.97, 84.97)).toEqual({ label: '전용 84㎡', value: '26', unit: '평' });
    expect(areaView(58.14, 59.49)).toEqual({ label: '전용 58~59㎡', value: '18', unit: '평' });
    expect(areaView(26.37)).toEqual({ label: '전용 26㎡', value: '8', unit: '평' });
  });
  it('면적을 모르면 null', () => {
    expect(areaView(null, null)).toBeNull();
    expect(areaView(0)).toBeNull();
  });
});
