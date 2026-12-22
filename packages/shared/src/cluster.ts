// 지도 클러스터. 화면에 보이는 영역을 격자로 나눠 같은 칸의 점을 하나로 묶는다.
// 격자는 영역 크기를 기준으로 잡으므로 확대할수록 칸이 작아져 묶음이 풀린다. 칸 경계는 고정 원점에 맞춰
// 지도를 조금 움직여도 묶음이 바뀌지 않는다.

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
}

export interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface Cluster<P extends MapPoint = MapPoint> {
  key: string;
  lat: number;
  lng: number;
  points: P[];
}

/** 화면 너비를 몇 칸으로 나눌지. 칸 하나가 약 60~70pt */
export const CLUSTER_COLUMNS = 6;

/** 칸 크기를 2의 거듭제곱으로 맞춘다. 같은 확대 단계에서는 칸이 같아 묶음이 흔들리지 않는다 */
function cellSize(delta: number, columns: number): number {
  const raw = Math.max(delta / columns, 1e-6);
  return 2 ** Math.ceil(Math.log2(raw));
}

export function clusterPoints<P extends MapPoint>(points: readonly P[], region: MapRegion, columns = CLUSTER_COLUMNS): Cluster<P>[] {
  const lngCell = cellSize(region.longitudeDelta, columns);
  // 위도 1°는 경도 1°보다 길다. 칸이 정사각형에 가깝게 보이도록 위도 칸은 cos(위도)만큼 줄인다
  const latCell = lngCell * Math.cos((region.latitude * Math.PI) / 180);
  const cells = new Map<string, P[]>();
  for (const p of points) {
    const key = `${Math.floor(p.lat / latCell)}:${Math.floor(p.lng / lngCell)}`;
    const list = cells.get(key);
    if (list) list.push(p);
    else cells.set(key, [p]);
  }
  return [...cells.entries()].map(([key, list]) => ({
    key: `${key}:${list.length}`,
    lat: list.reduce((s, p) => s + p.lat, 0) / list.length,
    lng: list.reduce((s, p) => s + p.lng, 0) / list.length,
    points: list,
  }));
}

/** 점들이 다 들어오는 영역. 하나뿐이거나 같은 자리면 minDelta로 확대한다 */
export function regionFor(points: readonly MapPoint[], padding = 1.4, minDelta = 0.01): MapRegion | null {
  if (!points.length) return null;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * padding, minDelta),
    longitudeDelta: Math.max((maxLng - minLng) * padding, minDelta),
  };
}

/** 자리들에 있는 주택 수: 단지 좌표는 한 곳씩, 단지 위치를 모르는 시군구 자리는 공고마다 한 곳으로 센다 */
export function homeCount(spots: readonly Pick<MapSpot, 'approximate' | 'noticeIds'>[]): number {
  return spots.reduce((n, s) => n + (s.approximate ? s.noticeIds.length : 1), 0);
}

/** 대한민국 전체가 보이는 처음 영역 */
export const KOREA_REGION: MapRegion = { latitude: 36.3, longitude: 127.8, latitudeDelta: 6.2, longitudeDelta: 5.2 };

/** notice_map_points 한 줄: 공고 × 단지. 좌표가 없으면 lat·lng가 null */
export interface MapPointRow {
  notice_id: string;
  complex_name: string | null;
  lat: number | null;
  lng: number | null;
  region_sido: string | null;
  region_sigungu: string | null;
}

export interface MapSpot extends MapPoint {
  /** 정확한 단지 위치가 아니라 시군구 자리 */
  approximate: boolean;
  /** 이 자리에 걸린 공고 */
  noticeIds: string[];
  /** "망우 A" 또는 "중랑구" */
  label: string | null;
}

export interface MapPlacement {
  spots: MapSpot[];
  /** 정확한 위치가 있는 공고 / 시군구 자리에 놓은 공고 / 지도에 못 놓은 공고 */
  counts: { exact: number; approximate: number; unplaced: number };
  unplacedIds: string[];
}

const regionKey = (sido: string | null, sigungu: string | null) => (sido && sigungu ? `${sido} ${sigungu}` : null);

/**
 * 공고를 지도 자리에 놓는다.
 * - 단지 좌표가 있으면 그 자리 (같은 좌표의 여러 공고는 한 자리)
 * - 좌표가 하나도 없는 공고는 같은 시군구 단지 좌표들의 평균 자리에 "대략"으로 묶는다 (마감된 공고 단지도 자리 잡기에는 쓴다)
 * - 그것도 없으면 위치 미정
 * @param include 보여 줄 공고 (열린·예정)
 * @param sidoFilter 시·도 정식 이름 집합. null이면 전체
 */
export function placeOnMap(rows: readonly MapPointRow[], include: ReadonlySet<string>, sidoFilter: ReadonlySet<string> | null = null): MapPlacement {
  const centroid = new Map<string, { lat: number; lng: number; n: number }>();
  for (const r of rows) {
    const k = regionKey(r.region_sido, r.region_sigungu);
    if (!k || r.lat === null || r.lng === null) continue;
    const c = centroid.get(k) ?? { lat: 0, lng: 0, n: 0 };
    c.lat += r.lat;
    c.lng += r.lng;
    c.n += 1;
    centroid.set(k, c);
  }

  const exact = new Map<string, MapSpot>();
  const exactNotices = new Set<string>();
  const regionOf = new Map<string, { sido: string | null; sigungu: string | null }>();
  for (const r of rows) {
    if (!include.has(r.notice_id)) continue;
    if (sidoFilter && !(r.region_sido && sidoFilter.has(r.region_sido))) continue;
    if (!regionOf.has(r.notice_id)) regionOf.set(r.notice_id, { sido: r.region_sido, sigungu: r.region_sigungu });
    if (r.lat === null || r.lng === null) continue;
    const id = `${r.lat.toFixed(5)},${r.lng.toFixed(5)}`;
    const spot = exact.get(id);
    if (spot) {
      if (!spot.noticeIds.includes(r.notice_id)) spot.noticeIds.push(r.notice_id);
    } else {
      exact.set(id, { id, lat: r.lat, lng: r.lng, approximate: false, noticeIds: [r.notice_id], label: r.complex_name });
    }
    exactNotices.add(r.notice_id);
  }

  const approx = new Map<string, MapSpot>();
  const unplacedIds: string[] = [];
  for (const [noticeId, reg] of regionOf) {
    if (exactNotices.has(noticeId)) continue;
    const k = regionKey(reg.sido, reg.sigungu);
    const c = k ? centroid.get(k) : undefined;
    if (!k || !c) {
      unplacedIds.push(noticeId);
      continue;
    }
    const spot = approx.get(k);
    if (spot) spot.noticeIds.push(noticeId);
    else approx.set(k, { id: `r:${k}`, lat: c.lat / c.n, lng: c.lng / c.n, approximate: true, noticeIds: [noticeId], label: reg.sigungu });
  }

  return {
    spots: [...exact.values(), ...approx.values()],
    counts: {
      exact: exactNotices.size,
      approximate: [...approx.values()].reduce((s, x) => s + x.noticeIds.length, 0),
      unplaced: unplacedIds.length,
    },
    unplacedIds,
  };
}
