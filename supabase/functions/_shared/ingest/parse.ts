// 공공 API 응답의 날짜·금액·주소를 읽는 순수 함수. 모르는 값은 추측하지 않고 null로 둔다.
import type { ScheduleKind } from './types.ts';

export function cleanText(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

/** YYYYMMDD · YYYY.MM.DD · YYYY-MM-DD → YYYY-MM-DD. 달력에 없는 날짜는 null */
export function parseDate(v: unknown): string | null {
  const s = cleanText(v);
  if (!s) return null;
  const m = /^(\d{4})[.\-/]?(\d{2})[.\-/]?(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // LH는 미정 날짜를 9999.12.31로 보낸다
  if (y >= 9000) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function parseTime(v: string | undefined): string | null {
  if (!v) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

export function kstStart(date: string | null, time?: string | null): string | null {
  return date ? `${date}T${time ?? '00:00'}:00+09:00` : null;
}

export function kstEnd(date: string | null, time?: string | null): string | null {
  if (!date) return null;
  return time ? `${date}T${time}:00+09:00` : `${date}T23:59:59+09:00`;
}

export interface DateTimePoint {
  date: string;
  time: string | null;
}

/** "2026.09.30 10:00 ~ 2026.09.30 16:10" 같은 LH 신청일시 */
export function parseDateTimeRange(v: unknown): { start: DateTimePoint; end: DateTimePoint } | null {
  const s = cleanText(v);
  if (!s) return null;
  const parts = s.split('~').map((p) => p.trim());
  if (parts.length !== 2) return null;
  const points = parts.map((p) => {
    const [d, t] = p.split(/\s+/);
    const date = parseDate(d);
    return date ? { date, time: parseTime(t) } : null;
  });
  const [start, end] = points;
  return start && end ? { start, end } : null;
}

/** 금액(원). 숫자로 못 읽는 글("공고문 참조")은 note로 남긴다 */
export function parseAmount(v: unknown): { value: number | null; note: string | null } {
  if (typeof v === 'number') {
    return Number.isFinite(v) && v >= 0 ? { value: v, note: null } : { value: null, note: null };
  }
  const s = cleanText(v);
  if (!s) return { value: null, note: null };
  const digits = s.replace(/[,\s]/g, '').replace(/원$/, '');
  if (/^\d+$/.test(digits)) return { value: Number(digits), note: null };
  return { value: null, note: s };
}

/** 정수·소수. "49.86~59.92" 같은 범위는 첫 값 */
export function parseNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = cleanText(v);
  if (!s) return null;
  const m = /^(\d+(?:\.\d+)?)/.exec(s.replace(/,/g, ''));
  return m ? Number(m[1]) : null;
}

/** 도로명·지번 주소의 앞 토큰으로 시도·시군구를 읽는다. "수원시 권선구"처럼 구가 있는 시는 합친다 */
export function parseRegion(address: unknown): { sido: string | null; sigungu: string | null } {
  const s = cleanText(address);
  if (!s) return { sido: null, sigungu: null };
  const [sido, second, third] = s.split(/\s+/);
  let sigungu: string | null = null;
  if (second && /(시|군|구)$/.test(second)) {
    sigungu = second.endsWith('시') && third && /구$/.test(third) ? `${second} ${third}` : second;
  }
  return { sido: sido ?? null, sigungu };
}

/** 제목과 접수일 유무로 일정 종류를 정한다 */
export function inferSchedule(title: string, hasSubscriptionDates: boolean): { kind: ScheduleKind; earlyClose: boolean } {
  if (/소진/.test(title)) return { kind: 'until_notice', earlyClose: true };
  if (/선착순/.test(title)) return { kind: 'rolling', earlyClose: true };
  if (/상시|수시/.test(title)) return { kind: 'rolling', earlyClose: false };
  return { kind: hasSubscriptionDates ? 'fixed' : 'tbd', earlyClose: false };
}

/** 쿼리스트링에서 값 하나. URL 파싱이 안 되면 정규식으로 */
export function queryParam(url: unknown, name: string): string | null {
  const s = cleanText(url);
  if (!s) return null;
  const m = new RegExp(`[?&]${name}=([^&#]*)`).exec(s);
  return m && m[1] ? decodeURIComponent(m[1]) : null;
}

export function minOf(values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number');
  return nums.length ? Math.min(...nums) : null;
}

export function sumOf(values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number');
  return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
}
