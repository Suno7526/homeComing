import type { ApiClient, EndpointName } from './client.ts';
import {
  lhWindow,
  myhomeWindow,
  pickForDetail,
  runAmountPdf,
  runWinnerPdf,
  runGhPdf,
  runIngest,
  runLocorpPdf,
  type AmountPdfCandidate,
  type EligibilityWrite,
  type IngestStore,
  type PdfAmountsWrite,
  type PdfWinnerWrite,
  type PdfCandidate,
} from './pipeline.ts';
import type { LhListItem } from './lh.ts';
import { loadFixture, loadTextFixture } from './testing.ts';
import { err, ok, type LogEvent, type NoticePayload, type Result, type UpsertStatus } from './types.ts';

const fixtures: Record<string, unknown> = {
  myhome_rent: loadFixture('myhome-rent'),
  myhome_sale: loadFixture('myhome-sale'),
  lh_list: loadFixture('lh-list'),
  lh_detail: loadFixture('lh-detail'),
  lh_supply: loadFixture('lh-supply'),
  applyhome_public_support: loadFixture('applyhome-public-support'),
  applyhome_urbty: loadFixture('applyhome-urbty'),
  applyhome_apt: loadFixture('applyhome-apt'),
  applyhome_apt_mdl: loadFixture('applyhome-apt-mdl'),
  applyhome_remndr: loadFixture('applyhome-remndr'),
  applyhome_opt: loadFixture('applyhome-opt'),
  soco_list: loadFixture('soco-list'),
  elyes_list: loadFixture('elyes-list-1'),
  locorp_gyeongbuk_list: loadFixture('locorp-gyeongbuk'),
  locorp_gyeongnam_list: loadFixture('locorp-gyeongnam'),
};
const ghHtml: Record<string, string> = {
  gh_sr7150_list: loadTextFixture('gh-sr7150-list.html'),
  gh_sr7155_list: loadTextFixture('gh-sr7155-list.html'),
  gh_sr7150_detail: loadTextFixture('gh-detail-931.html'),
  gh_sr7155_detail: loadTextFixture('gh-detail-855.html'),
  sh_list: loadTextFixture('sh-list.html'),
  sh_detail: loadTextFixture('sh-detail-314821.html'),
  locorp_daegu_list: loadTextFixture('locorp-daegu.html'),
  locorp_ulsan_list: loadTextFixture('locorp-ulsan.html'),
  locorp_daejeon_list: loadTextFixture('locorp-daejeon.html'),
  locorp_chungnam_list: loadTextFixture('locorp-chungnam.html'),
  locorp_incheon_list: loadTextFixture('locorp-incheon.html'),
  locorp_anyang_list: loadTextFixture('locorp-anyang.html'),
  locorp_anyang_detail: loadTextFixture('locorp-anyang-detail.html'),
  locorp_daegu_detail: loadTextFixture('locorp-daegu-detail.html'),
  locorp_ulsan_detail: loadTextFixture('locorp-ulsan-detail.html'),
  locorp_daejeon_detail: loadTextFixture('locorp-daejeon-detail.html'),
  locorp_incheon_detail: loadTextFixture('locorp-incheon-detail.html'),
  locorp_gyeongbuk_detail: loadTextFixture('locorp-gyeongbuk-detail.html'),
  locorp_gyeongnam_detail: loadTextFixture('locorp-gyeongnam-detail.html'),
};
const emptyMyhome = { response: { header: { resultCode: '03' }, body: {} } };
const emptyLh = [{ dsSch: [{}] }, { dsList: [], resHeader: [{ SS_CODE: 'Y' }] }];

type Call = { endpoint: EndpointName; params: Record<string, string> };

