// 보이는 공고의 빈 값 검사 규칙 (순수 함수). 제품 핵심 원칙 1 "채울 수 있는 빈 칸은 채운다".
export interface FillCard {
  source: string;
  title: string;
  category: string;
  first_seen_at: string | null;
  announce_date: string | null;
  deposit_min: number | null;
  rent_min: number | null;
  sale_min: number | null;
  area_min: number | null;
  region_sido: string | null;
  subscription_ends_at: string | null;
}

export const FIELDS = ['금액', '면적', '지역', '접수 마감'] as const;
export type Field = (typeof FIELDS)[number];

/** 새 공고가 상세·PDF·글자 인식까지 마칠 시간 */
const GRACE_MS = 36 * 3_600_000;
/** 공고문은 최근 60일 공고만 읽는다. 더 오래된 상시모집은 세지 않는다 */
const READ_DAYS_MS = 60 * 86_400_000;

export function blanks(c: FillCard): Field[] {
  const out: Field[] = [];
  if (c.deposit_min === null && c.rent_min === null && c.sale_min === null) out.push('금액');
  if (c.area_min === null) out.push('면적');
  if (!c.region_sido) out.push('지역');
  if (!c.subscription_ends_at) out.push('접수 마감');
  return out;
}

/**
 * 금액이 비었는데 채울 방법이 있는 공고면 어디를 볼지 알려준다. 채울 방법이 없거나 아직 처리할 시간이 안 지났으면 null.
 * LH는 금액이 첨부 엑셀에만 있고 robots.txt가 첨부를 막아 셈에서 뺀다.
 */
export function fixablePrice(c: FillCard, now: Date): string | null {
  if (!blanks(c).includes('금액') || c.source === 'lh') return null;
  const seen = c.first_seen_at ? Date.parse(c.first_seen_at) : NaN;
  if (now.getTime() - seen < GRACE_MS) return null;
  if (c.announce_date && now.getTime() - Date.parse(c.announce_date) > READ_DAYS_MS) return null;
  if (c.source === 'sh' || c.source === 'elyes') return '글자 인식(elyes-ocr 워크플로)이 돌고 있는지 확인';
  return '공고문 읽기(ingest-pdf)가 실패했는지 확인';
}
