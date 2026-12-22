// 주소정보누리집(행정안전부) 주소 → 좌표. 검색 API로 도로명코드·건물번호를 얻고, 좌표제공 API로 UTM-K 좌표를 받는다.
// 두 API는 승인키가 따로다 (좌표 API에 검색 키를 쓰면 E0001). 키와 쿼리스트링은 로그에 남기지 않는다.
// 이용 조건: 승인 신청서의 활용 목적에 "좌표를 자체 DB에 저장해 지도에 표시"를 밝히고 받은 키로만 쓴다 (docs/plan.md M8 지도).
import { err, ok, type Logger, type Result } from '../ingest/types.ts';
import { addressTarget, withoutRenamedGu, type AddressTarget } from './address.ts';
import { inKorea, utmkToWgs84, type LatLng } from './utmk.ts';

export const JUSO_ENDPOINTS = {
  search: 'https://business.juso.go.kr/addrlink/addrLinkApi.do',
  coord: 'https://business.juso.go.kr/addrlink/addrCoordApi.do',
} as const;

export type GeocodeOutcome = ({ kind: 'ok' } & LatLng) | { kind: 'not_found' };

export interface JusoGeocoderOptions {
  searchKey: string;
  coordKey: string;
  fetch?: typeof fetch;
  log?: Logger;
  /** 호출 사이 간격(ms). E0007(짧은 시간 다량 요청)을 피한다 */
  minIntervalMs?: number;
  timeoutMs?: number;
}

interface JusoCommon {
  errorCode?: string;
  errorMessage?: string;
  totalCount?: string;
}
interface JusoBody {
  results?: { common?: JusoCommon; juso?: Record<string, unknown>[] | null };
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : typeof v === 'number' ? String(v) : null);

/** 검색은 비슷한 번호도 준다 ("신림동 1644" → 1644-4). 이름과 번호가 모두 같은 결과만 쓴다 */
function matches(j: Record<string, unknown>, t: AddressTarget): boolean {
  const num = (v: unknown) => Number(str(v) ?? 0);
  if (t.isRoad) return str(j.rn) === t.name && num(j.buldMnnm) === t.main && num(j.buldSlno) === t.sub;
  const legal = t.name.replace(/\d+동$/, '동'); // 행정동 "안양7동" → 법정동 "안양동"
  return (
    [t.name, legal].some((n) => str(j.emdNm) === n || str(j.liNm) === n) &&
    num(j.lnbrMnnm) === t.main &&
    num(j.lnbrSlno) === t.sub &&
    (str(j.mtYn) === '1') === t.mountain
  );
}

/** 좌표를 물어볼 후보 수. 같은 주소의 첫 건물에 좌표가 없을 때가 있다 */
const MAX_CANDIDATES = 3;

export function createJusoGeocoder(opts: JusoGeocoderOptions) {
  const doFetch = opts.fetch ?? fetch;
  const minInterval = opts.minIntervalMs ?? 300;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  let lastAt = 0;

  async function call(name: keyof typeof JUSO_ENDPOINTS, params: Record<string, string>): Promise<Result<Record<string, unknown>[]>> {
    const wait = lastAt + minInterval - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();

    const body = new URLSearchParams({ ...params, resultType: 'json' });
    let res: Response;
    try {
      res = await doFetch(JUSO_ENDPOINTS[name], {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
      return err({ code: timeout ? 'timeout' : 'network', source: `juso_${name}`, message: timeout ? '시간 초과' : '네트워크 오류' });
    }
    if (!res.ok) return err({ code: 'http', source: `juso_${name}`, status: res.status, message: `HTTP ${res.status}` });

    let json: JusoBody;
    try {
      json = (await res.json()) as JusoBody;
    } catch {
      return err({ code: 'parse', source: `juso_${name}`, message: 'JSON이 아님' });
    }
    const code = json.results?.common?.errorCode ?? '';
    if (code !== '0') {
      const message = json.results?.common?.errorMessage ?? '알 수 없는 오류';
      opts.log?.({ level: 'warn', event: 'juso_error', api: name, code });
      return err({ code: 'api', source: `juso_${name}`, message: `${code} ${message}` });
    }
    return ok(json.results?.juso ?? []);
  }

  async function search(query: string, target: AddressTarget): Promise<Result<Record<string, unknown>[]>> {
    const found = await call('search', { confmKey: opts.searchKey, keyword: query, currentPage: '1', countPerPage: '20' });
    return found.ok ? ok(found.value.filter((j) => matches(j, target))) : found;
  }

  /** 검색 결과 하나 → 좌표. 좌표가 없으면 null */
  async function coordOf(j: Record<string, unknown>): Promise<Result<LatLng | null>> {
    const admCd = str(j.admCd);
    const rnMgtSn = str(j.rnMgtSn);
    const udrtYn = str(j.udrtYn);
    const buldMnnm = str(j.buldMnnm);
    if (!admCd || !rnMgtSn || !udrtYn || !buldMnnm) return ok(null);

    const coord = await call('coord', {
      confmKey: opts.coordKey,
      admCd,
      rnMgtSn,
      udrtYn,
      buldMnnm,
      buldSlno: str(j.buldSlno) ?? '0',
    });
    if (!coord.ok) return coord;
    const c = coord.value[0];
    const x = Number(str(c?.entX));
    const y = Number(str(c?.entY));
    if (!Number.isFinite(x) || !Number.isFinite(y) || x === 0 || y === 0) return ok(null);

    const p = utmkToWgs84(x, y);
    if (!inKorea(p)) {
      opts.log?.({ level: 'warn', event: 'juso_out_of_range' });
      return ok(null);
    }
    return ok(p);
  }

  /** 검색어 하나 → 좌표. 결과가 없으면 not_found, 호출 실패는 err (다음 회차에 다시 한다) */
  async function geocode(query: string): Promise<Result<GeocodeOutcome>> {
    const target = addressTarget(query);
    if (!target) return ok({ kind: 'not_found' });
    const found = await search(query, target);
    if (!found.ok) return found;
    let hits = found.value;
    const renamed = withoutRenamedGu(query);
    if (!hits.length && renamed) {
      const again = await search(renamed, target);
      if (!again.ok) return again;
      // 구를 빼고 물었으므로 여러 구에서 나오면 어느 곳인지 모른다
      if (new Set(again.value.map((j) => str(j.sggNm))).size === 1) hits = again.value;
    }

    for (const j of hits.slice(0, MAX_CANDIDATES)) {
      const p = await coordOf(j);
      if (!p.ok) return p;
      if (p.value) return ok({ kind: 'ok', lat: Math.round(p.value.lat * 1e6) / 1e6, lng: Math.round(p.value.lng * 1e6) / 1e6 });
    }
    return ok({ kind: 'not_found' });
  }

  return { geocode };
}
export type JusoGeocoder = ReturnType<typeof createJusoGeocoder>;