function fakeClient(fail: Partial<Record<EndpointName, true>> = {}): ApiClient & { log: Call[] } {
  const log: Call[] = [];
  return {
    log,
    calls: () => log.length,
    async get(endpoint, params): Promise<Result<unknown>> {
      log.push({ endpoint, params });
      if (fail[endpoint]) return err({ code: 'http', source: endpoint, status: 500, message: 'HTTP 500' });
      if (endpoint.startsWith('myhome')) return ok(params.pageNo === '1' ? fixtures[endpoint] : emptyMyhome);
      if (endpoint === 'lh_list') return ok(params.UPP_AIS_TP_CD === '06' && params.PAGE === '1' ? fixtures.lh_list : emptyLh);
      if (endpoint.startsWith('applyhome')) return ok(params.page === '1' && fixtures[endpoint] ? fixtures[endpoint] : { totalCount: 0, data: [] });
      return ok(fixtures[endpoint as keyof typeof fixtures]);
    },
    async post(endpoint, form): Promise<Result<unknown>> {
      log.push({ endpoint, params: form });
      if (fail[endpoint]) return err({ code: 'http', source: endpoint, status: 403, message: 'HTTP 403' });
      // 엘리스는 3쪽 이후 빈 목록
      if (endpoint === 'elyes_list') return ok(form.i_iNowPageNo === '1' ? fixtures.elyes_list : form.i_iNowPageNo === '2' ? loadFixture('elyes-list-3') : { recruitList: [] });
      return ok(fixtures[endpoint as keyof typeof fixtures]);
    },
    async getText(endpoint, params): Promise<Result<string>> {
      log.push({ endpoint, params });
      if (fail[endpoint]) return err({ code: 'http', source: endpoint, status: 500, message: 'HTTP 500' });
      return ok(ghHtml[endpoint] ?? '');
    },
    async postText(endpoint, form): Promise<Result<string>> {
      log.push({ endpoint, params: form });
      if (fail[endpoint]) return err({ code: 'http', source: endpoint, status: 500, message: 'HTTP 500' });
      // 2쪽 이후는 1쪽이 되풀이된다 (실제 GH 동작)
      return ok(ghHtml[endpoint] ?? '');
    },
    async getBytes(url): Promise<Result<Uint8Array>> {
      log.push({ endpoint: 'gh_sr7150_detail', params: { url } });
      if (url.includes('broken')) return err({ code: 'http', source: 'file', status: 500, message: 'HTTP 500' });
      return ok(new TextEncoder().encode(url));
    },
  };
}

function fakeStore(detailed: string[] = []): IngestStore & { saved: Array<NoticePayload & { content_hash: string }> } {
  const saved: Array<NoticePayload & { content_hash: string }> = [];
  return {
    saved,
    async lhDetailedPanIds() {
      return ok(new Set(detailed));
    },
    async upsert(n): Promise<Result<UpsertStatus>> {
      saved.push(n);
      return ok('inserted');
    },
  };
}

const NOW = new Date('2026-12-19T03:00:00Z'); // KST 12:00
const opts = { now: NOW, detailBudget: 10, pageSize: 100, applyhome: false };

describe('수집 기간', () => {
  it('마이홈은 지난달~이번 달 (KST)', () => {
    expect(myhomeWindow(NOW, 1)).toEqual({ yearMtBegin: '202611', yearMtEnd: '202612' });
    expect(myhomeWindow(new Date('2026-12-31T16:00:00Z'), 1)).toEqual({ yearMtBegin: '202612', yearMtEnd: '202701' });
  });
  it('LH는 게시일 90일 전부터, 마감일 400일 뒤까지', () => {
    expect(lhWindow(NOW, 90)).toEqual({ PAN_NT_ST_DT: '2026.09.20', CLSG_DT: '2028.01.23' });
  });
});

describe('pickForDetail', () => {
  const item = (id: string, date: string, ss = '공고중') => ({ PAN_ID: id, PAN_NM: id, PAN_NT_ST_DT: date, PAN_SS: ss }) as LhListItem;
  it('상세가 없는 공고 먼저, 그다음 마감 전 공고. 마감된 공고는 다시 받지 않는다', () => {
    const items = [item('a', '2026.12.01'), item('b', '2026.12.10'), item('c', '2026.12.05', '접수마감'), item('d', '2026.11.01')];
    expect(pickForDetail(items, new Set(['a', 'c']), 10).map((i) => i.PAN_ID)).toEqual(['b', 'd', 'a']);
    expect(pickForDetail(items, new Set(), 2).map((i) => i.PAN_ID)).toEqual(['b', 'c']);
    // 방금 마감된 공고는 한 번 더 받아 마감을 반영한다
    const closed = { ...item('e', '2026.12.02', '접수마감'), CLSG_DT: '2026.12.20' };
    expect(pickForDetail([closed], new Set(['e']), 10, '2026.12.19')).toHaveLength(1);
    expect(pickForDetail([closed], new Set(['e']), 10, '2026.12.21')).toHaveLength(0);
  });
});

