// 지도 (M8): 열린·예정 공고의 단지 위치. 좌표는 notice_map_points(단지 주소 → 주소정보누리집 좌표)에서 읽는다.
// 자리 잡는 규칙(정확한 좌표 / 시군구 평균 자리 / 위치 미정)은 @homecoming/shared placeOnMap.
import { openNoticesFilter, placeOnMap, sidoNames, type MapPlacement, type HomeType, type MapPointRow } from '@homecoming/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { supabase, supabaseConfigured } from './supabase';
import { withChances } from './chance';
import { toCard, type ListItem, type NoticeCardRow } from './notices';

export type { MapSpot } from '@homecoming/shared';

export interface MapData extends MapPlacement {
  notices: Map<string, ListItem>;
}

interface Raw {
  notices: Map<string, ListItem>;
  points: MapPointRow[];
}

async function fetchMap(now: Date): Promise<Raw> {
  const [cards, points] = await Promise.all([
    // 목록과 같은 기준: 마감된 공고와 오래된 일정 미정 공고는 뺀다
    supabase.from('notice_cards').select('*').or(openNoticesFilter(now)).limit(2000),
    supabase.from('notice_map_points').select('notice_id, complex_name, lat, lng, region_sido, region_sigungu').limit(5000),
  ]);
  if (cards.error) throw new Error(cards.error.message);
  if (points.error) throw new Error(points.error.message);
  const notices = new Map((await withChances(((cards.data ?? []) as NoticeCardRow[]).map(toCard))).map((n) => [n.id, n] as const));
  return { notices, points: (points.data ?? []) as MapPointRow[] };
}

/** 고른 지역·유형의 공고만 지도에 놓는다. 유형을 바꿔도 다시 받지 않는다 */
function place({ notices, points }: Raw, regions: readonly string[], types: readonly HomeType[]): MapData {
  const sido = regions.length ? new Set(regions.flatMap(sidoNames)) : null;
  const include = new Set([...notices.values()].filter((n) => types.length === 0 || n.types.some((t) => types.includes(t))).map((n) => n.id));
  return { ...placeOnMap(points, include, sido), notices };
}

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: MapData };

export function useMapData(now: Date, regions: readonly string[], types: readonly HomeType[] = []) {
  const [raw, setState] = useState<{ status: 'loading' } | { status: 'error' } | { status: 'ready'; data: Raw }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const regionKey = regions.join(',');
  const typeKey = types.join(',');
  const state = useMemo<State>(
    () =>
      raw.status === 'ready'
        ? { status: 'ready', data: place(raw.data, regionKey ? regionKey.split(',') : [], typeKey ? (typeKey.split(',') as HomeType[]) : []) }
        : raw,
    [raw, regionKey, typeKey],
  );

  useEffect(() => {
    if (!supabaseConfigured) return;
    let alive = true;
    fetchMap(now)
      .then((data) => alive && setState({ status: 'ready', data }))
      .catch(() => alive && setState({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, [now, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  if (!supabaseConfigured) return { state: { status: 'error' } as State, retry };
  return { state, retry };
}
