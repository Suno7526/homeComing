import { rateText } from './chance';
import { areaBucket, estimateOdds, liveDemand, type PastRow } from './odds';

const now = new Date('2026-12-24T00:00:00+09:00');
const single = { birth_year: 1999, marital_status: 'single' as const, marriage_years: null };
const engaged = { birth_year: 1995, marital_status: 'engaged' as const, marriage_years: null };
const row = (o: Partial<PastRow> = {}): PastRow => ({
  phase: 'past', source: 'sh', round_title: '2차 행복주택', result_date: '2026-09-16', program: '행복주택', near: false,
  sigungu: '구로구', complex_name: '가나마을', area: 29, target: '청년', supply: 10, requests: 100, priority_supply: null, priority_requests: null, ...o,
});

describe('내 조건 당첨 확률', () => {
  it('표기: 경쟁률과 평형 묶음', () => {
    expect([0.52, 9.26, 72.1, 1250].map(rateText)).toEqual(['0.5:1', '9.3:1', '72:1', '1,250:1']);
    expect([16, 29.5, 59.9, 84, 114, null].map(areaBucket)).toEqual(['20㎡ 미만', '20㎡대', '50㎡대', '60~84㎡', '85㎡ 이상', null]);
  });

  it('내 대상만 모아 확률을 낸다. 조건을 모르면 공급이 많은 대상', () => {
    const rows = [row(), row({ complex_name: '다라마을', requests: 300 }), row({ target: '고령자', supply: 50, requests: 50 })];
    expect(estimateOdds(rows, single, now)).toMatchObject({ target: '청년', personal: true, rate: 20, percent: 5, supply: 20, requests: 400, method: 'lottery', basis: 'past' });
    expect(estimateOdds(rows, null, now)).toMatchObject({ target: '고령자', personal: false, percent: 100 });
    expect(estimateOdds([], single, now)).toBeNull();
  });

  it('두 대상에 넣을 수 있으면 유리한 쪽을 고르고 알려 준다', () => {
    const r = estimateOdds([row(), row({ target: '신혼부부', requests: 40 })], engaged, now);
    expect(r).toMatchObject({ target: '신혼부부', rate: 4 });
    expect(r?.tips[0]).toEqual({ kind: 'target', best: '신혼부부', other: '청년', times: 2.5 });
  });

  it('덜 몰린 지역·평형·집을 유리한 순으로 알려 준다', () => {
    const r = estimateOdds(
      [row({ sigungu: '성동구', complex_name: '강변', area: 38, requests: 900 }), row({ requests: 50, supply: 20 }), row({ complex_name: '작은집', supply: 1, requests: 0, area: 16 })],
      single,
      now,
    )!;
    expect(r.regions.map((g) => g.label)).toEqual(['구로구', '성동구']);
    const tip = (k: string) => r.tips.find((t) => t.kind === k);
    expect(tip('region')).toMatchObject({ groups: [{ label: '구로구' }] });
    expect(tip('area')).toMatchObject({ groups: [{ label: '20㎡대', rate: 2.5 }] });
    // 한 명만 뽑는 집은 우연이 커서 추천하지 않는다
    expect(tip('home')).toMatchObject({ groups: [{ label: '가나마을', detail: '구로구 · 29㎡' }] });
  });

  it('이 공고에 없는 지역·평형은 권하지 않는다', () => {
    const rows = [row({ near: true, sigungu: '성동구', complex_name: '강변', area: 38, requests: 900 }), row({ requests: 50, supply: 20 })];
    expect(estimateOdds(rows, single, now, { areasKnown: true, typeAreas: [36] })?.tips).toEqual([]);
    expect(estimateOdds(rows, single, now, { typeAreas: [26] })?.tips.map((t) => t.kind)).toEqual(['region', 'area', 'home']);
  });

  it('어디나 비슷하면 방법을 지어내지 않는다', () => {
    expect(estimateOdds([row(), row({ sigungu: '노원구', complex_name: '나라', requests: 105 })], single, now)?.tips).toEqual([]);
  });

  it('신청이 거의 없던 곳은 몇 배인지 말하지 않는다', () => {
    const r = estimateOdds([row(), row({ sigungu: '노원구', complex_name: '나라', requests: 0 })], single, now);
    expect(r?.tips.find((t) => t.kind === 'region')).toMatchObject({ times: null });
  });

  it('전체가 미달이면 덜 몰린 곳을 권하지 않고, 평형만 다른 같은 집은 한 번만 권한다', () => {
    expect(estimateOdds([row({ requests: 2 }), row({ complex_name: '다라마을', requests: 8 })], single, now)?.tips).toEqual([]);
    const r = estimateOdds([row({ requests: 20 }), row({ area: 36, requests: 30 }), row({ complex_name: '다라마을', requests: 900 })], single, now)!;
    expect(r.tips.find((t) => t.kind === 'home')).toMatchObject({ groups: [{ label: '가나마을', detail: '구로구 · 29㎡' }] });
  });

  it('SH 행복주택에 우선공급이 있으면 우선공급부터', () => {
    const rows = [row({ priority_supply: 2, priority_requests: 60 })];
    expect(estimateOdds(rows, single, now, { noticeSource: 'sh' })?.tips).toEqual([{ kind: 'priority' }]);
    // 다른 기관 공고에 SH 규칙을 말하지 않는다
    expect(estimateOdds(rows, single, now, { noticeSource: 'lh' })?.tips).toEqual([]);
  });

  it('여러 회차는 회차별 경쟁률의 중앙값, 같은 시군구가 3회 이상이면 그것만', () => {
    const past = (i: number, requests: number, near: boolean) => row({ source: 'applyhome', program: null, round_title: `공고${i}`, target: '일반', requests, near });
    const rows = [past(1, 10, true), past(2, 30, true), past(3, 900, true), past(4, 5000, false)];
    expect(estimateOdds(rows, null, now)).toMatchObject({ rate: 3, near: true, method: 'unknown' });
    expect(estimateOdds(rows.slice(1), null, now)).toMatchObject({ rate: 90, near: false });
  });

  it('이 공고의 최종 결과가 있으면 지난 회차 대신 그것만', () => {
    expect(estimateOdds([row(), row({ phase: 'self', requests: 20 })], single, now)).toMatchObject({ basis: 'self', rate: 2 });
  });

  it('같은 단지의 지난 결과가 있으면 그것만 쓰고, 집·평형마다 가장 최근 합격선을 들어가기 쉬운 순으로 준다', () => {
    const kookmin = (o: Partial<PastRow>) => row({ source: 'lh', program: '국민임대', target: '일반', same_home: true, ...o });
    const rows = [
      kookmin({ result_date: '2025-01-01', round_title: '작년', requests: 30, cutoff: '미달' }),
      kookmin({ result_date: '2026-01-01', round_title: '올해', requests: 50, cutoff: '1순위 6점까지 당첨', cutoff_rank: 1, cutoff_score: 6 }),
      kookmin({ result_date: '2026-01-01', round_title: '올해', requests: 10, area: 46, cutoff: '3순위 2점까지 당첨', cutoff_rank: 3, cutoff_score: 2 }),
      kookmin({ complex_name: '다른단지', requests: 9999, same_home: false }),
    ];
    const r = estimateOdds(rows, single, now)!;
    expect(r).toMatchObject({ sameHome: true, near: false, rate: 3, method: 'score', target: '일반' });
    expect(r.cutoffs).toEqual([
      { label: '가나마을', detail: '구로구 · 46㎡', text: '3순위 2점까지 당첨', short: false },
      { label: '가나마을', detail: '구로구 · 29㎡', text: '1순위 6점까지 당첨', short: false },
    ]);
    expect(estimateOdds([row({ program: '행복주택 신혼희망' })], single, now)?.method).toBe('lottery');
  });

  it('순위별 신청 수가 있으면 앞 순위가 먼저 뽑히고 남은 자리로 순위별 확률을 낸다', () => {
    const rows = [
      row({ program: '매입임대 청년', supply: 4, requests: 100, rank_requests: [2, 48, 50] }),
      row({ program: '매입임대 청년', complex_name: '다라마을', supply: 1, requests: 60, rank_requests: [8, 2, 50] }),
      row({ program: '매입임대 청년', round_title: '예전', result_date: '2025-01-01', requests: 30, rank_requests: [30, 0, 0] }),
    ];
    expect(estimateOdds(rows, single, now)?.ranks).toEqual([
      { rank: 1, requests: 10, percent: 30 },
      { rank: 2, requests: 50, percent: 4 },
      { rank: 3, requests: 100, percent: 0 },
    ]);
    expect(estimateOdds([row()], single, now)).toMatchObject({ ranks: [], rankRound: null });
    // 이 공고 결과에 순위가 없으면 지난 회차의 순위별 확률을 회차 이름과 함께 준다
    expect(estimateOdds([row({ phase: 'self', round_title: '이번' }), ...rows], single, now)).toMatchObject({ basis: 'self', rankRound: { title: '2차 행복주택', source: 'sh' }, ranks: [{ percent: 30 }, {}, {}] });
  });

  it('접수 중 신청 현황은 확률로 쓰지 않고 따로 준다', () => {
    const live = [row({ phase: 'live', requests: 5 }), row({ phase: 'live', complex_name: '빈집', requests: 0 })];
    expect(estimateOdds(live, single, now)).toBeNull();
    expect(liveDemand(live)).toMatchObject({ supply: 20, requests: 5, rate: 0.25, homes: [{ label: '빈집' }, { label: '가나마을' }] });
    expect(liveDemand([row({ phase: 'live', requests: 0 })])).toBeNull();
  });
});