describe('runIngest', () => {
  it('모든 소스를 받아 합친 뒤 해시와 함께 저장한다', async () => {
    const client = fakeClient();
    const store = fakeStore();
    const { status, stats } = await runIngest(client, store, () => {}, opts);

    expect(status).toBe('ok');
    expect(stats).toMatchObject({ myhome_items: 107, lh_items: 50, lh_detailed: 5, inserted: stats.notices, failed: 0 });
    expect(store.saved.every((n) => /^[0-9a-f]{64}$/.test(n.content_hash))).toBe(true);
    // 같은 LH 공고는 한 번만 저장
    const keys = store.saved.map((n) => `${n.source}:${n.source_notice_id}`);
    expect(new Set(keys).size).toBe(keys.length);
    // 상세 예산 10회 = 공고 5개 × (상세+공급)
    expect(client.log.filter((c) => c.endpoint === 'lh_detail' || c.endpoint === 'lh_supply')).toHaveLength(10);
    expect(stats.api_calls).toBe(client.log.length);
  });

  it('LH 4개 공고유형을 모두 조회한다', async () => {
    const client = fakeClient();
    await runIngest(client, fakeStore(), () => {}, opts);
    expect(client.log.filter((c) => c.endpoint === 'lh_list').map((c) => c.params.UPP_AIS_TP_CD)).toEqual(['05', '06', '13', '39']);
  });

  it('소스 하나가 실패하면 나머지는 저장하고 partial', async () => {
    const store = fakeStore();
    const { status, stats } = await runIngest(fakeClient({ myhome_sale: true }), store, () => {}, opts);
    expect(status).toBe('partial');
    expect(stats.errors[0]).toMatchObject({ source: 'myhome_sale', code: 'http' });
    expect(store.saved.length).toBeGreaterThan(0);
  });

  it('모든 소스가 실패하면 failed', async () => {
    const { status } = await runIngest(
      fakeClient({ myhome_rent: true, myhome_sale: true, lh_list: true }),
      fakeStore(),
      () => {},
      opts,
    );
    expect(status).toBe('failed');
  });

  it('저장 실패는 세고 계속 진행한다', async () => {
    const store = fakeStore();
    let n = 0;
    store.upsert = async () => (n++ === 0 ? err({ code: 'api', message: 'boom' }) : ok('unchanged' as const));
    const { stats } = await runIngest(fakeClient(), store, () => {}, opts);
    expect(stats.failed).toBe(1);
    expect(stats.unchanged).toBe(stats.notices - 1);
  });

  it('예산을 넘는 상세는 다음 회차로 미룬다', async () => {
    const { stats } = await runIngest(fakeClient(), fakeStore(), () => {}, opts);
    expect(stats.lh_detailed).toBe(5);
    expect(stats.detail_deferred).toBe(45);
  });

  it('마감 시각이 지나면 상세 호출을 멈춘다', async () => {
    const client = fakeClient();
    const { status, stats } = await runIngest(client, fakeStore(), () => {}, { ...opts, detailDeadline: 0, clock: () => 1 });
    expect(stats.lh_detailed).toBe(0);
    expect(stats.detail_deferred).toBe(50);
    expect(client.log.some((c) => c.endpoint === 'lh_detail')).toBe(false);
    expect(status).toBe('ok');
  });

  it('동시 저장이어도 원공고를 정정공고보다 먼저 저장한다', async () => {
    const store = fakeStore();
    await runIngest(fakeClient(), store, () => {}, { ...opts, upsertConcurrency: 8 });
    const firstCorrection = store.saved.findIndex((n) => n.is_correction);
    expect(firstCorrection).toBeGreaterThan(0);
    expect(store.saved.slice(firstCorrection).every((n) => n.is_correction)).toBe(true);
  });

  it('완료 로그를 남긴다 (오류 목록 대신 개수)', async () => {
    const logs: LogEvent[] = [];
    await runIngest(fakeClient(), fakeStore(), (e) => logs.push(e), opts);
    expect(logs.at(-1)).toMatchObject({ event: 'ingest_done', status: 'ok', errors: 0 });
  });
});

