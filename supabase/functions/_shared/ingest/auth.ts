// Edge Function 공용: 서버 키 확인과 요청 body 숫자 검사. Deno·Node 양쪽에서 돈다.

/** 길이가 달라도 끝까지 비교한다 (응답 시간으로 키를 짐작하지 못하게) */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** min~max 사이 정수면 그 값, 아니면 fallback */
export function intIn(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? Math.trunc(v) : Number.NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}
