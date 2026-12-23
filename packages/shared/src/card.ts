// 카드·홈·상세가 함께 쓰는 짧은 표기와 달력 계산 (날짜는 모두 KST)
import { kstDay } from './notice';

/** 원 → "12.6만" / "2,491만" / "2억 143만". 100만 원 아래(월세)만 소수 한 자리 */
export function compactWon(won: number): string {
  if (won < 10_000) return `${Math.round(won).toLocaleString('ko-KR')}`;
  if (won < 1_000_000) return `${(Math.round(won / 1_000) / 10).toLocaleString('ko-KR')}만`;
  const man = Math.round(won / 10_000);
  const eok = Math.floor(man / 10_000);
  const rest = man % 10_000;
  if (!eok) return `${man.toLocaleString('ko-KR')}만`;
  return rest ? `${eok}억 ${rest.toLocaleString('ko-KR')}만` : `${eok}억`;
}

export interface PriceInput {
  deposit: number | null;
  depositMax?: number | null;
  rent: number | null;
  rentMax?: number | null;
  sale?: number | null;
  saleMax?: number | null;
}

export interface PriceText {
  /** 가장 크게: "월 12.6만원~" */
  main: string;
  /** 그 아래: "보증금 3,365만원~" */
  sub: string | null;
  /** 금액을 하나도 모른다 */
  unknown: boolean;
}

const text = (min: number, max: number | null | undefined) => `${compactWon(min)}원${max != null && max > min ? '~' : ''}`;

/** 좁은 칸용: 큰 글자에는 금액만, 이름은 아래로. "2억 143만원~" / "보증금" */
export function priceColumn(p: PriceInput): PriceText {
  const t = priceText(p);
  const m = /^(보증금|전세|분양가) (.+)$/.exec(t.main);
  return m ? { main: m[2] ?? t.main, sub: m[1] === '전세' ? '전세금' : (m[1] ?? null), unknown: false } : t;
}

/** 매달 내는 돈을 먼저. 전세는 전세금, 분양은 분양가 */
export function priceText(p: PriceInput): PriceText {
  if (p.sale != null) return { main: `분양가 ${text(p.sale, p.saleMax)}`, sub: null, unknown: false };
  const deposit = p.deposit === null ? null : text(p.deposit, p.depositMax);
  if (p.rent !== null && (p.rent > 0 || (p.rentMax ?? 0) > 0)) {
    return { main: `월 ${text(p.rent, p.rentMax)}`, sub: deposit ? `보증금 ${deposit}` : '보증금은 공고문 확인', unknown: false };
  }
  if (deposit) {
    return p.rent === 0 ? { main: `전세 ${deposit}`, sub: '월세 없음', unknown: false } : { main: `보증금 ${deposit}`, sub: null, unknown: false };
  }
  return { main: '금액은 공고문 확인', sub: null, unknown: true };
}

const DAY = 86_400_000;
const KST_OFFSET = 9 * 3_600_000;
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];

export interface DayCell {
  /** KST 날짜 번호 (kstDay) */
  key: number;
  /** 월 */
  month: number;
  /** 일 */
  date: number;
  /** "수" */
  weekday: string;
}

export function dayCell(key: number): DayCell {
  const d = new Date(key * DAY);
  return { key, month: d.getUTCMonth() + 1, date: d.getUTCDate(), weekday: WEEKDAY[d.getUTCDay()] ?? '' };
}

/** 오늘부터 n일과 그날 마감하는 공고 수 (이미 지난 마감은 세지 않는다) */
export function closingDays(endsAt: readonly (string | null)[], now: Date, n = 7): (DayCell & { count: number })[] {
  const today = kstDay(now);
  const count = new Map<number, number>();
  for (const iso of endsAt) {
    if (!iso) continue;
    const end = new Date(iso);
    if (end < now) continue;
    const k = kstDay(end);
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  return Array.from({ length: n }, (_, i) => ({ ...dayCell(today + i), count: count.get(today + i) ?? 0 }));
}

export interface PeriodDay extends DayCell {
  on: boolean;
  first: boolean;
  last: boolean;
}

/** 접수 기간을 일~토 줄로. 시작·끝을 모르거나 두 줄을 넘으면 null (그때는 타임라인만 보여 준다) */
export function periodWeeks(startsAt: string | null, endsAt: string | null): PeriodDay[][] | null {
  if (!startsAt || !endsAt) return null;
  const from = kstDay(new Date(startsAt));
  const to = kstDay(new Date(endsAt));
  if (!(to >= from)) return null;
  const sunday = from - new Date(from * DAY).getUTCDay();
  const weeks = Math.floor((to - sunday) / 7) + 1;
  if (weeks > 2) return null;
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => {
      const key = sunday + w * 7 + i;
      return { ...dayCell(key), on: key >= from && key <= to, first: key === from, last: key === to };
    }),
  );
}

/** "1월 3일" (KST) */
export function shortDate(iso: string): string {
  const d = new Date(new Date(iso).getTime() + KST_OFFSET);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}

/** "1월 3일부터 6일까지 받아요". 달이 바뀌면 끝 날짜에도 달을 붙인다 */
export function periodText(startsAt: string, endsAt: string): string {
  const a = dayCell(kstDay(new Date(startsAt)));
  const b = dayCell(kstDay(new Date(endsAt)));
  if (a.key === b.key) return `${a.month}월 ${a.date}일 하루만 받아요`;
  return `${a.month}월 ${a.date}일부터 ${a.month === b.month ? '' : `${b.month}월 `}${b.date}일까지 받아요`;
}

export const ART_KINDS = ['twin', 'slab', 'tower', 'village', 'court'] as const;
export const ART_TONES = ['day', 'dusk', 'lilac', 'mint', 'pink'] as const;
export type ArtKind = (typeof ART_KINDS)[number];
export type ArtTone = (typeof ART_TONES)[number];

/** 공고 그림: 건물 모양은 주택 유형, 하늘색은 공고 id로 고른다 → 같은 공고는 어디서나 같은 그림 */
export function noticeArt(id: string, houseType: string | null, title: string): { kind: ArtKind; tone: ArtTone } {
  const s = `${houseType ?? ''} ${title}`;
  const kind: ArtKind = /신혼|신생아|희망타운|미리내/.test(s)
    ? 'village'
    : /분양|민간/.test(houseType ?? '')
      ? 'tower'
      : /전세/.test(s)
        ? 'slab'
        : /행복주택|청년/.test(s)
          ? 'twin'
          : 'court';
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { kind, tone: ART_TONES[h % ART_TONES.length] ?? 'day' };
}