describe('청약홈·청년안심주택 단계', () => {
  it('청약홈 공공분양·무순위·임의공급은 공공 공급분만, LH 공고와 겹치는 LH 단독 사업은 빼고 저장한다', async () => {
    const client = fakeClient();
    const store = fakeStore();
    const { status, stats } = await runIngest(client, store, () => {}, { ...opts, applyhome: true });
    expect(status).toBe('ok');
    const conds = client.log.filter((c) => ['applyhome_apt', 'applyhome_opt'].includes(c.endpoint) && c.params.page === '1');
    expect(conds.map((c) => c.params['cond[RCRIT_PBLANC_DE::GTE]'])).toEqual([expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), expect.stringMatching(/^\d{8}$/)]);
    expect(client.log.some((c) => c.endpoint === 'applyhome_apt_mdl')).toBe(true);
    const sale = store.saved.filter((n) => n.source === 'applyhome' && n.supply_type !== null && /공공분양|신혼희망타운|임의공급|재공급|분양전환|민영 분양|무순위/.test(n.supply_type));
    const titles = sale.map((n) => n.title);
    expect(titles).toContain('힐스테이트 고덕엘리스트 A35BL');
    expect(titles).toContain('e편한세상 시흥장현 퍼스트베뉴');
    expect(titles).not.toContain('지웰 엘리움 양주 덕계역(2회차)');
    expect(titles).not.toContain('서울대벤처타운역 푸르지오');
    expect(stats.applyhome_sale_items).toBe(sale.length);
    expect(sale.find((n) => /고덕엘리스트/.test(n.title))!.house_types.length).toBeGreaterThan(0);
  });

  it('LH 목록을 못 받은 회차에는 청약홈의 LH 단독 사업을 넣지 않는다', async () => {
    const store = fakeStore();
    await runIngest(fakeClient({ lh_list: true }), store, () => {}, { ...opts, applyhome: true });
    const lhOnly = store.saved.filter((n) => n.source === 'applyhome' && /수원당수|신혼희망타운/.test(n.title));
    expect(lhOnly).toHaveLength(0);
  });

  it('청약홈 두 목록과 청년안심주택 2쪽을 받아 저장한다', async () => {
    const client = fakeClient();
    const board = fakeClient();
    const store = fakeStore();
    const { status, stats } = await runIngest(client, store, () => {}, { ...opts, applyhome: true, applyhomeSale: false, boardClient: board, socoPages: 2 });
    expect(status).toBe('ok');
    expect(client.log.filter((c) => /^applyhome_(public_support|urbty)$/.test(c.endpoint)).map((c) => c.params.page)).toEqual(['1', '2', '1', '2']); // 2쪽은 빈 응답
    expect(board.log.filter((c) => c.endpoint === 'soco_list').map((c) => c.params.pageIndex)).toEqual(['1', '2']);
    expect(stats.applyhome_items).toBeGreaterThan(0);
    expect(stats.soco_items).toBe(10); // 같은 쪽을 두 번 받아도 boardId로 한 번만
    const sources = new Set(store.saved.map((n) => n.source));
    expect(sources.has('applyhome')).toBe(true);
    expect(sources.has('seoul_youth')).toBe(true);
    expect(sources.has('elyes')).toBe(true);
    expect(board.log.filter((c) => c.endpoint === 'elyes_list').map((c) => c.params.i_iNowPageNo)).toEqual(['1', '2', '3']);
    expect(stats.elyes_items).toBe(store.saved.filter((n) => n.source === 'elyes').length);
    // 지방공사 8곳: 기본 1쪽(충남 3쪽·안양 2쪽), 모집 글만 (울산 5 + 대구 3 + 대전 3 + 경북 5 + 경남 7 + 인천 3 + 안양 1)
    expect(board.log.filter((c) => /^locorp_.*_list$/.test(c.endpoint)).map((c) => c.endpoint)).toEqual([
      'locorp_daegu_list', 'locorp_ulsan_list', 'locorp_daejeon_list', 'locorp_gyeongbuk_list', 'locorp_gyeongnam_list',
      'locorp_chungnam_list', 'locorp_chungnam_list', 'locorp_chungnam_list', 'locorp_incheon_list',
      'locorp_anyang_list', 'locorp_anyang_list',
    ]);
    expect(stats.locorp_items).toBe(27);
    expect(store.saved.filter((n) => n.source === 'locorp')).toHaveLength(27);
    // 상세는 충남을 뺀 게시판의 최근 모집 글 6건만 (기본 상한): 대전 12.17, 울산·대구 12.4 …
    expect(stats.locorp_detailed).toBe(6);
    const detailCalls = board.log.filter((c) => /^locorp_.*_detail$/.test(c.endpoint)).map((c) => c.endpoint);
    expect(detailCalls).toHaveLength(6);
    expect(detailCalls).not.toContain('locorp_chungnam_detail');
    const detailed = store.saved.filter((n) => n.providers.includes('locorp_detail'));
    expect(detailed).toHaveLength(6);
    // 본문에 기간이 있는 대구는 접수 회차, 울산·대전은 첨부 공고문 링크 (PDF는 ingest-pdf가 읽는다)
    expect(detailed.filter((n) => n.source_notice_id.startsWith('daegu-')).every((n) => n.rounds.length === 1 && n.schedule_kind === 'fixed')).toBe(true);
    expect(detailed.filter((n) => /^(ulsan|daejeon)-/.test(n.source_notice_id)).every((n) => n.rounds.length === 0 && n.files.some((f) => f.kind === 'pdf'))).toBe(true);
    // 도시형·오피스텔 분양은 빠진다
    expect(store.saved.filter((n) => n.source === 'applyhome').every((n) => n.category === 'rent')).toBe(true);
  });

  it('게시판이 막혀도 나머지는 저장하고 partial', async () => {
    const store = fakeStore();
    const { status, stats } = await runIngest(fakeClient(), store, () => {}, { ...opts, boardClient: fakeClient({ soco_list: true }) });
    expect(status).toBe('partial');
    expect(stats.soco_items).toBe(0);
    expect(store.saved.length).toBeGreaterThan(0);
  });

  it('boardClient가 없으면 게시판을 읽지 않는다', async () => {
    const { stats } = await runIngest(fakeClient(), fakeStore(), () => {}, opts);
    expect(stats.soco_items).toBe(0);
  });
});

