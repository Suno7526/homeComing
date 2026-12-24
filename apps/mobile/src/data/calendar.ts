// 일정 캘린더 데이터 (M8): 접수 시작 또는 마감이 그 달인 공고 → 날짜별 일정. calendar 화면이 쓴다.
// 시작·마감은 공고 전체의 첫 시작과 마지막 마감 (notice_cards). 회차마다의 날짜는 상세에서 본다.
import { calendarEvents, monthRange, type CalendarEvent, type CalendarNotice, type HomeType } from '@homecoming/shared';
import { useEffect, useState } from 'react';

import { toCard, type NoticeCardRow } from './notices';
import { supabase, supabaseConfigured } from './supabase';

/** 한 번에 받는 줄 수 (서버 상한과 같다). 더 있으면 이어서 받는다 */
const PAGE = 1000;
const MAX_PAGES = 5;

async function fetchMonth(y: number, m: number): Promise<CalendarNotice[]> {
  const { from, to } = monthRange(y, m);
  const rows: NoticeCardRow[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await supabase
      .from('notice_cards')
      .select('*')
      .or(`and(subscription_starts_at.gte.${from},subscription_starts_at.lt.${to}),and(subscription_ends_at.gte.${from},subscription_ends_at.lt.${to})`)
      // 쪽을 나눠도 빠지거나 겹치지 않게 순서를 하나로 정한다
      .order('subscription_ends_at')
      .order('id')
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as NoticeCardRow[]));
    if ((data ?? []).length < PAGE) break;
  }
  return rows.map((r) => {
    const { agency, types } = toCard(r);
    return { id: r.id, title: r.title, agency, types, starts_at: r.subscription_starts_at, ends_at: r.subscription_ends_at, announce_date: r.announce_date ?? null };
  });
}

export type MonthState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; events: Map<number, CalendarEvent[]> };

/** y년 m월 일정. only가 있으면 그 공고들만 (관심만 보기), homeTypes가 있으면 그 유형만 */
export function useCalendarMonth(y: number, m: number, only: readonly string[] | null, homeTypes: readonly HomeType[] = []): MonthState & { retry: () => void } {
  const key = `${y}-${m}`;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; notices: CalendarNotice[] | null } | null>(null);
  useEffect(() => {
    if (!supabaseConfigured) return;
    let alive = true;
    fetchMonth(y, m)
      .then((notices) => alive && setResult({ key, notices }))
      .catch(() => alive && setResult({ key, notices: null }));
    return () => {
      alive = false;
    };
  }, [key, y, m, attempt]);
  const retry = () => setAttempt((a) => a + 1);
  if (!supabaseConfigured) return { status: 'error', retry };
  const current = result?.key === key ? result : null;
  if (!current) return { status: 'loading', retry };
  if (!current.notices) return { status: 'error', retry };
  const set = only ? new Set(only) : null;
  const notices = current.notices.filter((n) => (!set || set.has(n.id)) && (homeTypes.length === 0 || n.types.some((t) => homeTypes.includes(t))));
  return { status: 'ready', events: calendarEvents(notices, y, m), retry };
}
