// 옛 암호 방식(TLS 1.2 RSA 키 교환)만 받는 서버는 Edge Function(Deno)에서 연결이 안 된다.
// 이런 사이트의 GET만 DB(pg_net)가 대신 받는다. pg_net은 앞선 묶음(수집 함수를 부른 요청 포함)이 끝나야 다음 요청을 보내므로
// 수집 중에는 기다려도 답이 오지 않는다. 그래서 목록은 cron이 5분 전에 받아 두고, 상세는 요청을 걸어 두고 다음 회차에 쓴다.

/** 전북개발공사: 2026-12-24 확인 — ECDHE·TLS 1.3 거부, AES256-GCM-SHA384(RSA)만 허용 */
export const RELAY_HOSTS: ReadonlySet<string> = new Set(['www.jbdc.co.kr']);

export interface RelayResponse {
  status: number;
  content: string;
}

/** 받아 둔 응답(5시간 안). 없으면 다음 회차를 위해 요청을 걸고 null (ingest_relay_get) */
export type RelayGet = (url: string, userAgent: string) => Promise<RelayResponse | null>;

export function relayFetch(get: RelayGet, base: typeof fetch = globalThis.fetch.bind(globalThis)): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!RELAY_HOSTS.has(new URL(url).hostname) || (init?.method ?? 'GET') !== 'GET') return base(input, init);
    const r = await get(url, new Headers(init?.headers).get('User-Agent') ?? '');
    // 425: 아직 받아 둔 것이 없다. 다시 시도해도 이번 회차에는 오지 않으므로 재시도 대상이 아니다
    return r ? new Response(r.content, { status: r.status }) : new Response('', { status: 425 });
  }) as typeof fetch;
}
