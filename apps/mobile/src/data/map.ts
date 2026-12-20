// 지도 (M8): 열린·예정 공고의 단지 위치. 좌표는 notice_map_points(단지 주소 → 주소정보누리집 좌표)에서 읽는다.
// 자리 잡는 규칙(정확한 좌표 / 시군구 평균 자리 / 위치 미정)은 @homecoming/shared placeOnMap.
import { placeOnMap, sidoNames, type MapPlacement, type MapPointRow } from '@homecoming/shared';
import { useCallback, useEffect, useState } from 'react';

import { supabase, supabaseConfigured } from './supabase';
import { toCard, type ListItem, type NoticeCardRow } from './notices';

export type { MapSpot } from '@homecoming/shared';

export interface MapData extends MapPlacement {
  notices: Map<string, ListItem>;
}

async function fetchMap(now: Date, regions: readonly string[]): Promise<MapData> {
  const nowIso = now.toISOString();
  const [cards, points] = await Promise.all([
    // 목록과 같은 기준: 마감된 공고는 빼고 일정 미정은 남긴다
    supabase.from('notice_cards').select('*').or(`subscription_ends_at.gte.${nowIso},subscription_ends_at.is.null`).limit(2000),
    supabase.from('notice_map_points').select('notice_id, complex_name, lat, lng, region_sido, region_sigungu').limit(5000),
  ]);
  if (cards.error) throw new Error(cards.error.message);
  if (points.error) throw new Error(points.error.message);
  const notices = new Map(((cards.data ?? []) as NoticeCardRow[]).map((r) => [r.id, toCard(r)] as const));
  const sido = regions.length ? new Set(regions.flatMap(sidoNames)) : null;
  return { ...placeOnMap((points.data ?? []) as MapPointRow[], new Set(notices.keys()), sido), notices };
}

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: MapData };

export function useMapData(now: Date, regions: readonly string[]) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const key = regions.join(',');

  useEffect(() => {
    if (!supabaseConfigured) return;
    let alive = true;
    fetchMap(now, key ? key.split(',') : [])
      .then((data) => alive && setState({ status: 'ready', data }))
      .catch(() => alive && setState({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, [now, key, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  if (!supabaseConfigured) return { state: { status: 'error' } as State, retry };
  return { state, retry };
}
