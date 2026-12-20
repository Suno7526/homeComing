// UTM-K(GRS80, EPSG:5179) ↔ WGS84 위경도. 주소정보누리집 좌표제공 API(entX, entY)가 이 평면 좌표로 준다.
// 횡메르카토르 급수식(Snyder, Map Projections 1987). 한반도 범위에서 오차는 1cm 이하다.
// 실제 키로 받은 첫 결과를 지도에서 한 번 눈으로 확인한다 (docs/plan.md M8 지도).

const A = 6378137;
const F = 1 / 298.257222101;
const E2 = F * (2 - F);
const EP2 = E2 / (1 - E2);
const K0 = 0.9996;
const LAT0 = (38 * Math.PI) / 180;
const LON0 = (127.5 * Math.PI) / 180;
const FE = 1_000_000;
const FN = 2_000_000;

const E4 = E2 * E2;
const E6 = E4 * E2;
const M1 = 1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256;
const M2 = (3 * E2) / 8 + (3 * E4) / 32 + (45 * E6) / 1024;
const M3 = (15 * E4) / 256 + (45 * E6) / 1024;
const M4 = (35 * E6) / 3072;

function meridian(phi: number): number {
  return A * (M1 * phi - M2 * Math.sin(2 * phi) + M3 * Math.sin(4 * phi) - M4 * Math.sin(6 * phi));
}
const MER0 = meridian(LAT0);

export interface LatLng {
  lat: number;
  lng: number;
}

export function wgs84ToUtmk({ lat, lng }: LatLng): { x: number; y: number } {
  const phi = (lat * Math.PI) / 180;
  const sin = Math.sin(phi);
  const cos = Math.cos(phi);
  const tan = Math.tan(phi);
  const n = A / Math.sqrt(1 - E2 * sin * sin);
  const t = tan * tan;
  const c = EP2 * cos * cos;
  const a = ((lng * Math.PI) / 180 - LON0) * cos;
  const x = FE + K0 * n * (a + ((1 - t + c) * a ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * EP2) * a ** 5) / 120);
  const y =
    FN +
    K0 *
      (meridian(phi) -
        MER0 +
        n * tan * ((a * a) / 2 + ((5 - t + 9 * c + 4 * c * c) * a ** 4) / 24 + ((61 - 58 * t + t * t + 600 * c - 330 * EP2) * a ** 6) / 720));
  return { x, y };
}

export function utmkToWgs84(x: number, y: number): LatLng {
  const m = MER0 + (y - FN) / K0;
  const mu = m / (A * M1);
  const s = Math.sqrt(1 - E2);
  const e1 = (1 - s) / (1 + s);
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const sin1 = Math.sin(phi1);
  const cos1 = Math.cos(phi1);
  const tan1 = Math.tan(phi1);
  const c1 = EP2 * cos1 * cos1;
  const t1 = tan1 * tan1;
  const w = 1 - E2 * sin1 * sin1;
  const n1 = A / Math.sqrt(w);
  const r1 = (A * (1 - E2)) / w ** 1.5;
  const d = (x - FE) / (n1 * K0);
  const phi =
    phi1 -
    ((n1 * tan1) / r1) *
      ((d * d) / 2 -
        ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * EP2) * d ** 4) / 24 +
        ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * EP2 - 3 * c1 * c1) * d ** 6) / 720);
  const lon =
    LON0 +
    (d - ((1 + 2 * t1 + c1) * d ** 3) / 6 + ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * EP2 + 24 * t1 * t1) * d ** 5) / 120) / cos1;
  return { lat: (phi * 180) / Math.PI, lng: (lon * 180) / Math.PI };
}

/** 대한민국 대략 범위. 좌표계를 잘못 읽은 값이 저장되지 않게 막는다 */
export function inKorea({ lat, lng }: LatLng): boolean {
  return lat >= 32.8 && lat <= 38.7 && lng >= 124.5 && lng <= 132;
}
