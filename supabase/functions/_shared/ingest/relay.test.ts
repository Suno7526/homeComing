import { createApiClient, relayFetch, type RelayResponse } from './index.ts';

const noSleep = async () => {};

describe('relayFetch', () => {
  it('전북개발공사만 DB가 받아 둔 것을 쓴다', async () => {
    const asked: string[] = [];
    const direct: string[] = [];
    const get = async (url: string, ua: string): Promise<RelayResponse> => { asked.push(`${ua} ${url}`); return { status: 200, content: '<table>목록</table>' }; };
    const base = (async (u: string) => { direct.push(String(u)); return new Response('직접'); }) as unknown as typeof fetch;
    const c = createApiClient({ serviceKey: '', fetch: relayFetch(get, base), sleep: noSleep, userAgent: 'ua' });
    expect(await c.getText('locorp_jeonbuk_list', { pageIndex: '1' })).toEqual({ ok: true, value: '<table>목록</table>' });
    expect(await c.getText('locorp_gangwon_list', {})).toEqual({ ok: true, value: '직접' });
    expect(asked).toEqual(['ua https://www.jbdc.co.kr/sale_lease/sale_lease.do?pageIndex=1']);
    expect(direct).toHaveLength(1);
  });

  it('받아 둔 것이 없으면 재시도하지 않고 넘긴다', async () => {
    let calls = 0;
    const c = createApiClient({ serviceKey: '', fetch: relayFetch(async () => { calls += 1; return null; }), sleep: noSleep });
    expect(await c.getText('locorp_jeonbuk_list', {})).toMatchObject({ ok: false, error: { code: 'http', status: 425 } });
    expect(calls).toBe(1);
  });
});
