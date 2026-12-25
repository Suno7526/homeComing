import { recoConfig } from './reco.config';
import { scoreNotice } from './score';
import { NOW, notice, profile } from './testing';

const W = recoConfig.score.weights;

describe('scoreNotice', () => {
  it('0~100 사이, 항목 합과 같다', () => {
    const r = scoreNotice(profile(), notice(), NOW);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    const sum = Object.values(r.parts).reduce((a, b) => a + b, 0);
    expect(r.score).toBe(Math.round(sum));
  });

  it('모든 항목이 맞으면 100', () => {
    const p = profile({
      preferred_regions: ['서울특별시 강남구'],
      preferred_types: ['행복주택'],
      budget_deposit_max: 50_000_000,
      budget_rent_max: 300_000,
      area_min: 20,
      area_max: 40,
    });
    const n = notice({ subscription_starts_at: '2026-12-18T10:00:00+09:00', announce_date: '2026-12-19' });
    expect(scoreNotice(p, n, NOW).score).toBe(100);
  });

  it('가장 싼 방이 예산을 넘거나 희망 지역 밖이면 mismatch, 모르면 아니다', () => {
    const p = profile({ preferred_regions: ['서울특별시'], budget_deposit_max: 100_000_000 });
    expect(scoreNotice(p, notice({ price_deposit_min: 116_700_000 }), NOW).mismatch).toBe(true);
    expect(scoreNotice(p, notice({ price_deposit_min: 100_000_000 }), NOW).mismatch).toBe(false);
    expect(scoreNotice(p, notice({ price_deposit_min: null }), NOW).mismatch).toBe(false);
    expect(scoreNotice(p, notice({ region_sido: '부산광역시' }), NOW).mismatch).toBe(true);
    expect(scoreNotice(profile(), notice(), NOW).mismatch).toBe(false);
  });

  it('예산은 한 방의 보증금·월세로 견준다', () => {
    const p = profile({ budget_deposit_max: 50_000_000, budget_rent_max: 200_000 });
    const mins = { price_deposit_min: 40_000_000, price_rent_min: 150_000 };
    // 보증금이 싼 방은 월세가 비싸고, 월세가 싼 방은 보증금이 비싸다
    const apart = notice({ ...mins, price_pairs: [[40_000_000, 400_000], [120_000_000, 150_000]] });
    expect(scoreNotice(p, apart, NOW).mismatch).toBe(true);
    expect(scoreNotice(p, apart, NOW).explanations).not.toContain('예산 안');
    const fits = notice({ ...mins, price_pairs: [[40_000_000, 400_000], [48_000_000, 190_000], [120_000_000, 150_000]] });
    expect(scoreNotice(p, fits, NOW).explanations).toContain('예산 안');
    // 짝이 최저 금액과 어긋나거나 없으면 전처럼 최저 금액으로
    expect(scoreNotice(p, notice({ ...mins, price_pairs: [[90_000_000, 400_000]] }), NOW).mismatch).toBe(false);
    expect(scoreNotice(p, notice(mins), NOW).mismatch).toBe(false);
  });

  describe('지역', () => {
    const p = profile({ preferred_regions: ['서울특별시 강남구'] });
    it('시군구까지 일치 → 만점', () => expect(scoreNotice(p, notice(), NOW).parts.region).toBe(W.region));
    it('시도만 일치 → 일부', () => {
      expect(scoreNotice(p, notice({ region_sigungu: '강동구' }), NOW).parts.region).toBeCloseTo(W.region * recoConfig.score.regionSidoOnly);
    });
    it('불일치 → 0', () => expect(scoreNotice(p, notice({ region_sido: '경기도', region_sigungu: '수원시' }), NOW).parts.region).toBe(0));
    it('희망 시도 전체("서울")면 서울 어느 구든 만점', () => {
      expect(scoreNotice(profile({ preferred_regions: ['서울'] }), notice({ region_sigungu: '노원구' }), NOW).parts.region).toBe(W.region);
    });
    it('여러 단지 공고: 공고 시군구가 비면 단지 시군구 중 하나라도 맞으면 만점', () => {
      const multi = notice({ region_sido: '경기도', region_sigungu: null, region_areas: ['부천시 소사구', '부천시 원미구'] });
      const hit = scoreNotice(profile({ preferred_regions: ['경기도 부천시'] }), multi, NOW);
      expect(hit.parts.region).toBe(W.region);
      expect(scoreNotice(profile({ preferred_regions: ['경기도 수원시'] }), multi, NOW).parts.region).toBeCloseTo(W.region * recoConfig.score.regionSidoOnly);
    });
    it('희망 지역이 없거나 공고 지역이 없으면 중립', () => {
      expect(scoreNotice(profile(), notice(), NOW).parts.region).toBe(W.region * 0.5);
      expect(scoreNotice(p, notice({ region_sido: null, region_sigungu: null }), NOW).parts.region).toBe(W.region * 0.5);
    });
  });

  it('유형: 주택 유형 이름이나 임대·분양 구분이 맞으면 만점', () => {
    expect(scoreNotice(profile({ preferred_types: ['행복주택'] }), notice(), NOW).parts.type).toBe(W.type);
    expect(scoreNotice(profile({ preferred_types: ['rent'] }), notice(), NOW).parts.type).toBe(W.type);
    expect(scoreNotice(profile({ preferred_types: ['국민임대'] }), notice(), NOW).parts.type).toBe(0);
  });

  describe('예산', () => {
    const p = profile({ budget_deposit_max: 40_000_000, budget_rent_max: 400_000 });
    it('예산 안 → 만점', () => expect(scoreNotice(p, notice(), NOW).parts.budget).toBe(W.budget));
    it('보증금이 예산의 1.25배 → 절반', () => {
      expect(scoreNotice(p, notice({ price_deposit_min: 50_000_000 }), NOW).parts.budget).toBeCloseTo(W.budget / 2);
    });
    it('1.5배 이상 → 0', () => expect(scoreNotice(p, notice({ price_deposit_min: 60_000_000 }), NOW).parts.budget).toBe(0));
    it('보증금·월세 중 나쁜 쪽을 쓴다', () => {
      expect(scoreNotice(p, notice({ price_rent_min: 600_000 }), NOW).parts.budget).toBe(0);
    });
    it('분양은 분양가를 보증금 예산과 비교', () => {
      const n = notice({ category: 'sale', price_deposit_min: null, price_rent_min: null, price_sale_min: 300_000_000 });
      expect(scoreNotice(profile({ budget_deposit_max: 300_000_000 }), n, NOW).parts.budget).toBe(W.budget);
    });
    it('예산이나 금액을 모르면 중립', () => {
      expect(scoreNotice(profile(), notice(), NOW).parts.budget).toBe(W.budget * 0.5);
      expect(scoreNotice(p, notice({ price_deposit_min: null, price_rent_min: null }), NOW).parts.budget).toBe(W.budget * 0.5);
    });
  });

  describe('면적', () => {
    it('희망 범위와 겹치면 만점, 멀어질수록 0', () => {
      expect(scoreNotice(profile({ area_min: 30, area_max: 60 }), notice(), NOW).parts.area).toBe(W.area);
      expect(scoreNotice(profile({ area_min: 46, area_max: 60 }), notice(), NOW).parts.area).toBeCloseTo(W.area / 2);
      expect(scoreNotice(profile({ area_min: 59 }), notice(), NOW).parts.area).toBe(0);
    });
    it('모르면 중립', () => expect(scoreNotice(profile(), notice(), NOW).parts.area).toBe(W.area * 0.5));
  });

  describe('마감 임박도', () => {
    it.each([
      ['접수 중', '2026-12-18T10:00:00+09:00', '2026-12-24T17:00:00+09:00', W.urgency],
      ['7일 안 시작', '2026-12-26T10:00:00+09:00', '2026-12-28T17:00:00+09:00', W.urgency],
      ['30일 안 시작', '2027-01-10T10:00:00+09:00', '2027-01-12T17:00:00+09:00', W.urgency / 2],
      ['한참 뒤', '2027-03-01T10:00:00+09:00', '2027-03-03T17:00:00+09:00', 0],
      ['마감됨', '2026-12-01T10:00:00+09:00', '2026-12-03T17:00:00+09:00', 0],
      ['일정 미정', null, null, 0],
    ])('%s', (_, start, end, expected) => {
      expect(scoreNotice(profile(), notice({ subscription_starts_at: start, subscription_ends_at: end }), NOW).parts.urgency).toBeCloseTo(expected);
    });
  });

  it('신규성: 3일 안 만점, 30일 뒤 0', () => {
    expect(scoreNotice(profile(), notice({ announce_date: '2026-12-17' }), NOW).parts.freshness).toBe(W.freshness);
    expect(scoreNotice(profile(), notice({ announce_date: '2026-11-01' }), NOW).parts.freshness).toBe(0);
    expect(scoreNotice(profile(), notice({ announce_date: null }), NOW).parts.freshness).toBe(0);
  });

  it('설명: 맞은 항목을 사람이 읽는 말로', () => {
    const p = profile({ preferred_regions: ['서울특별시 강남구'], budget_deposit_max: 50_000_000, budget_rent_max: 300_000 });
    const r = scoreNotice(p, notice({ subscription_starts_at: '2026-12-18T10:00:00+09:00' }), NOW);
    expect(r.explanations).toEqual(expect.arrayContaining(['희망 지역(강남구)', '예산 안', '지금 접수 중', '새 공고']));
  });

  it('접수 시작 D-day 설명', () => {
    expect(scoreNotice(profile(), notice(), NOW).explanations).toContain('3일 뒤 접수 시작');
  });
});
