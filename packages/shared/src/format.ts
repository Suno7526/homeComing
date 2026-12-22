/**
 * 화면 표기. 숫자를 먼저, 짧게 (DESIGN.md 6절): "1,420만 원", "1.2억 원", "월 13만 원"
 */

/** 원 → "1,420만 원" / "1.2억 원" / "3억 원" / "8,000원" */
export function formatWon(won: number): string {
  if (won >= 100_000_000) {
    const eok = Math.round(won / 10_000_000) / 10;
    return `${eok.toLocaleString('ko-KR')}억 원`;
  }
  if (won >= 10_000) return `${Math.round(won / 10_000).toLocaleString('ko-KR')}만 원`;
  return `${Math.round(won).toLocaleString('ko-KR')}원`;
}

/** 숫자와 단위를 나눠 준다 (큰 숫자 + 작은 단위로 그리기 위해): { value: "1,420", unit: "만 원" } */
export function splitWon(won: number): { value: string; unit: string } {
  const m = /^([\d,.]+)\s?(.*)$/.exec(formatWon(won));
  return { value: m?.[1] ?? formatWon(won), unit: m?.[2] ?? '' };
}

/** 해가 다르고 이만큼 떨어진 날짜는 연도를 붙인다 (12월에 보는 1월은 그냥 "1월 5일") */
const YEAR_DAYS = 180;

/** "12월 22일 (월) 오전 10시" (KST). 분이 0이면 분을 생략, 자정이면 시각을 생략. now를 주면 먼 해의 날짜에 "2027년"을 붙인다 */
export function formatKstDateTime(iso: string, withTime = true, now?: Date): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3_600_000);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const today = now ? new Date(now.getTime() + 9 * 3_600_000) : d;
  const far = today.getUTCFullYear() !== d.getUTCFullYear() && Math.abs(d.getTime() - today.getTime()) > YEAR_DAYS * 86_400_000;
  const date = `${far ? `${d.getUTCFullYear()}년 ` : ''}${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${days[d.getUTCDay()]})`;
  if (!withTime) return date;
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  if (h === 0 && m === 0) return date;
  const ampm = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${date} ${ampm} ${h12}시${m ? ` ${m}분` : ''}`;
}

/**
 * 금액 범위 → { value, unit }. 최대가 없거나 최소와 같은 단위 표기면 하나만.
 * 같은 단위: "5,235~8,851" + "만 원". 단위가 다르면 앞 단위를 숫자에 붙인다: "9,800만~1.2" + "억 원"
 */
export function splitWonRange(min: number, max: number | null | undefined): { value: string; unit: string } {
  const lo = splitWon(min);
  if (max == null || max <= min) return lo;
  const hi = splitWon(max);
  if (hi.value === lo.value && hi.unit === lo.unit) return lo;
  if (hi.unit === lo.unit) return { value: `${lo.value}~${hi.value}`, unit: hi.unit };
  return { value: `${lo.value}${lo.unit.replace(/\s?원$/, '')}~${hi.value}`, unit: hi.unit };
}
