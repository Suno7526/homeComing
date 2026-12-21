import type { ApiClient } from './client.ts';
import { competitionOp, parseCompetition, parseRate, runCompetition, splitApplyhomeId, type CompetitionWrite } from './competition.ts';
import { err, ok } from './types.ts';

// 응답 칸 이름은 공공데이터포털 Swagger 모델 그대로 (2026-12-21). 값은 지어낸 예시
describe('청약홈 경쟁률', () => {
  it('경쟁률 표기: 숫자 · "n:1" · 미달(△) · 빈 값', () => {
    expect(parseRate('12.34')).toEqual({ rate: 12.34, under: false });
    expect(parseRate(7)).toEqual({ rate: 7, under: false });
    expect(parseRate('3.5 : 1')).toEqual({ rate: 3.5, under: false });
    expect(parseRate('(△3)')).toEqual({ rate: null, under: true });
    expect(parseRate('-')).toEqual({ rate: null, under: false });
    expect(parseRate(null)).toEqual({ rate: null, under: false });
  });

  it('공급 유형 → 오퍼레이션, 공고 번호 나누기', () => {
    expect(competitionOp('공공지원민간임대')).toBe('cmpet_pvt_rent');
    expect(competitionOp('민간임대')).toBe('cmpet_urbty');
    expect(competitionOp('공공분양')).toBe('cmpet_apt');
    expect(competitionOp('국민임대')).toBeNull();
    expect(splitApplyhomeId('2026850059/2026850059')).toEqual({ houseManageNo: '2026850059', pblancNo: '2026850059' });
    expect(splitApplyhomeId('abc')).toBeNull();
  });

  it('공공지원민간임대: 공급유형 코드별 배정 세대·접수 건수, 다른 공고 줄은 거른다', () => {
    const r = parseCompetition(
      {
        data: [
          { HOUSE_MANAGE_NO: '2026810011', PBLANC_NO: '2026810011', HOUSE_TY: '026.9800A', SUPLY_HSHLDCO: 40, SPSPLY_KND_CODE: 'SY', SPSPLY_KND_NM: '청년', SPSPLY_KND_HSHLDCO: 30, REQ_CNT: 450, CMPET_RATE: '15' },
          { HOUSE_MANAGE_NO: '2026810011', PBLANC_NO: '2026810011', HOUSE_TY: '026.9800A', SUPLY_HSHLDCO: 40, SPSPLY_KND_CODE: '00', SPSPLY_KND_NM: '일반공급', SPSPLY_KND_HSHLDCO: 10, REQ_CNT: 5, CMPET_RATE: '(△5)' },
          { HOUSE_MANAGE_NO: '2026810099', PBLANC_NO: '2026810099', HOUSE_TY: '059.0000', SPSPLY_KND_CODE: 'SY', REQ_CNT: 1 },
          // 실측: 없는 특별공급도 공급 0·접수 0으로 온다 → 뺀다
          { HOUSE_MANAGE_NO: '2026810011', PBLANC_NO: '2026810011', HOUSE_TY: '026.9800A', SUPLY_HSHLDCO: 40, SPSPLY_KND_CODE: 'SO', SPSPLY_KND_NM: '고령자', SPSPLY_KND_HSHLDCO: 0, REQ_CNT: '0', CMPET_RATE: '-' },
        ],
      },
      'cmpet_pvt_rent',
      '2026810011',
      '2026810011',
    );
    expect(r.ok && r.value).toEqual([
      { house_type: '026.9800A', kind: '청년', reside: null, rank: null, supply: 30, requests: 450, rate: 15, under: false },
      { house_type: '026.9800A', kind: '일반', reside: null, rank: null, supply: 10, requests: 5, rate: null, under: true },
    ]);
  });

  it('APT: 순위·거주지역 줄, 취소후재공급: 칸으로 펼친 공급유형', () => {
    const apt = parseCompetition(
      { data: [{ HOUSE_MANAGE_NO: 1, PBLANC_NO: 1, HOUSE_TY: '059.9700A', SUPLY_HSHLDCO: '120', SUBSCRPT_RANK_CODE: '1', RESIDE_SECD: '01', RESIDE_SENM: '해당지역', REQ_CNT: '1,234', CMPET_RATE: '10.28' }] },
      'cmpet_apt',
      '1',
      '1',
    );
    expect(apt.ok && apt.value[0]).toMatchObject({ kind: '일반', reside: '해당지역', rank: 1, supply: 120, requests: 1234, rate: 10.28 });
    const canc = parseCompetition(
      { data: [{ HOUSE_MANAGE_NO: '9', PBLANC_NO: '9', HOUSE_TY: '084', NORMAL_HSHLDCO: 2, NORMAL_REQ_CNT: 80, NORMAL_CMPET_RATE: '40', NWWDS_HSHLDCO: 1, NWWDS_REQ_CNT: 0, MNYCH_HSHLDCO: 0, MNYCH_REQ_CNT: 0 }] },
      'cmpet_canc',
      '9',
      '9',
    );
    expect(canc.ok && canc.value.map((x) => [x.kind, x.supply, x.requests])).toEqual([
      ['일반', 2, 80],
      ['신혼부부', 1, 0],
    ]);
  });

  it('오류 응답', () => {
    const r = parseCompetition({ code: -4, msg: '등록되지 않은 인증키 입니다.' }, 'cmpet_apt', '1', '1');
    expect(!r.ok && r.error.message).toContain('인증키');
  });

  function client(responses: Record<string, unknown>): ApiClient & { params: Record<string, string>[] } {
    const params: Record<string, string>[] = [];
    return {
      params,
      async get(_e, p) {
        params.push(p);
        const v = responses[p['cond[HOUSE_MANAGE_NO::EQ]'] ?? ''];
        return v === undefined ? err({ code: 'http', message: 'HTTP 500', status: 500 }) : ok(v);
      },
      post: async () => ok(null),
      getText: async () => ok(''),
      postText: async () => ok(''),
      getBytes: async () => ok(new Uint8Array()),
      calls: () => params.length,
    };
  }

  it('회차: 받은 공고·아직 빈 공고·실패를 나눠 적고, 인증키 오류면 멈춘다', async () => {
    const writes: CompetitionWrite[] = [];
    const store = {
      async competitionCandidates() {
        return ok([
          { source_notice_id: '11/11', supply_type: '공공지원민간임대' },
          { source_notice_id: '22/22', supply_type: '민간임대' },
          { source_notice_id: '33/33', supply_type: '공공분양' },
          { source_notice_id: '44/44', supply_type: '국민임대' },
        ]);
      },
      async setCompetition(w: CompetitionWrite) {
        writes.push(w);
        return ok('set');
      },
    };
    const c = client({
      '11': { data: [{ HOUSE_MANAGE_NO: '11', PBLANC_NO: '11', HOUSE_TY: '26', SPSPLY_KND_CODE: 'SY', SPSPLY_KND_HSHLDCO: 3, REQ_CNT: 30 }] },
      '22': { data: [] },
    });
    const stats = await runCompetition(c, store, () => {});
    expect(stats).toMatchObject({ candidates: 4, read: 1, empty: 1, failed: 1 });
    expect(writes.map((w) => [w.source_notice_id, w.op, w.ok, w.rows?.length ?? null])).toEqual([
      ['11/11', 'cmpet_pvt_rent', true, 1],
      ['22/22', 'cmpet_urbty', true, 0],
      ['33/33', 'cmpet_apt', false, null],
    ]);
    expect(c.params[0]).toMatchObject({ 'cond[HOUSE_MANAGE_NO::EQ]': '11', 'cond[PBLANC_NO::EQ]': '11' });

    const keyErr = client({ '11': { code: -4, msg: '등록되지 않은 인증키 입니다.' }, '22': { data: [] } });
    const stopped = await runCompetition(keyErr, store, () => {});
    expect(stopped).toMatchObject({ failed: 1, read: 0, empty: 0 });
    expect(keyErr.params).toHaveLength(1);
  });
});
