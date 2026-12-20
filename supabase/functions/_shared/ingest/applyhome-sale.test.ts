import { parseApplyhomeResponse, type ApplyhomeItem } from './applyhome.ts';
import {
  dropCoveredByLh,
  isLhOnly,
  isPublicSupply,
  mainSupplier,
  modelName,
  normalizeApplyhomeSale,
  parseApplyhomeModels,
  titleKey,
  type ApplyhomeModel,
} from './applyhome-sale.ts';
import { loadFixture } from './testing.ts';

const items = (name: string): ApplyhomeItem[] => {
  const r = parseApplyhomeResponse(loadFixture(name), name);
  if (!r.ok) throw new Error(r.error.message);
  return r.value.items;
};
const apt = items('applyhome-apt');
const remndr = items('applyhome-remndr');
const opt = items('applyhome-opt');
const models = (() => {
  const r = parseApplyhomeModels(loadFixture('applyhome-apt-mdl'));
  if (!r.ok) throw new Error(r.error.message);
  return r.value.items as ApplyhomeModel[];
})();
const byName = (list: ApplyhomeItem[], re: RegExp) => list.find((it) => re.test(String(it.HOUSE_NM)))!;

describe('공공 공급 고르기', () => {
  it('APT 국민주택은 사업주체가 민간이어도 받는다, 민간 사업주체의 민영은 뺀다', () => {
    expect(isPublicSupply(byName(apt, /고덕엘리스트/), 'applyhome_apt')).toBe(true);
    expect(isPublicSupply(byName(apt, /광교 자연앤/), 'applyhome_apt')).toBe(true);
    expect(isPublicSupply(byName(apt, /고창 데시앙 2블록\(민영\)/), 'applyhome_apt')).toBe(true); // 전북개발공사
    expect(isPublicSupply(byName(apt, /지웰 엘리움/), 'applyhome_apt')).toBe(false);
  });
  it('무순위·임의공급은 공공 사업주체만', () => {
    expect(isPublicSupply(byName(remndr, /시흥장현/), 'applyhome_remndr')).toBe(true);
    expect(isPublicSupply(byName(remndr, /금강펜테리움/), 'applyhome_remndr')).toBe(false);
    expect(opt.filter((it) => isPublicSupply(it, 'applyhome_opt')).length).toBe(3);
  });
  it('사업주체 첫 기관, LH 단독 여부', () => {
    const elist = byName(apt, /고덕엘리스트/);
    expect(mainSupplier(elist)).toBe('한국토지주택공사 경기남부지역본부');
    expect(isLhOnly(elist)).toBe(false);
    expect(isLhOnly(byName(apt, /수원당수/))).toBe(true);
  });
});

describe('normalizeApplyhomeSale', () => {
  const notices = normalizeApplyhomeSale(apt, 'applyhome_apt', models);
  const get = (re: RegExp) => notices.find((n) => re.test(n.title))!;

  it('민간 분양은 빠지고 공공 6건이 남는다', () => {
    expect(notices.map((n) => n.title)).not.toContain('지웰 엘리움 양주 덕계역(2회차)');
    expect(notices).toHaveLength(6);
  });

  it('공공분양: 분양, 특별공급·1순위·2순위·당첨자 발표·계약 회차 (KST)', () => {
    const n = get(/고덕엘리스트/);
    expect(n).toMatchObject({ source: 'applyhome', category: 'sale', supply_type: '공공분양', agency_name: '한국토지주택공사 경기남부지역본부' });
    expect(n.rounds.map((r) => `${r.kind}:${r.label ?? ''}`)).toEqual([
      'subscription:특별공급',
      'subscription:1순위',
      'subscription:2순위',
      'winner:',
      'contract:',
    ]);
    expect(n.rounds[0]).toMatchObject({ starts_at: '2026-12-22T00:00:00+09:00', ends_at: '2026-12-22T23:59:59+09:00' });
    expect(n.region_sido).toBe('경기도');
  });

  it('주택형·분양 최고가(만 원 → 원)', () => {
    const n = get(/수원당수/);
    expect(n.house_types.length).toBeGreaterThan(0);
    expect(n.house_types[0]).toMatchObject({ house_type_name: '59A', supply_area: 82.698, sale_price: 508_010_000 });
    expect(n.price_sale_min).toBe(Math.min(...n.house_types.map((h) => h.sale_price ?? Infinity)));
  });

  it('10년 공공임대(분양전환 가능임대)는 임대, 신혼희망타운은 따로 표시', () => {
    expect(get(/익산 부송에코르/)).toMatchObject({ category: 'rent', supply_type: '분양전환 가능임대' });
    expect(get(/신혼희망타운/).supply_type).toBe('신혼희망타운');
  });

  it('무순위·임의공급은 일반 접수 기간을 회차로', () => {
    const r = normalizeApplyhomeSale(remndr, 'applyhome_remndr').find((n) => /시흥장현/.test(n.title))!;
    expect(r).toMatchObject({ category: 'sale', supply_type: '불법행위 재공급', agency_name: '시흥도시공사' });
    expect(r.rounds.some((x) => x.kind === 'subscription')).toBe(true);
    const o = normalizeApplyhomeSale(opt, 'applyhome_opt').find((n) => /아테라 A-63블록 공공분양주택\(3차\)/.test(n.title))!;
    expect(o.supply_type).toBe('임의공급');
    expect(o.rounds.find((x) => x.kind === 'subscription')).toMatchObject({ starts_at: '2026-11-13T00:00:00+09:00', ends_at: '2026-11-17T23:59:59+09:00' });
  });
});

describe('LH 중복 빼기', () => {
  const notices = normalizeApplyhomeSale(apt, 'applyhome_apt', models);

  it('제목 키는 지구·블록 표기 차이를 무시한다', () => {
    expect(titleKey('수원당수지구 B-3블록 공공분양주택')).toBe(titleKey('수원당수 B-3블록 공공분양주택 입주자모집공고'));
    expect(titleKey('[정정공고]시흥거모 A-10블록')).toBe(titleKey('시흥거모지구 A-10블록 공공분양주택(본청약)'));
  });

  it('LH 단독 사업은 LH 공고와 겹치면 빼고, 민간참여·다른 기관은 남긴다', () => {
    const kept = dropCoveredByLh(notices, ['수원당수 B-3블록 공공분양주택 입주자모집공고']);
    expect(kept.map((n) => n.title)).not.toContain('수원당수지구 B-3블록 공공분양주택');
    expect(kept.some((n) => /고덕엘리스트/.test(n.title))).toBe(true);
    expect(kept.some((n) => /광교 자연앤/.test(n.title))).toBe(true);
  });

  it('LH 목록을 못 받은 회차에는 LH 단독 사업을 모두 뺀다', () => {
    const kept = dropCoveredByLh(notices, null);
    expect(kept.every((n) => !/^한국토지주택공사/.test(n.agency_name) || /고덕엘리스트/.test(n.title))).toBe(true);
  });
});

describe('modelName', () => {
  it.each([
    ['059.0000A', '59A'],
    ['084.9900', '84.99'],
    ['046.0000', '46'],
    ['', null],
  ])('%s → %s', (v, want) => expect(modelName(v)).toBe(want));
});
