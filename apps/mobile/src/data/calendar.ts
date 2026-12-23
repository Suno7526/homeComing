// 일정 캘린더 데이터 (M8): 한 달에 걸친 회차(시작 또는 마감이 그 달) → 날짜별 일정. calendar 화면이 쓴다.
import { agencyShort, calendarEvents, homeTypesOf, monthRange, type CalendarEvent, type CalendarRound, type HomeType, type RoundKind } from '@homecoming/shared';
import { useEffect, useState } from 'react';

import { supabase, supabaseConfigured } from './supabase';

interface Row {
  notice_id: string;
  title: string;
  source: string;
  agency_name: string | null;
  kind: RoundKind;
  label: string | null;
  starts_at: string;
  ends_at: string | null;
}

/** 한 번에 받는 줄 수 (서버 상한과 같다). 더 있으면 이어서 받는다 */
const PAGE = 1000;
const MAX_PAGES = 5;

/** 주소가 너무 길어지지 않게 나눠 묻는 공고 수 */
const TYPE_CHUNK = 100;

/** 공고 id → 공급 유형·주택 종류 (캘린더 뷰에는 유형이 없다) */
async function fetchTypes(ids: readonly string[]): Promise<Map<string, { supplyType: string | null; houseType: string | null }>> {
  const chunks = Array.from({ length: Math.ceil(ids.length / TYPE_CHUNK) }, (_, i) => ids.slice(i * TYPE_CHUNK, (i + 1) * TYPE_CHUNK));
  const pages = await Promise.all(chunks.map((c) => supabase.from('notice_cards').select('id, supply_type, house_type').in('id', c)));
  const out = new Map<string, { supplyType: string | null; houseType: string | null }>();
  for (const { data, error } of pages) {
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as { id: string; supply_type: string | null; house_type: string | null }[]) out.set(r.id, { supplyType: r.supply_type, houseType: r.house_type });
  }
  return out;
}

async function fetchMonth(y: number, m: number): Promise<CalendarRound[]> {
  const { from, to } = monthRange(y, m);
  const rows: Row[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await supabase
      .from('calendar_rounds')
      .select('notice_id, title, source, agency_name, kind, label, starts_at, ends_at')
      .or(`and(starts_at.gte.${from},starts_at.lt.${to}),and(ends_at.gte.${from},ends_at.lt.${to})`)
      // 쪽을 나눠도 빠지거나 겹치지 않게 순서를 하나로 정한다
      .order('starts_at')
      .order('notice_id')
      .order('kind')
      .order('label')
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < PAGE) break;
  }
  const types = await fetchTypes([...new Set(rows.map((r) => r.notice_id))]);
  return rows.map((r) => ({
    notice_id: r.notice_id,
    title: r.title,
    agency: agencyShort(r.source, r.agency_name),
    types: homeTypesOf({ ...(types.get(r.notice_id) ?? { supplyType: null, houseType: null }), title: r.title }),
    kind: r.kind,
    label: r.label,
    starts_at: r.starts_at,
    ends_at: r.ends_at,
  }));
}

export type MonthState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; events: Map<number, CalendarEvent[]> };

/** y년 m월 일정. only가 있으면 그 공고들만 (관심만 보기), homeTypes가 있으면 그 유형만 */
export function useCalendarMonth(y: number, m: number, only: readonly string[] | null, homeTypes: readonly HomeType[] = []): MonthState & { retry: () => void } {
  const key = `${y}-${m}`;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; rounds: CalendarRound[] | null } | null>(null);
  useEffect(() => {
    if (!supabaseConfigured) return;
    let alive = true;
    fetchMonth(y, m)
      .then((rounds) => alive && setResult({ key, rounds }))
      .catch(() => alive && setResult({ key, rounds: null }));
    return () => {
      alive = false;
    };
  }, [key, y, m, attempt]);
  const retry = () => setAttempt((a) => a + 1);
  if (!supabaseConfigured) return { status: 'error', retry };
  const current = result?.key === key ? result : null;
  if (!current) return { status: 'loading', retry };
  if (!current.rounds) return { status: 'error', retry };
  const set = only ? new Set(only) : null;
  const rounds = current.rounds.filter((r) => (!set || set.has(r.notice_id)) && (homeTypes.length === 0 || r.types.some((t) => homeTypes.includes(t))));
  return { status: 'ready', events: calendarEvents(rounds, y, m), retry };
}
