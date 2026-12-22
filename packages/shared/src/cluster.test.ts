import { clusterPoints, homeCount, KOREA_REGION, placeOnMap, regionFor } from './cluster';

const p = (id: string, lat: number, lng: number) => ({ id, lat, lng });

describe('clusterPoints', () => {
  const seoulA = p('a', 37.5663, 126.9779);
  const seoulB = p('b', 37.5700, 126.9820);
  const busan = p('c', 35.1796, 129.0756);

  it('전국 영역에서는 가까운 서울 두 곳이 하나로 묶이고 부산은 따로다', () => {
    const cs = clusterPoints([seoulA, seoulB, busan], KOREA_REGION);
    expect(cs).toHaveLength(2);
    const big = cs.find((c) => c.points.length === 2)!;
    expect(big.points.map((x) => x.id).sort()).toEqual(['a', 'b']);
    expect(big.lat).toBeCloseTo((seoulA.lat + seoulB.lat) / 2, 6);
  });

  it('충분히 확대하면 묶음이 풀린다', () => {
    const cs = clusterPoints([seoulA, seoulB], { latitude: 37.568, longitude: 126.98, latitudeDelta: 0.01, longitudeDelta: 0.01 });
    expect(cs).toHaveLength(2);
  });

  it('지도를 살짝 움직여도 같은 확대 단계면 묶음이 같다', () => {
    const r1 = { latitude: 37.5, longitude: 127.0, latitudeDelta: 0.5, longitudeDelta: 0.5 };
    const r2 = { ...r1, longitude: 127.03, latitudeDelta: 0.52, longitudeDelta: 0.52 };
    const keys = (r: typeof r1) => clusterPoints([seoulA, seoulB, busan], r).map((c) => c.key).sort();
    expect(keys(r1)).toEqual(keys(r2));
  });

  it('빈 목록', () => {
    expect(clusterPoints([], KOREA_REGION)).toEqual([]);
  });
});

describe('regionFor', () => {
  it('모든 점을 감싸고 여백을 둔다', () => {
    const r = regionFor([p('a', 37, 127), p('b', 35, 129)])!;
    expect(r.latitude).toBe(36);
    expect(r.longitude).toBe(128);
    expect(r.latitudeDelta).toBeCloseTo(2.8);
  });

  it('한 점이면 최소 크기로 확대한다', () => {
    const r = regionFor([p('a', 37, 127)])!;
    expect(r.latitudeDelta).toBe(0.01);
  });

  it('점이 없으면 null', () => {
    expect(regionFor([])).toBeNull();
  });
});

it('주택 수: 단지는 한 곳씩, 시군구 자리는 공고마다', () => {
  expect(homeCount([{ approximate: false, noticeIds: ['a', 'b'] }, { approximate: true, noticeIds: ['c', 'd', 'e'] }])).toBe(4);
  expect(homeCount([])).toBe(0);
});

describe('placeOnMap', () => {
  const row = (notice_id: string, lat: number | null, lng: number | null, sigungu: string | null = '중랑구', complex_name: string | null = null) => ({
    notice_id,
    complex_name,
    lat,
    lng,
    region_sido: '서울특별시',
    region_sigungu: sigungu,
  });

  it('같은 좌표의 공고는 한 자리, 좌표 없는 공고는 시군구 평균 자리에 대략으로', () => {
    const rows = [
      row('a', 37.6, 127.09, '중랑구', '망우 A'),
      row('b', 37.6, 127.09, '중랑구', '망우 A'),
      row('closed', 37.62, 127.11, '중랑구'), // 마감 공고: 자리 잡기에만 쓴다
      row('c', null, null, '중랑구'),
      row('d', null, null, '강남구'),
      row('e', null, null, null),
    ];
    const r = placeOnMap(rows, new Set(['a', 'b', 'c', 'd', 'e']));
    expect(r.counts).toEqual({ exact: 2, approximate: 1, unplaced: 2 });
    const exact = r.spots.find((s) => !s.approximate)!;
    expect(exact.noticeIds).toEqual(['a', 'b']);
    expect(exact.label).toBe('망우 A');
    const approx = r.spots.find((s) => s.approximate)!;
    expect(approx.noticeIds).toEqual(['c']);
    expect(approx.lat).toBeCloseTo((37.6 + 37.6 + 37.62) / 3, 6);
    expect(approx.label).toBe('중랑구');
    expect(r.unplacedIds.sort()).toEqual(['d', 'e']);
  });

  it('단지 하나라도 좌표가 있으면 그 공고는 대략 자리에 두지 않는다', () => {
    const r = placeOnMap([row('a', 37.6, 127.09), row('a', null, null)], new Set(['a']));
    expect(r.counts).toEqual({ exact: 1, approximate: 0, unplaced: 0 });
  });

  it('시·도 필터', () => {
    const rows = [row('a', 37.6, 127.09), { ...row('b', 35.1, 129.0), region_sido: '부산광역시', region_sigungu: '강서구' }];
    const r = placeOnMap(rows, new Set(['a', 'b']), new Set(['부산광역시']));
    expect(r.spots.map((s) => s.noticeIds[0])).toEqual(['b']);
  });
});
