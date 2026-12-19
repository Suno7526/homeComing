import { behaviorMultiplier, buildPreferences, noticeFeatures } from './behavior';
import { recoConfig } from './reco.config';
import { NOW, events, notice } from './testing';

const gangnam = notice({ id: 'g', region_sigungu: '강남구', house_type: '행복주택' });
const nowon = notice({ id: 'n', region_sigungu: '노원구', house_type: '국민임대', price_deposit_min: 150_000_000, area_min: 59, area_max: 84 });
const byId = new Map([gangnam, nowon].map((n) => [n.id, n]));

describe('noticeFeatures', () => {
  it('지역·유형·가격대·면적대', () => {
    expect(noticeFeatures(gangnam)).toEqual({ region: '서울특별시 강남구', type: '행복주택', price: 'p2', area: 'a0' });
    expect(noticeFeatures(nowon)).toEqual({ region: '서울특별시 노원구', type: '국민임대', price: 'p4', area: 'a2' });
  });
  it('값이 없으면 그 차원은 빠진다', () => {
    expect(noticeFeatures(notice({ region_sido: null, region_sigungu: null, house_type: null, price_deposit_min: null, area_min: null }))).toEqual({
      type: 'rent',
    });
  });
});

describe('buildPreferences', () => {
  it('이벤트 가중치를 지수 감쇠로 더한다 (반감기 30일)', () => {
    const v = buildPreferences([...events('g', 'bookmark', 1, 0), ...events('g', 'bookmark', 1, 30)], byId, NOW);
    expect(v.eventCount).toBe(2);
    expect(v.dims.region['서울특별시 강남구']).toBeCloseTo(3 + 1.5);
  });
  it('모르는 공고 이벤트는 세지만 특징은 없다', () => {
    const v = buildPreferences(events('zzz', 'view', 3), byId, NOW);
    expect(v.eventCount).toBe(3);
    expect(v.dims.region).toEqual({});
  });
});

describe('behaviorMultiplier', () => {
  it('콜드스타트(이벤트 20건 미만)는 보정 없음', () => {
    const v = buildPreferences(events('g', 'bookmark', 19), byId, NOW);
    expect(behaviorMultiplier(v, gangnam)).toBe(1);
    expect(behaviorMultiplier(null, gangnam)).toBe(1);
  });
  it('관심을 보인 공고와 비슷하면 가점, 최대 +20%', () => {
    const v = buildPreferences(events('g', 'bookmark', 20), byId, NOW);
    const m = behaviorMultiplier(v, notice({ id: 'x', region_sigungu: '강남구', house_type: '행복주택' }));
    expect(m).toBeGreaterThan(1);
    expect(m).toBeLessThanOrEqual(1 + recoConfig.behavior.maxAdjust);
    expect(m).toBeCloseTo(1.2);
  });
  it('dismiss한 공고와 비슷하면 감점, 최소 -20%', () => {
    const v = buildPreferences([...events('g', 'view', 20), ...events('n', 'dismiss', 10)], byId, NOW);
    const m = behaviorMultiplier(v, notice({ id: 'y', region_sigungu: '노원구', house_type: '국민임대', price_deposit_min: 150_000_000, area_min: 59 }));
    expect(m).toBeLessThan(1);
    expect(m).toBeGreaterThanOrEqual(1 - recoConfig.behavior.maxAdjust);
  });
  it('겹치는 특징이 없으면 1', () => {
    const v = buildPreferences(events('g', 'bookmark', 20), byId, NOW);
    expect(behaviorMultiplier(v, notice({ region_sido: '부산광역시', region_sigungu: '해운대구', house_type: '영구임대', price_deposit_min: 500_000_000, area_min: 100 }))).toBe(1);
  });
  it('보정 강도는 설정으로 바꿀 수 있다', () => {
    const v = buildPreferences(events('g', 'bookmark', 20), byId, NOW);
    expect(behaviorMultiplier(v, gangnam, { ...recoConfig.behavior, maxAdjust: 0.1 })).toBeCloseTo(1.1);
  });
});
