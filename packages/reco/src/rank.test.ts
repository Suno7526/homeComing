import { buildPreferences } from './behavior';
import { rankNotices } from './rank';
import { NOW, eligibility, events, notice, profile, youth, youthRule } from './testing';

const p = { ...youth, preferred_regions: ['서울특별시'], budget_deposit_max: 50_000_000, budget_rent_max: 400_000 };

describe('rankNotices', () => {
  const fit = notice({ id: 'fit', eligibility: [youthRule] });
  const unknown = notice({ id: 'unknown', eligibility: null });
  const tooOld = notice({ id: 'old', eligibility: [{ ...youthRule, age_max: 20 }] });
  const closed = notice({ id: 'closed', eligibility: [youthRule], subscription_starts_at: '2026-12-01T10:00:00+09:00', subscription_ends_at: '2026-12-03T17:00:00+09:00' });
  const far = notice({ id: 'far', eligibility: [youthRule], region_sido: '부산광역시', region_sigungu: '해운대구' });

  it('부적합·마감 공고는 기본 목록에서 뺀다', () => {
    const ids = rankNotices(p, null, [fit, unknown, tooOld, closed, far], { now: NOW }).map((r) => r.notice.id);
    expect(ids).not.toContain('old');
    expect(ids).not.toContain('closed');
    expect(ids).toEqual(expect.arrayContaining(['fit', 'unknown', 'far']));
  });

  it('제목이 특정 대상만 모집하면 조건이 맞아도 확인 필요', () => {
    const status = (title: string, over = {}) => rankNotices({ ...p, ...over }, null, [notice({ title, eligibility: [youthRule] })], { now: NOW })[0]?.eligibility.status;
    expect(status('행복주택 입주자 모집')).toBe('eligible');
    for (const t of ['장애인 자립특화형 주택 여기가', '경기도형 창업특화주택', '자립준비청년 매입임대주택', '기숙사형 청년주택(여성전용)', '행복주택 가정어린이집 운영예정자 모집공고']) expect(status(t)).toBe('maybe');
    expect(status('다자녀 매입임대주택', { children_count: 0 })).toBe('maybe');
    expect(status('다자녀 매입임대주택', { children_count: 2 })).toBe('eligible');
  });

  it('점수 높은 순, 같은 조건이면 확인 필요(maybe)가 적합보다 뒤', () => {
    const ids = rankNotices(p, null, [unknown, far, fit], { now: NOW }).map((r) => r.notice.id);
    expect(ids).toEqual(['fit', 'unknown', 'far']);
  });

  it('"전체 보기"에서는 부적합도 사유와 함께 맨 뒤에', () => {
    const all = rankNotices(p, null, [tooOld, fit], { now: NOW, includeIneligible: true });
    expect(all.map((r) => r.notice.id)).toEqual(['fit', 'old']);
    expect(all[1]?.eligibility.status).toBe('ineligible');
    expect(all[1]?.explanations.some((e) => /나이/.test(e))).toBe(true);
  });

  it('includeClosed면 마감 공고도 포함', () => {
    expect(rankNotices(p, null, [closed], { now: NOW, includeClosed: true })).toHaveLength(1);
  });

  it('결과에 점수·자격·설명이 있다', () => {
    const [r] = rankNotices(p, null, [fit], { now: NOW });
    expect(r?.score).toBeGreaterThan(0);
    expect(r?.eligibility.status).toBe('eligible');
    expect(r?.explanations[0]).toBe('자격 조건 충족 (참고용)');
  });

  it('확인 필요 항목을 설명에 넣는다', () => {
    const [r] = rankNotices(profile({ preferred_regions: ['서울특별시'] }), null, [notice({ eligibility: [eligibility({ income_limit_pct: 100 })] })], { now: NOW });
    expect(r?.eligibility.status).toBe('maybe');
    expect(r?.explanations).toContain('확인 필요: 소득');
  });

  it('행동 보정으로 순서가 바뀐다 (최대 ±20%)', () => {
    const a = notice({ id: 'a', region_sigungu: '강남구', house_type: '행복주택', eligibility: [youthRule] });
    const b = notice({ id: 'b', region_sigungu: '노원구', house_type: '국민임대', eligibility: [youthRule], price_deposit_min: 150_000_000, area_min: 59, area_max: 84 });
    const pf = { ...p, preferred_types: ['행복주택'] };
    expect(rankNotices(pf, null, [a, b], { now: NOW }).map((r) => r.notice.id)).toEqual(['a', 'b']);
    // b와 비슷한 공고에 강하게 반응한 사용자
    const seen = notice({ id: 's', region_sigungu: '노원구', house_type: '국민임대', price_deposit_min: 150_000_000, area_min: 59 });
    const dis = notice({ id: 'd', region_sigungu: '강남구', house_type: '행복주택', price_deposit_min: 30_000_000, area_min: 26 });
    const prefs = buildPreferences([...events('s', 'apply_click', 15), ...events('d', 'dismiss', 10)], new Map([[seen.id, seen], [dis.id, dis]]), NOW);
    const ranked = rankNotices(pf, prefs, [a, b], { now: NOW });
    const sa = ranked.find((r) => r.notice.id === 'a')?.score ?? 0;
    const sb = ranked.find((r) => r.notice.id === 'b')?.score ?? 0;
    const base = rankNotices(pf, null, [a, b], { now: NOW });
    const baseA = base.find((r) => r.notice.id === 'a')?.score ?? 0;
    expect(sa).toBeGreaterThanOrEqual(Math.round(baseA * 0.8) - 1);
    expect(sa).toBeLessThan(baseA);
    expect(sb).toBeGreaterThan(base.find((r) => r.notice.id === 'b')?.score ?? 0);
    // 가점받은 공고에는 행동 사유가 마지막 설명으로 붙고, 감점된 공고에는 붙지 않는다
    expect(ranked.find((r) => r.notice.id === 'b')?.explanations.at(-1)).toBe('자주 본 지역이에요');
    expect(ranked.find((r) => r.notice.id === 'a')?.explanations).not.toContain('자주 본 지역이에요');
  });

  it('점수는 0~100으로 자른다', () => {
    const all = rankNotices(p, null, [fit, far, unknown], { now: NOW });
    for (const r of all) {
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(100);
    }
  });
});
