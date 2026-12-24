/**
 * 일정 캘린더 (M8): 달력 칸과 날짜별 일정. 모든 날짜는 KST 기준.
 * 공고마다 접수 시작일 하나, 마감일 하나만 둔다 (회차·발표·서류·계약은 상세에서 본다).
 */
import type { HomeType } from './labels';

const KST_OFFSET = 9 * 3_600_000;

export interface CalendarNotice {
  id: string;
  title: string;
  agency: string;
  /** 주택 유형 필터용 */
  types: readonly HomeType[];
  /** 공고 전체의 첫 접수 시작·마지막 마감 (ISO 8601) */
  starts_at: string | null;
  ends_at: string | null;
  /** 같은 공고가 여러 번 올라왔을 때 최신 것을 고르는 기준 (YYYY-MM-DD) */
  announce_date: string | null;
}

/** 점·목록 색: open(접수 시작), urgent(접수 마감) */
export type CalendarTone = 'open' | 'urgent';

/** 하루 목록 순서: 놓치면 안 되는 마감 → 시작 */
const TONE_ORDER: Record<CalendarTone, number> = { urgent: 0, open: 1 };

export interface CalendarEvent {
  noticeId: string;
  title: string;
  agency: string;
  tone: CalendarTone;
  /** 시작과 마감이 같은 날 (마감 하나로 보인다) */
  oneDay: boolean;
  /** 정렬용 시각 (ms) */
  at: number;
}

/** KST 날짜 부분 */
export function kstParts(iso: string): { y: number; m: number; d: number } {
  const t = new Date(new Date(iso).getTime() + KST_OFFSET);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** 그 달의 KST 시작·끝 (조회 범위, ISO). 끝은 다음 달 1일 0시 (미포함) */
export function monthRange(y: number, m: number): { from: string; to: string } {
  const from = new Date(Date.UTC(y, m - 1, 1) - KST_OFFSET).toISOString();
  const to = new Date(Date.UTC(y, m, 1) - KST_OFFSET).toISOString();
  return { from, to };
}

/** 일요일부터 시작하는 주 단위 칸. 그 달이 아닌 칸은 null */
export function monthGrid(y: number, m: number): (number | null)[][] {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array<null>(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const CORRECTION = /^\s*\[[^\]]*(?:정정|변경|연장)[^\]]*\]\s*/;

/** 정정공고가 새 번호로 다시 올라오면 같은 집이 여러 번 나온다 → 기관·제목(정정 표시 제외)·접수 기간이 같으면 최신 공고 하나만 */
export function dedupeCalendar(notices: readonly CalendarNotice[]): CalendarNotice[] {
  const kept = new Map<string, CalendarNotice>();
  for (const n of notices) {
    let title = n.title;
    while (CORRECTION.test(title)) title = title.replace(CORRECTION, '');
    const key = [n.agency, title.replace(/\s+/g, ''), dayOf(n.starts_at), dayOf(n.ends_at)].join('|');
    const before = kept.get(key);
    if (!before || (n.announce_date ?? '') > (before.announce_date ?? '')) kept.set(key, n);
  }
  return [...kept.values()];
}

/** y년 m월의 날짜(1~31)별 일정 (마감 → 시작, 그 안에서 시각순) */
export function calendarEvents(notices: readonly CalendarNotice[], y: number, m: number): Map<number, CalendarEvent[]> {
  const out = new Map<number, CalendarEvent[]>();
  const add = (iso: string, n: CalendarNotice, tone: CalendarTone, oneDay: boolean) => {
    const p = kstParts(iso);
    if (p.y !== y || p.m !== m) return;
    const list = out.get(p.d) ?? [];
    list.push({ noticeId: n.id, title: n.title, agency: n.agency, tone, oneDay, at: new Date(iso).getTime() });
    out.set(p.d, list);
  };
  for (const n of dedupeCalendar(notices)) {
    const oneDay = !!n.starts_at && dayOf(n.starts_at) === dayOf(n.ends_at);
    if (n.starts_at && !oneDay) add(n.starts_at, n, 'open', false);
    if (n.ends_at) add(n.ends_at, n, 'urgent', oneDay);
  }
  for (const list of out.values()) list.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || a.at - b.at || a.title.localeCompare(b.title, 'ko'));
  return out;
}

function dayOf(iso: string | null): string {
  return iso ? Object.values(kstParts(iso)).join('-') : '';
}
