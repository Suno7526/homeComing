import { createApiClient, normalizeServiceKey } from './client.ts';
import type { LogEvent } from './types.ts';

const KEY = 'abc+def/ghi==';
const ENCODED = 'abc%2Bdef%2Fghi%3D%3D';

function fakeFetch(responses: Array<{ status: number; body: string } | Error>) {
  const urls: string[] = [];
  const fn = (async (url: string) => {
    urls.push(url);
    const next = responses.shift();
    if (!next) throw new Error('no more responses');
    if (next instanceof Error) throw next;
    return new Response(next.body, { status: next.status });
  }) as unknown as typeof fetch;
  return { fn, urls };
}

const noSleep = async () => {};

describe('normalizeServiceKey', () => {
  it('Encoding 키는 디코드, Decoding 키는 그대로', () => {
    expect(normalizeServiceKey(ENCODED)).toBe(KEY);
    expect(normalizeServiceKey(` ${KEY} `)).toBe(KEY);
  });
});

describe('createApiClient', () => {
  it('키 파라미터 이름을 API별로 맞추고 키를 한 번만 인코딩한다', async () => {
    const f = fakeFetch([
      { status: 200, body: '[]' },
      { status: 200, body: '{}' },
    ]);
    const client = createApiClient({ serviceKey: ENCODED, fetch: f.fn, sleep: noSleep });
    await client.get('lh_list', { PAGE: '1' });
    await client.get('myhome_rent', { pageNo: '1' });
    expect(f.urls[0]).toContain(`ServiceKey=${ENCODED}`);
    expect(f.urls[1]).toContain(`serviceKey=${ENCODED}`);
    expect(client.calls()).toBe(2);
  });

  it('5xx·네트워크 오류는 재시도한다', async () => {
    const f = fakeFetch([{ status: 503, body: '' }, new Error('ECONNRESET'), { status: 200, body: '{"a":1}' }]);
    const client = createApiClient({ serviceKey: KEY, fetch: f.fn, sleep: noSleep, retries: 2 });
    expect(await client.get('lh_detail', {})).toEqual({ ok: true, value: { a: 1 } });
    expect(f.urls).toHaveLength(3);
  });

  it('4xx는 재시도하지 않는다', async () => {
    const f = fakeFetch([{ status: 400, body: '' }]);
    const r = await createApiClient({ serviceKey: KEY, fetch: f.fn, sleep: noSleep }).get('lh_detail', {});
    expect(r).toEqual({ ok: false, error: { code: 'http', source: 'lh_detail', status: 400, message: 'HTTP 400' } });
  });

  it('재시도 횟수를 넘으면 마지막 오류를 돌려준다', async () => {
    const f = fakeFetch([{ status: 500, body: '' }, { status: 500, body: '' }]);
    const r = await createApiClient({ serviceKey: KEY, fetch: f.fn, sleep: noSleep, retries: 1 }).get('lh_list', {});
    expect(!r.ok && r.error.status).toBe(500);
    expect(f.urls).toHaveLength(2);
  });

  it('XML 오류 응답은 메시지를 읽어 api 오류로', async () => {
    const xml = '<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>';
    const f = fakeFetch([{ status: 200, body: xml }]);
    const r = await createApiClient({ serviceKey: KEY, fetch: f.fn, sleep: noSleep }).get('myhome_sale', {});
    expect(r).toEqual({ ok: false, error: { code: 'api', source: 'myhome_sale', message: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR' } });
  });

  it('시간 초과는 timeout 오류', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const f = fakeFetch([abort]);
    const r = await createApiClient({ serviceKey: KEY, fetch: f.fn, sleep: noSleep, retries: 0 }).get('lh_list', {});
    expect(!r.ok && r.error.code).toBe('timeout');
  });

  it('호출 사이 최소 간격을 지킨다', async () => {
    const f = fakeFetch([
      { status: 200, body: '{}' },
      { status: 200, body: '{}' },
    ]);
    const waits: number[] = [];
    let t = 1000;
    const client = createApiClient({
      serviceKey: KEY,
      fetch: f.fn,
      now: () => t,
      sleep: async (ms) => {
        waits.push(ms);
        t += ms;
      },
      minIntervalMs: 200,
    });
    await client.get('lh_list', {});
    t += 50;
    await client.get('lh_list', {});
    expect(waits).toEqual([150]);
  });

  it('간격은 사이트마다 따로 센다', async () => {
    const f = fakeFetch([{ status: 200, body: 'a' }, { status: 200, body: 'b' }, { status: 200, body: 'c' }]);
    const waits: number[] = [];
    const client = createApiClient({ serviceKey: '', fetch: f.fn, now: () => 1000, sleep: async (ms) => void waits.push(ms), minIntervalMs: 2000 });
    await client.getText('locorp_anyang_list', {});
    await client.getText('locorp_gangwon_list', {});
    expect(waits).toEqual([]);
    await client.getText('locorp_anyang_detail', {});
    expect(waits).toEqual([2000]);
  });

  it('동시에 부르면 순서대로 간격을 벌린다', async () => {
    const f = fakeFetch([
      { status: 200, body: '{}' },
      { status: 200, body: '{}' },
      { status: 200, body: '{}' },
    ]);
    const waits: number[] = [];
    const client = createApiClient({ serviceKey: KEY, fetch: f.fn, now: () => 1000, sleep: async (ms) => void waits.push(ms), minIntervalMs: 100 });
    await Promise.all([client.get('lh_list', {}), client.get('lh_list', {}), client.get('lh_list', {})]);
    expect(waits).toEqual([100, 200]);
  });

  it('로그에 키·쿼리스트링을 남기지 않는다', async () => {
    const logs: LogEvent[] = [];
    const f = fakeFetch([{ status: 500, body: '' }, { status: 200, body: '{}' }]);
    await createApiClient({ serviceKey: KEY, fetch: f.fn, sleep: noSleep, log: (e) => logs.push(e) }).get('lh_list', { PAGE: '1' });
    const text = JSON.stringify(logs);
    expect(logs.length).toBeGreaterThan(0);
    expect(text).not.toContain('abc');
    expect(text).not.toContain('ServiceKey');
    expect(text).not.toContain('http');
  });
});

describe('getBytes', () => {
  const pdf = 'https://apply-cdn.gh.or.kr/common/file/download?f=1';

  it('허용한 호스트의 https 주소만 받는다', async () => {
    const f = fakeFetch([]);
    const client = createApiClient({ serviceKey: '', fetch: f.fn, sleep: noSleep });
    for (const url of ['https://evil.example.com/a.pdf', 'http://apply-cdn.gh.or.kr/a.pdf', 'not a url', 'https://apply.lh.or.kr/lhapply/lhFile.do']) {
      const r = await client.getBytes(url);
      expect(r.ok).toBe(false);
    }
    expect(f.urls).toHaveLength(0);
  });

  it('본문을 바이트로, 크기 상한을 넘으면 실패', async () => {
    const f = fakeFetch([
      { status: 200, body: '%PDF-1.7 hello' },
      { status: 200, body: 'x'.repeat(50) },
    ]);
    const client = createApiClient({ serviceKey: '', fetch: f.fn, sleep: noSleep, userAgent: 'test-agent' });
    const r = await client.getBytes(pdf);
    expect(r.ok && new TextDecoder().decode(r.value)).toBe('%PDF-1.7 hello');
    const big = await client.getBytes(pdf, 10);
    expect(big.ok).toBe(false);
    expect(client.calls()).toBe(2);
  });

  it('content-length가 상한을 넘으면 본문을 읽지 않는다', async () => {
    const fn = (async () => new Response('x', { status: 200, headers: { 'content-length': '99999999' } })) as unknown as typeof fetch;
    const r = await createApiClient({ serviceKey: '', fetch: fn, sleep: noSleep }).getBytes(pdf);
    expect(!r.ok && r.error.message).toMatch(/너무 크다/);
  });

  it('5xx·네트워크 오류는 재시도, 4xx는 바로 실패', async () => {
    const f = fakeFetch([{ status: 502, body: '' }, new Error('reset'), { status: 200, body: 'ok' }]);
    const r = await createApiClient({ serviceKey: '', fetch: f.fn, sleep: noSleep, retries: 2 }).getBytes(pdf);
    expect(r.ok).toBe(true);
    expect(f.urls).toHaveLength(3);
    const g = fakeFetch([{ status: 404, body: '' }]);
    const notFound = await createApiClient({ serviceKey: '', fetch: g.fn, sleep: noSleep, retries: 2 }).getBytes(pdf);
    expect(!notFound.ok && notFound.error.status).toBe(404);
    expect(g.urls).toHaveLength(1);
  });
});
