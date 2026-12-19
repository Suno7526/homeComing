// 변경 감지용 해시. raw(원본 응답)는 RNUM·조회시각처럼 매번 바뀌는 값이 있어 제외한다.
import type { NoticePayload } from './types.ts';

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export async function contentHash(notice: NoticePayload): Promise<string> {
  const { raw: _raw, ...rest } = notice;
  const bytes = new TextEncoder().encode(stableStringify(rest));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
