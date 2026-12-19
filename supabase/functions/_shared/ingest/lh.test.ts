import { lhCategory, lhDetailParams, normalizeLh, parseLhBlocks, parseLhList, type LhListItem } from './lh.ts';
import { loadFixture } from './testing.ts';

const listJson = loadFixture('lh-list');
const detail = parseLhBlocks(loadFixture('lh-detail'), 'lh_detail');
const supply = parseLhBlocks(loadFixture('lh-supply'), 'lh_supply');

function listItems(): LhListItem[] {
  const r = parseLhList(listJson);
  if (!r.ok) throw new Error(r.error.message);
  return r.value.items;
}
const target = () => listItems().find((i) => i.PAN_ID === '2015122300021230') as LhListItem;

describe('parseLhBlocks / parseLhList', () => {
  it('블록 배열을 데이터셋 이름별로 합친다', () => {
    expect(detail.ok && Object.keys(detail.value)).toEqual(expect.arrayContaining(['dsSplScdl', 'dsSbd', 'dsAhflInfo']));
  });

  it('목록과 전체 건수(ALL_CNT)를 읽는다', () => {
    const r = parseLhList(listJson);
    expect(r.ok && r.value.items).toHaveLength(50);
    expect(r.ok && r.value.totalCount).toBe(177);
  });

  it('dsList가 없으면 빈 목록', () => {
    const r = parseLhList([{ dsSch: [{}] }, { resHeader: [{ SS_CODE: 'Y' }] }]);
    expect(r).toEqual({ ok: true, value: { items: [], totalCount: 0 } });
  });

  it('SS_CODE가 Y가 아니면 api 오류', () => {
    const r = parseLhBlocks([{ resHeader: [{ SS_CODE: 'N', RS_DTTM: '' }] }], 'lh_list');
    expect(!r.ok && r.error.code).toBe('api');
  });

  it('배열이 아니면 parse 오류', () => {
    const r = parseLhBlocks({ error: 'SERVICE_KEY_IS_NOT_REGISTERED' }, 'lh_list');
    expect(!r.ok && r.error.code).toBe('parse');
  });
});

describe('lhCategory / lhDetailParams', () => {
  const base = { PAN_ID: '1', PAN_NM: 'x' } as LhListItem;
  it.each([
    ['05', '분양주택', 'sale'],
    ['06', '행복주택', 'rent'],
    ['13', '매입임대', 'rent'],
    ['39', '신혼희망타운(공공분양)', 'sale'],
    ['39', '신혼희망타운(행복주택)', 'rent'],
  ])('%s %s → %s', (upp, name, cat) => {
    expect(lhCategory({ ...base, UPP_AIS_TP_CD: upp, AIS_TP_CD_NM: name })).toBe(cat);
  });

  it('상세 호출 파라미터는 목록 값 그대로', () => {
    expect(lhDetailParams(target())).toEqual({
      PAN_ID: '2015122300021230',
      SPL_INF_TP_CD: '061',
      CCR_CNNT_SYS_DS_CD: '03',
      UPP_AIS_TP_CD: '06',
      AIS_TP_CD: '08',
    });
  });
});

describe('normalizeLh', () => {
  it('목록만 있으면 일정 미정(tbd)', () => {
    const n = normalizeLh(target(), null, null);
    expect(n).toMatchObject({
      source: 'lh',
      source_notice_id: '2015122300021230',
      lh_pan_id: '2015122300021230',
      agency_name: 'LH',
      category: 'rent',
      supply_type: '공공임대',
      is_correction: true,
      announce_date: '2026-12-18',
      schedule_kind: 'tbd',
      region_sido: '경기도',
      providers: ['lh_list'],
    });
    expect(n.rounds).toEqual([]);
  });

  const full = () => {
    if (!detail.ok || !supply.ok) throw new Error('fixture');
    return normalizeLh(target(), detail.value, supply.value);
  };

  it('상세의 일정을 회차로 만든다 (신청 시각 포함, KST)', () => {
    expect(full().rounds).toEqual([
      { kind: 'subscription', label: null, starts_at: '2026-09-30T10:00:00+09:00', ends_at: '2026-09-30T16:10:00+09:00', raw_text: '2026.09.30 10:00 ~ 2026.09.30 16:10', sort_order: 0 },
      { kind: 'document_target_announce', label: null, starts_at: '2026-10-20T00:00:00+09:00', ends_at: null, raw_text: null, sort_order: 1 },
      { kind: 'documents', label: null, starts_at: '2026-10-21T00:00:00+09:00', ends_at: '2026-10-23T23:59:59+09:00', raw_text: null, sort_order: 2 },
      { kind: 'winner', label: null, starts_at: '2026-12-18T00:00:00+09:00', ends_at: null, raw_text: null, sort_order: 3 },
      { kind: 'contract', label: null, starts_at: '2026-12-19T00:00:00+09:00', ends_at: '2027-12-18T23:59:59+09:00', raw_text: null, sort_order: 4 },
    ]);
    expect(full().schedule_kind).toBe('fixed');
  });

  it('단지·주택형·첨부·문의처를 채운다', () => {
    const n = full();
    expect(n.units).toEqual([
      expect.objectContaining({
        source_unit_key: '의정부송산3단지',
        complex_name: '의정부송산3단지',
        address: '경기도 의정부시 효자로 38(민락동,송산주공아파트)',
        region_sido: '경기도',
        region_sigungu: '의정부시',
        total_households: 390,
        supply_count: 25,
        heating: '개별가스난방',
      }),
    ]);
    expect(n.house_types).toEqual([
      {
        unit_key: '의정부송산3단지',
        house_type_name: '112180',
        exclusive_area: 49.86,
        supply_area: 65.4298,
        households: 390,
        supply_households: 25,
        deposit: null,
        monthly_rent: null,
        sale_price: null,
        amount_note: '공고문 참조',
      },
    ]);
    expect(n.files).toEqual([
      { kind: 'hwp', name: '의정부송산3단지공임50년예비입주자표준모집공고문(수정).hwpx', url: 'https://apply.lh.or.kr/lhapply/lhFile.do?fileid=70043836' },
      { kind: 'pdf', name: '의정부송산3단지공임50년예비입주자표준모집공고문(수정).pdf', url: 'https://apply.lh.or.kr/lhapply/lhFile.do?fileid=70043837' },
    ]);
    expect(n).toMatchObject({ contact: '031-853-1767', region_sigungu: '의정부시', supply_count_total: 25 });
    expect(n.providers).toEqual(['lh_list', 'lh_detail', 'lh_supply']);
  });

  it('상세 일정이 여러 줄이면 단지명(없으면 n회차)으로 구분한다', () => {
    if (!detail.ok) throw new Error('fixture');
    const row = detail.value.dsSplScdl?.[0] ?? {};
    const twoRows = { ...detail.value, dsSplScdl: [{ ...row, SBD_LGO_NM: '' }, { ...row, SBD_LGO_NM: '', ACP_DTTM: '' }] };
    const subs = normalizeLh(target(), twoRows, null).rounds.filter((r) => r.kind === 'subscription');
    expect(subs.map((r) => r.label)).toEqual(['1회차', '2회차']);
    expect(subs[1]?.starts_at).toBe('2026-09-30T00:00:00+09:00');
  });
});
