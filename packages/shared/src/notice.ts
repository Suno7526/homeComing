/**
 * 공고 단계와 D-day 문구. 화면(카드·배지·타임라인)이 같은 규칙을 쓰도록 여기 둔다.
 * 날짜는 모두 KST 달력 기준. 기준 문서: /DESIGN.md (3절 상태 색, 6절 문구 톤)
 */

import type { RoundKind } from './labels';

const KST_OFFSET = 9 * 3_600_000;
const DAY = 86_400_000;

/** KST 달력 날짜 번호 (일 단위 차이 계산용) */
export function kstDay(d: Date): number {
  return Math.floor((d.getTime() + KST_OFFSET) / DAY);
}

/** upcoming: 접수 예정, open: 접수 중, urgent: 마감 3일 이내, closed: 마감, unknown: 일정 미정 */
export type NoticePhase = 'upcoming' | 'open' | 'urgent' | 'closed' | 'unknown';

/** 마감까지 이 일수 이하면 임박 (D-3 ~ 오늘) */
export const URGENT_DAYS = 3;

export interface NoticeSchedule {
  /** ISO 8601 */
  startsAt: string | null;
  endsAt: string | null;
}

export interface DdayInfo {
  phase: NoticePhase;
  /** 배지 글자: "D-2", "오늘 마감", "접수 중", "D-5 시작", "마감", "일정 미정" */
  label: string;
  /** 보조 문장 (해요체): "모레 마감이에요" */
  hint: string;
  /** 기준 날까지 남은 일수 (open·urgent는 마감까지, upcoming은 시작까지). 모르면 null */
  days: number | null;
}

function relative(days: number): string {
  if (days === 0) return '오늘';
  if (days === 1) return '내일';
  if (days === 2) return '모레';
  return `${days}일 뒤`;
}

function parse(iso: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function ddayInfo(s: NoticeSchedule, now: Date): DdayInfo {
  const start = parse(s.startsAt);
  const end = parse(s.endsAt);
  const t = now.getTime();

  if (end && t > end.getTime()) return { phase: 'closed', label: '마감', hint: '접수가 끝났어요', days: null };

  if (start && t < start.getTime()) {
    const days = kstDay(start) - kstDay(now);
    return {
      phase: 'upcoming',
      label: days === 0 ? '오늘 시작' : `D-${days} 시작`,
      hint: `${relative(days)} 접수를 시작해요`,
      days,
    };
  }

  if (end) {
    const days = kstDay(end) - kstDay(now);
    if (days <= URGENT_DAYS) {
      return { phase: 'urgent', label: days === 0 ? '오늘 마감' : `D-${days}`, hint: `${relative(days)} 마감이에요`, days };
    }
    return { phase: 'open', label: '접수 중', hint: `${relative(days)} 마감이에요`, days };
  }

  if (start) return { phase: 'open', label: '접수 중', hint: '마감일은 공고문을 확인해 주세요', days: null };
  return { phase: 'unknown', label: '일정 미정', hint: '일정이 나오면 알려드릴게요', days: null };
}

// ───────── 타임라인 ─────────

export type StepState = 'done' | 'current' | 'next';

export interface TimelineInput {
  label: string;
  startsAt: string | null;
  endsAt: string | null;
  /** 날짜가 없을 때 보여 줄 말 (기본 "일정 미정") */
  note?: string | null;
}

export interface TimelineStep extends TimelineInput {
  state: StepState;
}

/**
 * 회차를 시간순으로 놓고 지금 단계를 하나 고른다.
 * 진행 중인 단계가 있으면 그것, 없으면 다음에 올 첫 단계가 current. 날짜가 없는 단계는 뒤로 보낸다.
 */
export function timelineSteps(rounds: readonly TimelineInput[], now: Date): TimelineStep[] {
  const t = now.getTime();
  const key = (r: TimelineInput) => parse(r.startsAt)?.getTime() ?? parse(r.endsAt)?.getTime() ?? Number.POSITIVE_INFINITY;
  const sorted = [...rounds].sort((a, b) => key(a) - key(b));
  const endOf = (r: TimelineInput) => (parse(r.endsAt) ?? parse(r.startsAt))?.getTime() ?? null;

  let current = sorted.findIndex((r) => {
    const s = parse(r.startsAt)?.getTime();
    const e = endOf(r);
    return s !== undefined && e !== null && s <= t && t <= e;
  });
  if (current < 0) current = sorted.findIndex((r) => key(r) > t);

  return sorted.map((r, i) => {
    const e = endOf(r);
    const state: StepState = i === current ? 'current' : e !== null && e < t ? 'done' : 'next';
    return { ...r, state };
  });
}

export interface RoundLike {
  id: string;
  kind: RoundKind;
  label: string | null;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  raw_text?: string | null;
}

/** 날짜 없는 당첨자 발표 회차는 raw_text에 앱용 안내 문구("접수하고 2개월 안에 따로 알려줘요")가 들어 있다 (lh.ts lhWinnerNote) */
export function roundNote(r: RoundLike): string | null {
  return r.kind === 'winner' && !r.starts_at && !r.ends_at ? (r.raw_text ?? null) : null;
}

/**
 * 당첨자 발표 회차가 없을 때만 공고문 PDF에서 읽은 발표 일시(notice_pdf_schedule)를 공통 회차로 붙인다.
 * 수집한 회차가 있으면 그것이 우선이다. 타임라인은 날짜순으로 다시 놓으니 순서는 맨 뒤로 둔다.
 */
export function withPdfWinner<R extends RoundLike>(rounds: readonly R[], winnerAt: string | null | undefined): (R | RoundLike)[] {
  if (!winnerAt || rounds.some((r) => r.kind === 'winner')) return [...rounds];
  const last = rounds.reduce((m, r) => Math.max(m, r.sort_order), -1);
  return [...rounds, { id: 'pdf-winner', kind: 'winner', label: null, starts_at: winnerAt, ends_at: null, sort_order: last + 1 }];
}

/** 일정 미정(원문 확인) 공고는 게시 후 이 일수가 지나면 목록·추천·지도에서 숨긴다 */
export const TBD_HIDE_DAYS = 60;

/**
 * 아직 볼 만한 공고만 남기는 PostgREST `or` 필터 (notice_cards 기준).
 * - 마감이 지나지 않은 공고
 * - 마감을 모르는 공고 중: 상시·공고 시까지 모집(tbd 아님), 게시 후 TBD_HIDE_DAYS일 안, 게시일이 없으면 처음 본 지 그 안
 */
export function openNoticesFilter(now: Date): string {
  const nowIso = now.toISOString();
  const cutoffMs = now.getTime() - TBD_HIDE_DAYS * DAY;
  const cutoffDate = new Date(cutoffMs + KST_OFFSET).toISOString().slice(0, 10);
  const cutoffIso = new Date(cutoffMs).toISOString();
  return (
    `subscription_ends_at.gte.${nowIso},` +
    `and(subscription_ends_at.is.null,or(schedule_kind.neq.tbd,announce_date.gte.${cutoffDate},and(announce_date.is.null,first_seen_at.gte.${cutoffIso})))`
  );
}
