/**
 * 일정 캘린더 (M8): 달력 칸과 날짜별 일정. 모든 날짜는 KST 기준.
 * 앱 calendar 화면이 쓴다. 회차(notice_rounds)를 받아 시작일에 일정 하나, 청약 접수는 마감일에도 하나를 둔다.
 */
import { roundLabel, type RoundKind } from './labels';

const KST_OFFSET = 9 * 3_600_000;

export interface CalendarRound {
  notice_id: string;
  title: string;
  agency: string;
  kind: RoundKind;
  label: string | null;
  /** ISO 8601 */
  starts_at: string;
  ends_at: string | null;
}

/** 점·목록 색: open(접수 시작), urgent(접수 마감), upcoming(발표·서류 등 다른 일정) */
export type CalendarTone = 'open' | 'urgent' | 'upcoming';

export interface CalendarEvent {
  noticeId: string;
  title: string;
  agency: string;
  /** "청약 접수 시작", "청약 접수 마감", "당첨자 발표" */
  name: string;
  tone: CalendarTone;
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

/** y년 m월에 걸친 회차 → 날짜(1~31)별 일정 (시각순) */
export function calendarEvents(rounds: readonly CalendarRound[], y: number, m: number): Map<number, CalendarEvent[]> {
  const out = new Map<number, CalendarEvent[]>();
  const add = (iso: string, e: Omit<CalendarEvent, 'at'>) => {
    const p = kstParts(iso);
    if (p.y !== y || p.m !== m) return;
    const list = out.get(p.d) ?? [];
    list.push({ ...e, at: new Date(iso).getTime() });
    out.set(p.d, list);
  };
  for (const r of rounds) {
    const base = { noticeId: r.notice_id, title: r.title, agency: r.agency };
    const name = roundLabel(r.kind, r.label);
    const sameDay = !r.ends_at || sameKstDay(r.starts_at, r.ends_at);
    if (r.kind === 'subscription') {
      add(r.starts_at, { ...base, name: sameDay ? name : `${name} 시작`, tone: 'open' });
      if (r.ends_at && !sameDay) add(r.ends_at, { ...base, name: `${name} 마감`, tone: 'urgent' });
    } else {
      add(r.starts_at, { ...base, name, tone: 'upcoming' });
    }
  }
  for (const list of out.values()) list.sort((a, b) => a.at - b.at || a.title.localeCompare(b.title, 'ko'));
  return out;
}

function sameKstDay(a: string, b: string) {
  const x = kstParts(a);
  const y = kstParts(b);
  return x.y === y.y && x.m === y.m && x.d === y.d;
}
