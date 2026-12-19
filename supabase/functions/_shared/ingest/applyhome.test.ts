import { isApplyhomeRental, normalizeApplyhome, parseApplyhomeResponse, type ApplyhomeItem } from './applyhome.ts';
import { loadFixture } from './testing.ts';

const ps = loadFixture('applyhome-public-support');
const urbty = loadFixture('applyhome-urbty');

describe('parseApplyhomeResponse', () => {
  it('data 배열과 totalCount를 읽는다', () => {
    const r = parseApplyhomeResponse(ps, 'applyhome_public_support');
    expect(r.ok && r.value.items.length).toBe(20);
    expect(r.ok && r.value.totalCount).toBe(196);
  });
  it('{code,msg} 오류는 api 오류', () => {
    const r = parseApplyhomeResponse({ code: -4, msg: '등록되지 않은 인증키' }, 'applyhome_urbty');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.code).toBe('api');
    expect(!r.ok && r.error.message).toContain('등록되지 않은 인증키');
  });
});

describe('normalizeApplyhome', () => {
  const item: ApplyhomeItem = {
    HOUSE_MANAGE_NO: '2026850059',
    PBLANC_NO: '2026850059',
    HOUSE_NM: '부경경마공원역 대방 디에트르 더리버(AP1BL)',
    BSNS_MBY_NM: '대방건설 주식회사',
    HOUSE_DETAIL_SECD_NM: '공공지원민간임대',
    HSSPLY_ADRES: '부산광역시 강서구 범방동 2008번지',
    MDHS_TELNO: '16889005',
    HMPG_ADRES: 'http://www.detre-bg.co.kr/',
    MVN_PREARNGE_YM: '202712',
    PBLANC_URL: 'https://www.applyhome.co.kr/ai/aia/selectPRMOLttotPblancDetailView.do?houseManageNo=2026850059',
    RCRIT_PBLANC_DE: '20261214',
    SUBSCRPT_RCEPT_BGNDE: '20261221',
    SUBSCRPT_RCEPT_ENDDE: '20261222',
    PRZWNER_PRESNATN_DE: '20261228',
    CNTRCT_CNCLS_BGNDE: '20261229',
    CNTRCT_CNCLS_ENDDE: '20261230',
    TOT_SUPLY_HSHLDCO: 75,
  };

  it('공고 하나를 임대 공고로 만든다', () => {
    const [n] = normalizeApplyhome([item], 'applyhome_public_support');
    expect(n).toMatchObject({
      source: 'applyhome',
      source_notice_id: '2026850059/2026850059',
      category: 'rent',
      agency_name: '대방건설 주식회사',
      house_type: '공공지원민간임대',
      announce_date: '2026-12-14',
      region_sido: '부산광역시',
      region_sigungu: '강서구',
      supply_count_total: 75,
      contact: '16889005 · http://www.detre-bg.co.kr/',
      schedule_kind: 'fixed',
      providers: ['applyhome'],
    });
    expect(n?.units[0]?.move_in_expected).toBe('2027-12');
  });

  it('접수·당첨자 발표·계약 일정을 회차로 만든다', () => {
    const [n] = normalizeApplyhome([item], 'applyhome_public_support');
    expect(n?.rounds.map((r) => [r.kind, r.starts_at, r.ends_at])).toEqual([
      ['subscription', '2026-12-21T00:00:00+09:00', '2026-12-22T23:59:59+09:00'],
      ['winner', '2026-12-28T00:00:00+09:00', null],
      ['contract', '2026-12-29T00:00:00+09:00', '2026-12-30T23:59:59+09:00'],
    ]);
  });

  it('도시형·오피스텔 목록에서는 민간임대만 남긴다 (YYYY-MM-DD 날짜도 읽는다)', () => {
    const parsed = parseApplyhomeResponse(urbty, 'applyhome_urbty');
    if (!parsed.ok) throw new Error('fixture');
    const rentals = parsed.value.items.filter((i) => isApplyhomeRental(i, 'applyhome_urbty'));
    const notices = normalizeApplyhome(parsed.value.items, 'applyhome_urbty');
    expect(notices).toHaveLength(rentals.length);
    expect(notices.every((n) => n.house_type === '민간임대')).toBe(true);
    const withDates = notices.find((n) => n.rounds.length > 0);
    expect(withDates?.rounds[0]?.starts_at).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00\+09:00$/);
  });

  it('날짜가 비면 tbd, 세대수 0은 null', () => {
    const [n] = normalizeApplyhome(
      [{ ...item, SUBSCRPT_RCEPT_BGNDE: null, SUBSCRPT_RCEPT_ENDDE: null, TOT_SUPLY_HSHLDCO: 0 }],
      'applyhome_public_support',
    );
    expect(n?.schedule_kind).toBe('tbd');
    expect(n?.supply_count_total).toBeNull();
  });
});
