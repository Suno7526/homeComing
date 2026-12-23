// 알림 시점 (M7). DB enum push_offset과 같은 값. 보내는 시각은 migrations/20261220000300_push.sql이 정한다.
export type PushOffset = 'd3' | 'd1' | 'd0' | 'close_d1';

export const PUSH_OFFSETS: readonly { value: PushOffset; label: string; hint: string; short: string }[] = [
  { value: 'd3', label: '접수 3일 전', hint: '오전 10시 · 서류 챙길 시간', short: '3일 전' },
  { value: 'd1', label: '접수 전날', hint: '오전 10시', short: '전날' },
  { value: 'd0', label: '접수 당일', hint: '오전 9시', short: '당일' },
  { value: 'close_d1', label: '마감 전날', hint: '오전 10시 · 아직 신청 전이라면', short: '마감 전날' },
];

/** 서버 기본값과 같다 (push_preferences.default_offsets) */
export const DEFAULT_PUSH_OFFSETS: readonly PushOffset[] = ['d1', 'd0', 'close_d1'];

/** 알림 보내지 않는 시간 안내 (서버 private.push_daytime과 같은 21~08시) */
export const QUIET_HOURS_NOTE = '밤 9시부터 아침 8시까지는 보내지 않아요';

/** "전날 · 당일 · 마감 전날" (정해진 순서로) */
export function offsetSummary(offsets: readonly PushOffset[]): string {
  const picked = PUSH_OFFSETS.filter((o) => offsets.includes(o.value));
  return picked.length ? picked.map((o) => o.short).join(' · ') : '알림 없음';
}

const DAY = 86_400_000;
const KST = 9 * 3_600_000;
/** KST 날짜에서 며칠 뒤 몇 시 */
const kstAt = (iso: string, days: number, hour: number) => (Math.floor((new Date(iso).getTime() + KST) / DAY) + days) * DAY - KST + hour * 3_600_000;

/** 고른 시점 가운데 아직 보낼 것이 남은 것. 서버 private.recompute_pushes와 같은 규칙 */
export function remainingOffsets(offsets: readonly PushOffset[], startsAt: string | null, endsAt: string | null, now: Date): PushOffset[] {
  const at: Record<PushOffset, number | null> = {
    d3: startsAt ? kstAt(startsAt, -3, 10) : null,
    d1: startsAt ? kstAt(startsAt, -1, 10) : null,
    d0: startsAt ? kstAt(startsAt, 0, 9) : null,
    close_d1: endsAt ? kstAt(endsAt, -1, 10) : null,
  };
  return normalizeOffsets(offsets).filter((o) => {
    const t = at[o];
    return t !== null && t > now.getTime() && !(o === 'close_d1' && startsAt !== null && t < new Date(startsAt).getTime());
  });
}

/** 정해진 순서로 정렬하고 중복을 없앤다 */
export function normalizeOffsets(offsets: readonly string[]): PushOffset[] {
  return PUSH_OFFSETS.map((o) => o.value).filter((v) => offsets.includes(v));
}
