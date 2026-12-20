// 일정 캘린더 데이터 (M8): 한 달에 걸친 회차(시작 또는 마감이 그 달) → 날짜별 일정. calendar 화면이 쓴다.
import { agencyShort, calendarEvents, monthRange, type CalendarEvent, type CalendarRound, type RoundKind } from '@homecoming/shared';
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

/** 한 달 조회 상한 (지금 데이터로 달마다 수백 건) */
const LIMIT = 2000;

async function fetchMonth(y: number, m: number): Promise<CalendarRound[]> {
  const { from, to } = monthRange(y, m);
  const { data, error } = await supabase
    .from('calendar_rounds')
    .select('notice_id, title, source, agency_name, kind, label, starts_at, ends_at')
    .or(`and(starts_at.gte.${from},starts_at.lt.${to}),and(ends_at.gte.${from},ends_at.lt.${to})`)
    .order('starts_at')
    .limit(LIMIT);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((r) => ({
    notice_id: r.notice_id,
    title: r.title,
    agency: agencyShort(r.source, r.agency_name),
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

/** y년 m월 일정. only가 있으면 그 공고들만 (관심만 보기) */
export function useCalendarMonth(y: number, m: number, only: readonly string[] | null): MonthState & { retry: () => void } {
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
  const rounds = set ? current.rounds.filter((r) => set.has(r.notice_id)) : current.rounds;
  return { status: 'ready', events: calendarEvents(rounds, y, m), retry };
}
