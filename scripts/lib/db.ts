// 점검 스크립트가 공고를 읽는 곳. 공개 읽기만 하고 키는 출력하지 않는다.
//  - 환경 변수 SUPABASE_URL·SUPABASE_ANON_KEY (GitHub Actions)
//  - --remote: 운영 서버. 공개 키는 이 컴퓨터에 로그인된 Supabase CLI로 그때 받는다 (파일에 남기지 않는다)
//  - 그 밖: apps/mobile/.env.local (로컬 Supabase)
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const REMOTE_REF = 'giblwtkjbgclbswvouqb';

export interface Conn {
  url: string;
  key: string;
}

export function connect(remote = process.argv.includes('--remote')): Conn {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY };
  if (remote) {
    const raw = execSync(`npx supabase projects api-keys --project-ref ${REMOTE_REF} -o json`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const json = JSON.parse(raw.slice(raw.search(/[[{]/))) as { name?: string; type?: string; api_key?: string }[] | { keys?: { name?: string; type?: string; api_key?: string }[] };
    const key = (Array.isArray(json) ? json : (json.keys ?? [])).find((k) => k.name === 'anon' || k.type === 'publishable')?.api_key;
    if (!key) throw new Error('운영 공개 키를 찾지 못했다 (npx supabase login 확인)');
    return { url: `https://${REMOTE_REF}.supabase.co`, key };
  }
  const s = readFileSync(new URL('../../apps/mobile/.env.local', import.meta.url), 'utf8');
  const g = (k: string) => new RegExp(`^${k}=(.*)$`, 'm').exec(s)?.[1]?.trim() ?? '';
  return { url: g('EXPO_PUBLIC_SUPABASE_URL'), key: g('EXPO_PUBLIC_SUPABASE_ANON_KEY') };
}

const headers = (c: Conn) => ({ apikey: c.key, ...(c.key.startsWith('ey') ? { Authorization: `Bearer ${c.key}` } : {}), 'Content-Type': 'application/json' });

/** PostgREST 조회. 1000줄씩 끝까지 읽는다. query에는 order가 있어야 한다 */
export async function rows<T>(c: Conn, query: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${c.url}/rest/v1/${query}`, { headers: { ...headers(c), Range: `${from}-${from + 999}` } });
    if (!res.ok) throw new Error(`DB 읽기 실패 HTTP ${res.status} (${query.split('?')[0]})`);
    const page = (await res.json()) as T[];
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

export async function rpc<T>(c: Conn, fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${c.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: headers(c), body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${fn} 실패 HTTP ${res.status}`);
  return (await res.json()) as T;
}
