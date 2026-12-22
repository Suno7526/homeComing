import { parseMyhomeResponse, normalizeMyhome, type MyhomeItem } from './myhome.ts';
import { loadFixture } from './testing.ts';

const rentJson = loadFixture('myhome-rent');
const saleJson = loadFixture('myhome-sale');

function items(json: unknown): MyhomeItem[] {
  const r = parseMyhomeResponse(json);
  if (!r.ok) throw new Error(r.error.message);
  return r.value.items;
}

describe('parseMyhomeResponse', () => {
  it('실제 응답에서 목록과 전체 건수를 읽는다', () => {
    const r = parseMyhomeResponse(rentJson);
    expect(r.ok && r.value.items.length).toBe(100);
    expect(r.ok && r.value.totalCount).toBe(102);
  });

  it('결과코드 03(데이터 없음)은 빈 목록', () => {
    const r = parseMyhomeResponse({ response: { header: { resultCode: '03', resultMsg: 'NODATA' }, body: {} } });
    expect(r).toEqual({ ok: true, value: { items: [], totalCount: 0 } });
  });

  it('그 밖의 결과코드는 api 오류', () => {
    const r = parseMyhomeResponse({ response: { header: { resultCode: '02', resultMsg: 'DB_ERROR' } } });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.code).toBe('api');
  });

  it('item이 객체 하나여도 배열로 바꾼다', () => {
    const one = { pblancId: '1', houseSn: 1, pblancNm: 'x', suplyInsttNm: 'LH' };
    const r = parseMyhomeResponse({ response: { header: { resultCode: '00' }, body: { item: one, totalCount: 1 } } });
    expect(r.ok && r.value.items).toEqual([one]);
  });

  it('모양이 다르면 parse 오류', () => {
    expect(parseMyhomeResponse('<xml/>').ok).toBe(false);
    expect(parseMyhomeResponse({ foo: 1 }).ok).toBe(false);
  });
});

describe('normalizeMyhome (임대)', () => {
  const notices = normalizeMyhome(items(rentJson), 'rent');
  const byKey = (k: string) => notices.find((n) => n.source_notice_id === k);

  it('pblancId 하나가 공고 하나 (단지는 units로 묶는다)', () => {
    expect(notices).toHaveLength(45);
  });

  it('LH 공고는 panId를 키로 쓴다 (LH API와 같은 공고로 합치기 위해)', () => {
    const n = byKey('2015122300021170');
    expect(n).toMatchObject({
      source: 'lh',
      lh_pan_id: '2015122300021170',
      agency_name: 'LH',
      title: '정읍수성1 영구임대주택 모집공고',
      category: 'rent',
      supply_type: '영구임대',
      house_type: '아파트',
      announce_date: '2026-12-18',
      schedule_kind: 'fixed',
      region_sido: '전북특별자치도',
      region_sigungu: '정읍시',
      price_deposit_min: 2520000,
      price_rent_min: 50160,
      supply_count_total: 250,
      providers: ['myhome'],
    });
    expect(n?.rounds).toEqual([
      { kind: 'subscription', label: null, starts_at: '2027-01-11T00:00:00+09:00', ends_at: '2027-01-22T23:59:59+09:00', raw_text: null, sort_order: 0 },
      { kind: 'winner', label: null, starts_at: '2027-04-30T00:00:00+09:00', ends_at: null, raw_text: null, sort_order: 1 },
    ]);
    expect(n?.units[0]).toMatchObject({ source_unit_key: '1', complex_name: '정읍수성1단지', pnu: '5218010100109180001', heating: '중앙난방' });
  });

  it('LH가 아닌 기관은 myhome 키 (rent:pblancId)', () => {
    const n = byKey('rent:21653');
    expect(n).toMatchObject({ source: 'myhome', lh_pan_id: null, agency_name: '전북개발공사' });
    expect(n?.schedule_kind).toBe('rolling'); // "수시모집"
  });

  it('여러 단지 공고는 units를 모두 갖고 공급 세대를 더한다', () => {
    const n = byKey('2015122300021229');
    expect(n?.units).toHaveLength(2);
    expect(n?.supply_count_total).toBe(36);
  });

  it('단지가 여러 시군구에 걸치면 공고의 시군구는 비운다', () => {
    const multi = notices.find((n) => new Set(n.units.map((u) => u.region_sigungu)).size > 1);
    expect(multi).toBeDefined();
    expect(multi?.region_sigungu).toBeNull();
  });

  it('정정공고는 is_correction, 이전 공고 키를 남긴다', () => {
    const n = byKey('2015122300021224');
    expect(n?.is_correction).toBe(true);
    expect(n?.previous_source_notice_id).toBe('myhome:rent:21662');
  });

  it('원본은 raw.myhome에 보관한다', () => {
    const n = byKey('2015122300021229');
    expect(Array.isArray(n?.raw.myhome)).toBe(true);
  });
});

describe('normalizeMyhome (분양)', () => {
  const notices = normalizeMyhome(items(saleJson), 'sale');

  it('분양가 최소는 계약금+중도금+잔금', () => {
    const n = notices.find((x) => x.source_notice_id === '0000061235');
    expect(n).toMatchObject({ category: 'sale', price_sale_min: 46777000 + 280662000 + 79838000, price_deposit_min: null });
    expect(n?.region_sigungu).toBe('수원시 권선구');
  });
});

describe('매입임대 공급 지역', () => {
  const row = (signguNm: string, sumSuplyCo: number) => ({ pblancId: '21604', houseSn: 0, pblancNm: '일반 매입임대', suplyInsttNm: 'LH', brtcNm: '서울특별시', signguNm, sumSuplyCo });
  it('houseSn이 모두 0이어도 자치구를 하나도 잃지 않는다', () => {
    const [n] = normalizeMyhome([row('강동구', 20), row('성북구', 20), row('노원구', 10)], 'rent');
    expect(new Set(n?.units.map((u) => u.source_unit_key)).size).toBe(3);
    expect(n?.region_areas).toEqual(['강동구', '성북구', '노원구']);
    expect(n?.supply_count_total).toBe(50);
  });
});
