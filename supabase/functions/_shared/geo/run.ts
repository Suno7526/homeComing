// 좌표가 아직 없는 단지 주소를 조금씩 좌표로 바꿔 저장한다. 수집(ingest) 뒤에 따로 돈다 (Edge Function geocode).
// 호출 실패(네트워크·API 오류)는 저장하지 않아 다음 회차에 다시 한다. 결과 없음·건물번호 없음은 저장해서 30일 동안 다시 묻지 않는다.
import type { Logger, Result } from '../ingest/types.ts';
import { geocodeQuery } from './address.ts';
import type { GeocodeOutcome } from './juso.ts';

export type GeoStatus = 'ok' | 'not_found' | 'skipped';

export interface GeoPointRow {
  address: string;
  query: string | null;
  status: GeoStatus;
  lat: number | null;
  lng: number | null;
}

export interface GeoStore {
  pending(limit: number): Promise<Result<string[]>>;
  save(rows: GeoPointRow[]): Promise<Result<number>>;
}

export interface GeoStats {
  pending: number;
  ok: number;
  not_found: number;
  skipped: number;
  failed: number;
  saved: number;
}

export async function runGeocode(
  store: GeoStore,
  geocoder: { geocode(query: string): Promise<Result<GeocodeOutcome>> },
  log: Logger,
  opts: { limit: number; deadline: number; now?: () => number },
): Promise<GeoStats> {
  const now = opts.now ?? Date.now;
  const stats: GeoStats = { pending: 0, ok: 0, not_found: 0, skipped: 0, failed: 0, saved: 0 };
  const pending = await store.pending(opts.limit);
  if (!pending.ok) {
    log({ level: 'error', event: 'geo_pending_failed', message: pending.error.message });
    stats.failed = 1;
    return stats;
  }
  stats.pending = pending.value.length;

  const rows: GeoPointRow[] = [];
  // 같은 검색어는 한 번만 묻는다 (표기만 다른 같은 주소)
  const byQuery = new Map<string, GeocodeOutcome>();
  let failedInRow = 0;

  for (const address of pending.value) {
    if (now() > opts.deadline) break;
    const query = geocodeQuery(address);
    if (!query) {
      rows.push({ address, query: null, status: 'skipped', lat: null, lng: null });
      stats.skipped++;
      continue;
    }
    let outcome = byQuery.get(query);
    if (!outcome) {
      const r = await geocoder.geocode(query);
      if (!r.ok) {
        stats.failed++;
        failedInRow++;
        log({ level: 'warn', event: 'geo_failed', code: r.error.code, source: r.error.source });
        // 키가 틀렸거나 서비스가 내려간 경우 계속 두드리지 않는다
        if (failedInRow >= 3) break;
        continue;
      }
      failedInRow = 0;
      outcome = r.value;
      byQuery.set(query, outcome);
    }
    if (outcome.kind === 'ok') {
      rows.push({ address, query, status: 'ok', lat: outcome.lat, lng: outcome.lng });
      stats.ok++;
    } else {
      rows.push({ address, query, status: 'not_found', lat: null, lng: null });
      stats.not_found++;
    }
  }

  if (rows.length) {
    const saved = await store.save(rows);
    if (saved.ok) stats.saved = saved.value;
    else log({ level: 'error', event: 'geo_save_failed', message: saved.error.message });
  }
  log({ level: 'info', event: 'geo_done', ...stats });
  return stats;
}
