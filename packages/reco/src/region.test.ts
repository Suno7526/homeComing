import { matchRegion, normalizeSido, parseRegion, shortSido } from './region';

describe('normalizeSido', () => {
  it.each([
    ['서울', '서울특별시'],
    ['경기', '경기도'],
    ['전남광주통합특별시', '전남광주통합특별시'],
    ['전남', '전라남도'],
    ['광주광역시', '광주광역시'],
  ])('%s → %s', (a, b) => expect(normalizeSido(a)).toBe(b));
});

describe('matchRegion', () => {
  it('시도만 원하면 시도가 같을 때 완전 일치', () => {
    expect(matchRegion(parseRegion('서울')!, { sido: '서울특별시', sigungu: '강남구' })).toBe('sigungu');
    expect(matchRegion(parseRegion('전남광주통합특별시')!, { sido: '전남광주통합특별시', sigungu: null })).toBe('sigungu');
  });
});

describe('shortSido', () => {
  it('시도 전체 이름을 짧게', () => {
    expect(shortSido('경기도')).toBe('경기');
    expect(shortSido('서울특별시')).toBe('서울');
    expect(shortSido('강원특별자치도')).toBe('강원');
    expect(shortSido('경상남도')).toBe('경남');
    expect(shortSido('전남광주통합특별시')).toBe('광주·전남');
  });
  it('시군구는 그대로', () => {
    expect(shortSido('관악구')).toBe('관악구');
  });
});
