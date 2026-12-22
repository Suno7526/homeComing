import { parseMyhomeAmounts } from './myhome-web.ts';
import { runMyhomeAmounts, type MyhomeAmountsWrite } from './pipeline.ts';
import { err, ok } from './types.ts';

const push = (o: Record<string, string>) => `suplyList.push({\n${Object.entries(o).map(([k, v]) => `   ${k} : "${v}"`).join(',\n')}\n });`;
const rent = push({ pblancId: '21681', houseSn: '1', styleNm: '46A', prvuseAr: '46.79', enty: '9980000', mtRntchrg: '798400', mtRntchrgMxmm: '', sumSuplyCo: '30', rentGtn: '199600000' });

describe('마이홈 상세 화면 금액', () => {
  it('임대: 보증금·월세·세대수 (과천주암 C2)', () => {
    expect(parseMyhomeAmounts(rent, '21681')).toEqual([{ house_sn: 1, name: '46A', area: 46.79, deposit: 199_600_000, rent: 798_400, sale: null, households: 30 }]);
  });
  it('분양: 총 분양가', () => {
    const html = push({ pblancId: '1538', houseSn: '1', styleNm: '059.0000A', prvuseAr: '59.98', sumSuplyCo: '146', sumPrice: '467777000', enty: '46777000' });
    expect(parseMyhomeAmounts(html, '1538')[0]).toMatchObject({ name: '059.0000A', deposit: null, rent: null, sale: 467_777_000 });
  });
  it('0은 모름이고, 금액이 없는 줄·다른 공고·겹친 줄은 버린다', () => {
    const jeonse = push({ pblancId: '21681', houseSn: '1', styleNm: '74', prvuseAr: '74.93', mtRntchrg: '0', sumSuplyCo: '15', rentGtn: '328776000' });
    const empty = push({ pblancId: '21681', houseSn: '1', styleNm: '84', prvuseAr: '84.95', mtRntchrg: '0', rentGtn: '0' });
    const rows = parseMyhomeAmounts([rent, rent, jeonse, empty, rent.replace('21681', '9')].join('\n'), '21681');
    expect(rows.map((r) => [r.name, r.rent])).toEqual([['46A', 798_400], ['74', null]]);
  });
});

describe('runMyhomeAmounts', () => {
  const cand = (id: string, kind: 'rent' | 'sale' = 'rent') => ({ source: 'lh' as const, source_notice_id: `n${id}`, pblanc_id: id, house_sn: '1', kind });
  const run = async (pages: Record<string, string | null>, cands: ReturnType<typeof cand>[]) => {
    const writes: MyhomeAmountsWrite[] = [];
    const calls: string[] = [];
    const stats = await runMyhomeAmounts(
      {
        async getText(endpoint, params) {
          calls.push(`${endpoint}:${params.pblancId}`);
          const html = pages[params.pblancId!];
          return html == null ? err({ code: 'http', source: endpoint, status: 503, message: 'HTTP 503' }) : ok(html);
        },
      },
      {
        async myhomeAmountCandidates() {
          return ok(cands);
        },
        async setMyhomeAmounts(w) {
          writes.push(w);
          return ok(w.ok ? 'set' : 'marked');
        },
      },
      () => {},
      {},
    );
    return { stats, writes, calls };
  };

  it('받기 전에 시도를 적고, 읽은 금액을 저장한다', async () => {
    const r = await run({ '21681': rent, '1538': `${'suplyList = new Array();'}` }, [cand('21681'), cand('1538', 'sale')]);
    expect(r.calls).toEqual(['myhome_rent_page:21681', 'myhome_sale_page:1538']);
    expect(r.writes.map((w) => [w.source_notice_id, w.ok, w.rows?.length ?? null])).toEqual([['n21681', false, null], ['n21681', true, 1], ['n1538', false, null], ['n1538', true, 0]]);
    expect(r.stats).toMatchObject({ candidates: 2, read: 1, failed: 0 });
  });

  it('막히거나 화면이 바뀌면 멈춘다 (연달아 두드리지 않는다)', async () => {
    const down = await run({}, [cand('1'), cand('2')]);
    expect(down.calls).toHaveLength(1);
    expect(down.stats.failed).toBe(1);
    const changed = await run({ '1': '<html>점검 중</html>', '2': rent }, [cand('1'), cand('2')]);
    expect(changed.calls).toHaveLength(1);
    expect(changed.writes).toHaveLength(1);
  });
});