describe('GH 단계', () => {
  it('게시판 둘을 읽고, 같은 쪽이 되풀이되면 멈추고, 상세는 상한까지만', async () => {
    const board = fakeClient();
    const store = fakeStore();
    const { stats } = await runIngest(fakeClient(), store, () => {}, { ...opts, boardClient: board, ghPages: 3, ghDetailBudget: 3 });
    const lists = board.log.filter((c) => c.endpoint.startsWith('gh_') && c.endpoint.endsWith('_list'));
    expect(lists.map((c) => `${c.endpoint}:${c.params.pageIndex}`)).toEqual([
      'gh_sr7150_list:1', 'gh_sr7150_list:2', 'gh_sr7155_list:1', 'gh_sr7155_list:2',
    ]);
    expect(stats.gh_items).toBe(20);
    expect(stats.gh_detailed).toBe(3);
    const gh = store.saved.filter((n) => n.source === 'gh');
    expect(gh).toHaveLength(20);
    expect(gh.filter((n) => n.providers.includes('gh_detail'))).toHaveLength(3);
  });

  it('게시판 시간 상한이 지나면 GH 상세를 미룬다', async () => {
    const board = fakeClient();
    const { stats } = await runIngest(fakeClient(), fakeStore(), () => {}, { ...opts, boardClient: board, ghPages: 1, boardDeadline: 0, clock: () => 1 });
    expect(stats.gh_items).toBe(20);
    expect(stats.gh_detailed).toBe(0);
  });

  it('이미 상세가 있는 마감 공고는 다시 읽지 않는다', async () => {
    const board = fakeClient();
    const store = { ...fakeStore(), ghDetailedIds: async () => ok(new Set(['sr7155-855'])) };
    await runIngest(fakeClient(), store, () => {}, { ...opts, boardClient: board, ghPages: 1, ghDetailBudget: 100 });
    const details = board.log.filter((c) => c.endpoint.startsWith('gh_') && c.endpoint.endsWith('_detail')).map((c) => c.params.pbancNo);
    expect(details).not.toContain('855');
    expect(details).toHaveLength(19);
  });
});

describe('SH 단계', () => {
  it('모집공고만 남기고, 같은 쪽이 되풀이되면 멈추고, 상세는 상한까지만', async () => {
    const board = fakeClient();
    const store = fakeStore();
    const { stats } = await runIngest(fakeClient(), store, () => {}, { ...opts, boardClient: board, shPages: 3, shDetailBudget: 2 });
    const lists = board.log.filter((c) => c.endpoint === 'sh_list');
    expect(lists.map((c) => c.params.page)).toEqual(['1', '2']);
    expect(lists[0]?.params).toMatchObject({ isRecrnoti: 'Y' });
    // 10건 중 "당첨자 및 예비자 발표"·"(일정 변경) … 일정 변경 공고"는 빠진다
    expect(stats.sh_items).toBe(8);
    expect(stats.sh_detailed).toBe(2);
    const sh = store.saved.filter((n) => n.source === 'sh');
    expect(sh).toHaveLength(8);
    expect(sh.some((n) => /당첨자/.test(n.title))).toBe(false);
    expect(sh.filter((n) => n.providers.includes('sh_detail'))).toHaveLength(2);
    // 상세는 최근 게시 순
    expect(board.log.filter((c) => c.endpoint === 'sh_detail').map((c) => c.params.seq)).toEqual(['314821', '314144']);
  });

  it('이미 상세가 있는 지난 공고는 다시 읽지 않는다', async () => {
    const board = fakeClient();
    const store = { ...fakeStore(), shDetailedIds: async () => ok(new Set(['312005', '314821'])) };
    await runIngest(fakeClient(), store, () => {}, { ...opts, boardClient: board, shPages: 1, shDetailBudget: 100 });
    const seqs = board.log.filter((c) => c.endpoint === 'sh_detail').map((c) => c.params.seq);
    expect(seqs).not.toContain('312005');
    expect(seqs).toHaveLength(7);
  });

  it('목록이 막혀도 나머지는 저장하고 partial', async () => {
    const store = fakeStore();
    const { status, stats } = await runIngest(fakeClient(), store, () => {}, { ...opts, boardClient: fakeClient({ sh_list: true }) });
    expect(status).toBe('partial');
    expect(stats.sh_items).toBe(0);
    expect(store.saved.some((n) => n.source === 'gh')).toBe(true);
  });

  it('목록 표를 못 읽으면 parse 오류', async () => {
    const board = fakeClient();
    board.postText = async (endpoint) => ok(endpoint === 'sh_list' ? '<html>점검 중</html>' : '');
    const { stats } = await runIngest(fakeClient(), fakeStore(), () => {}, { ...opts, boardClient: board });
    expect(stats.errors.some((e) => e.source === 'sh_list' && e.code === 'parse')).toBe(true);
  });

  it('지방공사 목록이 빈 화면이면 한 번만 다시 읽는다', async () => {
    const board = fakeClient();
    const real = board.getText;
    let calls = 0;
    board.getText = async (endpoint, params) => {
      if (endpoint !== 'locorp_incheon_list') return real(endpoint, params);
      calls += 1;
      return calls === 1 ? ok('<html></html>') : real(endpoint, params);
    };
    const { stats } = await runIngest(fakeClient(), fakeStore(), () => {}, { ...opts, boardClient: board });
    expect(calls).toBe(2);
    expect(stats.errors.some((e) => e.source === 'locorp_incheon_list')).toBe(false);
  });

  it('다시 읽어도 비면 무엇이 왔는지 남기고 멈춘다', async () => {
    const board = fakeClient();
    const real = board.getText;
    let calls = 0;
    board.getText = async (endpoint, params) => {
      if (endpoint !== 'locorp_incheon_list') return real(endpoint, params);
      calls += 1;
      return ok('<html><title>서비스 점검</title><script>x()</script><p>잠시 뒤 다시 이용해 주세요</p></html>');
    };
    const { stats } = await runIngest(fakeClient(), fakeStore(), () => {}, { ...opts, boardClient: board });
    expect(calls).toBe(2);
    expect(stats.errors.find((e) => e.source === 'locorp_incheon_list')?.message).toMatch(/제목 서비스 점검, 글자 ".*잠시 뒤 다시 이용해 주세요"/);
  });
});

