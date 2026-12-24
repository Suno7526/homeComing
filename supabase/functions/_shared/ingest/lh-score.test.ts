import { parseCutoff, parseLhScores, runLhScores, scoreArea, type LhScoreRow } from './lh-score.ts';
import { ok } from './types.ts';

const raw = (o: Record<string, string>) => ({
  PAN_ID: 'P1', PAN_NM: '포항흥해 국민임대주택 입주자 추가모집공고', SPL_TP_NM: '국민임대', SBD_LGO_NO: 'C1', SBD_LGO_NM: '포항흥해 국민임대주택', CNP_NM: '경상북도', SGG_NM: '포항시 북구',
  LTST_NM: '29A', GMY_STND_DESC: '7337000', RFE_STND_DESC: '131530', RCR_PAN_DT: '20260212', PWI_PNE_SCR_CTS: '', RQS_TP_NM: '일반공급', SPL_RMNO: '22', RQPR_CNT: '81', CM_RT: '0', ...o,
});
const res = (...list: Record<string, string>[]) => [{ dsSch: [{}] }, { dsList: list.map(raw) }];

describe('LH 건설임대 합격점수', () => {
  it('일반과 예비를 합칠 때 신청자를 두 번 세지 않는다', () => {
    const [r, ...rest] = parseLhScores(res({ PWI_PNE_SCR_CTS: '1순위, 6점  당첨 (1순위, 5점  경쟁)' }, { RQS_TP_NM: '예비자', SPL_RMNO: '23', RQPR_CNT: '59', PWI_PNE_SCR_CTS: '3순위, 0점  당첨 ' }))!;
    expect(rest).toEqual([]);
    expect(r).toMatchObject({ pan_id: 'P1', date: '2026-02-12', sigungu: '포항시 북구', area: 29, target: '일반', supply: 45, requests: 81, cutoff: '3순위 0점까지 당첨', cutoff_rank: 3, cutoff_score: 0 });
  });

  it('국민임대 우선공급(특정 대상)은 뺀다', () => {
    expect(parseLhScores(res({}, { RQS_TP_NM: '장애인', SPL_RMNO: '5', RQPR_CNT: '99' }))).toMatchObject([{ supply: 22, requests: 81 }]);
  });

  it('행복주택은 함께 뽑는 계층마다 한 줄, 계층 줄에 신청이 있으면 그 모집도 더한다', () => {
    const happy = { SPL_TP_NM: '행복주택', LTST_NM: '16A 대학생/청년', GMY_STND_DESC: '청년 계층 : 17560000, 대학생 계층 : 16585000' };
    const joint = parseLhScores(res({ ...happy, RQS_TP_NM: '대학생 계층', SPL_RMNO: '90', RQPR_CNT: '0' }, { ...happy, SPL_RMNO: '90', RQPR_CNT: '327' }, { ...happy, RQS_TP_NM: '예비자', SPL_RMNO: '40', RQPR_CNT: '237' }))!;
    expect(joint.map((r) => [r.target, r.supply, r.requests])).toEqual([['청년', 130, 327], ['대학생', 130, 327]]);
    const couple = { SPL_TP_NM: '행복주택', LTST_NM: '55A', GMY_STND_DESC: '신혼부부 · 한부모가족 계층 : 223200000' };
    expect(parseLhScores(res({ ...couple, RQS_TP_NM: '신혼부부 · 한부모가족 계층', SPL_RMNO: '55', RQPR_CNT: '5824' }, { ...couple, SPL_RMNO: '28', RQPR_CNT: '5059' }, { ...couple, RQS_TP_NM: '예비자', SPL_RMNO: '83', RQPR_CNT: '5031' }))).toMatchObject([{ target: '신혼부부', supply: 166, requests: 5824 }]);
  });

  it('집계 전인 공고(신청이 모두 0)는 쓰지 않고, 일부만 0이면 미달로 남긴다', () => {
    expect(parseLhScores(res({ RQPR_CNT: '0' }))).toEqual([]);
    expect(parseLhScores(res({}, { LTST_NM: '46A', RQPR_CNT: '0', PWI_PNE_SCR_CTS: '(미달)' }))?.[1]).toMatchObject({ requests: 0, cutoff: '미달' });
    expect(parseLhScores({ error: 1 })).toBeNull();
  });

  it('합격선 글: 개인을 가리킬 수 있는 값은 남기지 않는다', () => {
    expect(parseCutoff('1순위, 6점  당첨 (1순위, 5점  경쟁)')).toEqual({ cutoff: '1순위 6점부터 당첨, 5점은 경쟁', cutoff_rank: 1, cutoff_score: 5 });
    expect(parseCutoff('(2순위, 3점  경쟁)').cutoff).toBe('2순위 3점에서 경쟁');
    expect(parseCutoff('10점 , 당해지역:전입일자(20110414), 세대구성원수(2), 신청자연령(70) 당첨 ')).toEqual({ cutoff: '10점까지 당첨', cutoff_rank: null, cutoff_score: 10 });
    expect(parseCutoff('소득50%이하, 1순위, 7점  당첨 (소득50%이하, 2순위, 6점  경쟁)').cutoff).toBe('소득 50% 이하 1순위 7점부터 당첨, 소득 50% 이하 2순위 6점은 경쟁');
    expect(parseCutoff('')).toEqual({ cutoff: null, cutoff_rank: null, cutoff_score: null });
  });

  it('주택형 이름에서 면적', () => {
    expect(['29A', '45.3400', '15평', '16평형', '55AH·55AL', 'A형'].map(scoreArea)).toEqual([29, 45.34, null, null, 55, null]);
  });

  it('시도마다 2년을 두 번에 나눠 묻고 한 번에 저장한다', async () => {
    const asked: Record<string, string>[] = [];
    const saved: { sido: string; ok: boolean; rows?: LhScoreRow[] }[] = [];
    const stats = await runLhScores(
      { get: async (_e, p) => (asked.push(p), ok(res({}))) },
      { lhScoreCandidates: async () => ok([{ sido: '경상북도' }]), setLhScores: async (i) => (saved.push(i), ok('set')) },
      () => {},
      { now: new Date('2026-12-24T02:00:00Z') },
    );
    expect(asked.map((p) => [p.CNP_NM, p.SRCH_BGNG_YMD, p.SRCH_END_YMD])).toEqual([['경상북도', '20251225', '20261224'], ['경상북도', '20241225', '20251224']]);
    expect(saved.map((s) => [s.ok, s.rows?.length])).toEqual([[false, undefined], [true, 2]]);
    expect(stats).toMatchObject({ candidates: 1, read: 1, failed: 0 });
  });
});