describe('자격 조건', () => {
  function eligibilityStore(cands: PdfCandidate[] = []) {
    const writes: EligibilityWrite[] = [];
    const store = {
      ...fakeStore(),
      writes,
      async setEligibility(w: EligibilityWrite): Promise<Result<string>> {
        writes.push(w);
        return ok('set');
      },
      async ghPdfCandidates(limit: number): Promise<Result<PdfCandidate[]>> {
        return ok(cands.slice(0, limit));
      },
    };
    return store;
  }

  it('저장된 공고마다 계층별 자격 조건을 함께 저장하고, upsert에는 보내지 않는다', async () => {
    const store = eligibilityStore();
    const { stats } = await runIngest(fakeClient(), store, () => {}, { ...opts, boardClient: fakeClient(), shPages: 1, shDetailBudget: 1 });
    expect(stats.eligibility_set).toBe(store.saved.length);
    expect(store.saved.every((n) => !('eligibility' in n))).toBe(true);
    // SH 상세 본문에서 읽은 신혼부부 공고
    const sh = store.writes.find((w) => w.source === 'sh' && w.rows.some((r) => r.source === 'text'));
    expect(sh?.rows.map((r) => r.target_group)).toEqual(['newlywed']);
    // 본문이 없는 공고는 유형 기준
    expect(store.writes.find((w) => w.source === 'lh')?.rows[0]?.source).toBe('law');
  });

  it('상세가 더 자세해서 건너뛴 공고는 비어 있을 때만 채운다', async () => {
    const store = eligibilityStore();
    store.upsert = async (n) => {
      store.saved.push(n);
      return ok('skipped_less_complete');
    };
    await runIngest(fakeClient(), store, () => {}, opts);
    expect(store.writes.length).toBeGreaterThan(0);
    expect(store.writes.every((w) => w.onlyIfEmpty === true)).toBe(true);
  });

  it('같은 입력이면 자격 조건을 넣은 해시도 같다 (매 회차 updated가 되지 않는다)', async () => {
    const a = eligibilityStore();
    await runIngest(fakeClient(), a, () => {}, opts);
    const b = eligibilityStore();
    const client = fakeClient();
    await runIngest(client, b, () => {}, opts);
    expect(b.saved.map((n) => n.content_hash)).toEqual(a.saved.map((n) => n.content_hash));
  });

  const pdfText = 'x'.repeat(600) + ' 청년 : 19세 이상 39세 이하 무주택자 도시근로자 가구원수별 가구당 월평균소득의 100% 이하';
  const cand = (id: string, url: string): PdfCandidate => ({ source_notice_id: id, title: '청년 매입임대 모집공고', house_type: '매입임대', file_name: '공고문.pdf', file_url: url });

  it('GH 공고문 PDF: 먼저 실패로 적고, 읽으면 성공으로 덮는다. 스캔본·받기 실패는 실패로 남는다', async () => {
    const store = eligibilityStore([
      cand('sr7155-1', 'https://apply-cdn.gh.or.kr/ok'),
      cand('sr7155-2', 'https://apply-cdn.gh.or.kr/scan'),
      cand('sr7155-3', 'https://apply-cdn.gh.or.kr/broken'),
      cand('sr7155-4', 'https://apply-cdn.gh.or.kr/over-limit'),
    ]);
    const stats = await runGhPdf(fakeClient(), store, () => {}, {
      limit: 3,
      pdfText: async (bytes) => (new TextDecoder().decode(bytes).endsWith('/ok') ? pdfText : '   '),
    });
    expect(stats).toMatchObject({ candidates: 3, read: 1, failed: 2 });
    expect(store.writes.map((w) => [w.source_notice_id, w.pdf?.ok, w.rows.length > 0])).toEqual([
      ['sr7155-1', false, false],
      ['sr7155-1', true, true],
      ['sr7155-2', false, false],
      ['sr7155-3', false, false],
    ]);
    expect(store.writes[1]?.rows[0]).toMatchObject({ target_group: 'youth', age_min: 19, age_max: 39, income_limit_pct: 100, source: 'pdf', source_ref: expect.stringMatching(/공고문\.pdf$/) });
  });

  it('PDF 글자 추출이 예외를 던지면 실패로 남는다', async () => {
    const store = eligibilityStore([cand('sr7155-1', 'https://apply-cdn.gh.or.kr/ok')]);
    const stats = await runGhPdf(fakeClient(), store, () => {}, { pdfText: async () => { throw new Error('bad pdf'); } });
    expect(stats.failed).toBe(1);
    expect(store.writes.map((w) => w.pdf)).toEqual([{ url: 'https://apply-cdn.gh.or.kr/ok', ok: false }]);
  });

  it('지방공사 공고문 PDF: 접수 기간을 회차로 저장하고 자격 조건도 읽는다. 기간이 없으면 회차는 건너뛴다', async () => {
    const periods: Array<{ source_notice_id: string; starts_at: string; ends_at: string | null }> = [];
    const base = eligibilityStore();
    const store = {
      ...base,
      async locorpPdfCandidates(limit: number): Promise<Result<PdfCandidate[]>> {
        return ok([cand('daejeon-24819', 'https://www.dcco.kr/web/board/download.do?ok'), cand('ulsan-4645', 'https://www.umca.co.kr/umca/bbs/FileDown.do?noperiod')].slice(0, limit));
      },
      async setLocorpPeriod(input: { source_notice_id: string; starts_at: string; ends_at: string | null }): Promise<Result<string>> {
        periods.push(input);
        return ok('set');
      },
    };
    const stats = await runLocorpPdf(fakeClient(), store, () => {}, {
      limit: 2,
      // 접수 기간은 오늘 근처만 본다 → 시계를 고정
      clock: () => Date.parse('2026-12-20T00:00:00Z'),
      pdfText: async (bytes) => (new TextDecoder().decode(bytes).endsWith('?ok') ? `${pdfText} ■ 공급일정 신청 접수 2026. 12. 21.(월) ~ 2026. 12. 24.(목)` : pdfText),
    });
    expect(stats).toMatchObject({ candidates: 2, read: 2, failed: 0, periods: 1 });
    expect(periods).toEqual([{ source_notice_id: 'daejeon-24819', starts_at: '2026-12-21T00:00:00+09:00', ends_at: '2026-12-24T23:59:59+09:00' }]);
    expect(base.writes.map((w) => [w.source, w.source_notice_id, w.pdf?.ok])).toEqual([
      ['locorp', 'daejeon-24819', false],
      ['locorp', 'daejeon-24819', true],
      ['locorp', 'ulsan-4645', false],
      ['locorp', 'ulsan-4645', true],
    ]);
    const none = await runLocorpPdf(fakeClient(), eligibilityStore(), () => {}, { pdfText: async () => pdfText });
    expect(none.candidates).toBe(0);
  });

  it('마감 시각이 지나면 건너뛰고, 저장소에 PDF 함수가 없으면 아무것도 안 한다', async () => {
    const store = eligibilityStore([cand('sr7155-1', 'https://apply-cdn.gh.or.kr/ok')]);
    const late = await runGhPdf(fakeClient(), store, () => {}, { pdfText: async () => pdfText, deadline: 0, clock: () => 1 });
    expect(late).toMatchObject({ candidates: 1, read: 0 });
    expect(store.writes).toHaveLength(0);
    const none = await runGhPdf(fakeClient(), fakeStore(), () => {}, { pdfText: async () => pdfText });
    expect(none.candidates).toBe(0);
  });

  it('후보 조회가 실패하면 오류로 남긴다', async () => {
    const store = { ...eligibilityStore(), ghPdfCandidates: async () => err({ code: 'api' as const, source: 'db', message: 'down' }) };
    const stats = await runGhPdf(fakeClient(), store, () => {}, { pdfText: async () => pdfText });
    expect(stats.errors[0]?.message).toBe('down');
  });

  it('금액 PDF: 표를 찾으면 금액을 저장하고, 못 찾아도 읽은 것으로 남긴다. 받기 실패는 실패로', async () => {
    const writes: PdfAmountsWrite[] = [];
    const cands: AmountPdfCandidate[] = [
      { ...cand('6942', 'https://soco.seoul.go.kr/table'), source: 'seoul_youth' },
      { ...cand('6944', 'https://soco.seoul.go.kr/image'), source: 'seoul_youth' },
      { ...cand('sr7155-9', 'https://apply-cdn.gh.or.kr/broken'), source: 'gh' },
    ];
    const store = {
      ...fakeStore(),
      async amountPdfCandidates(limit: number): Promise<Result<AmountPdfCandidate[]>> {
        return ok(cands.slice(0, limit));
      },
      async setPdfAmounts(w: PdfAmountsWrite): Promise<Result<string>> {
        writes.push(w);
        return ok(w.ok && w.rows?.length ? 'set' : 'marked');
      },
    };
    const table = ['[공급현황] (단위 : 원)', '(타입) 호수 보증금액(기준) 임대료', '17.05㎡', '(26A)', '1509호 73,561,000 320,000'].join('\n');
    const stats = await runAmountPdf(fakeClient(), store, () => {}, {
      limit: 3,
      pdfText: async (bytes) => `${pdfText}\n${new TextDecoder().decode(bytes).endsWith('table') ? table : ''}`,
    });
    expect(stats).toMatchObject({ candidates: 3, read: 1, failed: 1 });
    expect(writes.map((w) => [w.source_notice_id, w.ok, w.rows?.length ?? null])).toEqual([
      ['6942', false, null],
      ['6942', true, 1],
      ['6944', false, null],
      ['6944', true, 0],
      ['sr7155-9', false, null],
    ]);
    expect(writes[1]?.rows?.[0]).toEqual({ name: '26A', area: 17.05, deposit: 73_561_000, rent: 320_000, households: null });
    const none = await runAmountPdf(fakeClient(), fakeStore(), () => {}, { pdfText: async () => pdfText });
    expect(none.candidates).toBe(0);
  });

  it('당첨자 발표 PDF: 일시를 찾으면 저장하고, 못 찾아도 읽은 것으로 남긴다', async () => {
    const writes: PdfWinnerWrite[] = [];
    const cands: AmountPdfCandidate[] = [
      { ...cand('6941', 'https://soco.seoul.go.kr/dated'), source: 'seoul_youth' },
      { ...cand('daejeon-1', 'https://www.dcco.kr/nodate'), source: 'locorp' },
      { ...cand('sr7155-9', 'https://apply-cdn.gh.or.kr/broken'), source: 'gh' },
    ];
    const store = {
      ...fakeStore(),
      async winnerPdfCandidates(limit: number): Promise<Result<AmountPdfCandidate[]>> {
        return ok(cands.slice(0, limit));
      },
      async setPdfWinner(w: PdfWinnerWrite): Promise<Result<string>> {
        writes.push(w);
        return ok(w.ok && w.winner_at ? 'set' : 'marked');
      },
    };
    const stats = await runWinnerPdf(fakeClient(), store, () => {}, {
      limit: 3,
      clock: () => Date.parse('2026-12-22T00:00:00Z'),
      pdfText: async (bytes) =>
        `${pdfText}\n${new TextDecoder().decode(bytes).endsWith('dated') ? '■ 당첨자 발표 : 2026.12.24.(목) 17:00' : '순번 발표 2027. 3월 중'}`,
    });
    expect(stats).toMatchObject({ candidates: 3, read: 1, failed: 1 });
    expect(writes.map((w) => [w.source_notice_id, w.ok, w.winner_at ?? null])).toEqual([
      ['6941', false, null],
      ['6941', true, '2026-12-24T17:00:00+09:00'],
      ['daejeon-1', false, null],
      ['daejeon-1', true, null],
      ['sr7155-9', false, null],
    ]);
  });

  it('수집 회차는 PDF를 받지 않는다', async () => {
    const store = eligibilityStore([cand('sr7155-1', 'https://apply-cdn.gh.or.kr/ok')]);
    const client = fakeClient();
    await runIngest(fakeClient(), store, () => {}, { ...opts, boardClient: client, ghPages: 1, ghDetailBudget: 0, shDetailBudget: 0 });
    expect(client.log.some((c) => c.params.url !== undefined)).toBe(false);
  });
});
