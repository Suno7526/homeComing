import { lhCorrections, lhWinnerNote, areaSigungu, lhCategory, lhSido, titleRegion, lhDetailParams, lhSupplyAreas, normalizeLh, parseLhBlocks, parseLhList, type LhListItem, lhTypeName } from './lh.ts';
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

  it('상세 일정이 여러 줄이면 단지명(없으면 n차)으로 구분한다', () => {
    if (!detail.ok) throw new Error('fixture');
    const row = detail.value.dsSplScdl?.[0] ?? {};
    const twoRows = { ...detail.value, dsSplScdl: [{ ...row, SBD_LGO_NM: '' }, { ...row, SBD_LGO_NM: '', ACP_DTTM: '' }] };
    const subs = normalizeLh(target(), twoRows, null).rounds.filter((r) => r.kind === 'subscription');
    expect(subs.map((r) => r.label)).toEqual(['1차', '2차']);
    expect(subs[1]?.starts_at).toBe('2026-09-30T00:00:00+09:00');
  });

  it('분양 일정은 신청 대상마다 한 줄이라, 날짜가 같으면 하나로 합친다', () => {
    if (!detail.ok) throw new Error('fixture');
    const row = (HS_SBSC_ACP_TRG_CD_NM: string, day: string) => ({
      HS_SBSC_ACP_TRG_CD_NM,
      ACP_DTTM: `${day} 10:00 ~ ${day} 17:00`,
      PZWR_ANC_DT: '20270115',
      PZWR_PPR_SBM_ST_DT: '20270122',
      PZWR_PPR_SBM_ED_DT: '20270126',
      CTRT_ST_DT: '20270406',
      CTRT_ED_DT: '20270408',
    });
    const rounds = (rows: ReturnType<typeof row>[]) => normalizeLh(target(), { ...detail.value, dsSplScdl: rows }, null).rounds.map((r) => [r.kind, r.label, r.starts_at?.slice(0, 10)]);
    expect(
      rounds([
        row('사전청약당첨자', '2026.12.21'),
        row('다자녀특별(85㎡이하)', '2027.01.04'),
        row('신혼부부특별', '2027.01.04'),
        row('기관추천', '2027.01.04'),
        row('일반공급(우선)', '2027.01.05'),
        row('신생아 우선공급', '2027.01.05'),
      ]),
    ).toEqual([
      ['subscription', '사전청약 당첨자', '2026-12-21'],
      ['documents', null, '2027-01-22'],
      ['winner', null, '2027-01-15'],
      ['contract', null, '2027-04-06'],
      ['subscription', '특별공급', '2027-01-04'],
      ['subscription', '일반공급', '2027-01-05'],
    ]);
    // 같은 갈래가 다른 날이면 원래 이름으로
    expect(rounds([row('일반공급 1순위', '2027.01.05'), row('일반공급 2순위', '2027.01.06')]).filter((r) => r[0] === 'subscription').map((r) => r[1])).toEqual(['일반공급 1순위', '일반공급 2순위']);
  });
});

describe('공공임대(리츠) 공급정보 칸 이름', () => {
  const sbd = { BZDT_NM: '파주운정A-20(공임리츠) A20', LCT_ARA_ADR: '경기도 파주시 교하로 50', SUM_TOT_HSH_CNT: '1362', HTN_FMLA_DS_CD_NM: '지역난방' };
  const rows = [
    { HTY_NM: '51.0000', LS_GMY: '62140000', MM_RFE: '355090', SPL_AR: '70.387', BZDT_NM: sbd.BZDT_NM, RSDN_DDO_AR: '51.96', TOT_HSH_CNT: '102' },
    { HTY_NM: '59.0000A', LS_GMY: '75456000', MM_RFE: '399470', SPL_AR: '81.1834', BZDT_NM: sbd.BZDT_NM, RSDN_DDO_AR: '59.93', TOT_HSH_CNT: '204' },
  ];

  it('주택형 이름을 줄인다', () => {
    expect(lhTypeName('59.0000A')).toBe('59A');
    expect(lhTypeName('51.0000')).toBe('51');
    expect(lhTypeName('26A')).toBe('26A');
    expect(lhTypeName('')).toBeNull();
  });

  it('HTY_NM·MM_RFE·RSDN_DDO_AR를 읽고 단지와 잇는다', () => {
    const n = normalizeLh(target(), { dsSbd: [sbd] }, { dsList02: rows });
    expect(n.house_types[0]).toMatchObject({ house_type_name: '51', exclusive_area: 51.96, households: 102, deposit: 62140000, monthly_rent: 355090 });
    expect(n.house_types[1]?.house_type_name).toBe('59A');
    expect(n.units[0]).toMatchObject({ complex_name: sbd.BZDT_NM, total_households: 1362, heating: '지역난방', min_monthly_rent: 355090 });
    expect(n.price_rent_min).toBe(355090);
  });
});

describe('분양 공급정보 금액 (칸 이름 줄 기준)', () => {
  const sale = (): LhListItem => ({ ...target(), UPP_AIS_TP_CD: '05', AIS_TP_CD_NM: '공공분양' });
  const sbd = { BZDT_NM: '고양장항 A-4', LCT_ARA_ADR: '경기도 고양시 일산동구 장항동' };

  it('SIL_AMT(평균분양가격)·SIL_HSH_CNT(금회공급)를 읽는다', () => {
    const n = normalizeLh(sale(), { dsSbd: [sbd] }, {
      dsList01: [{ HTY_NM: '55.0000A', SIL_AMT: '352054000', SIL_HSH_CNT: '110', TOT_HSH_CNT: '118', RSDN_DDO_AR: '55.66', BZDT_NM: sbd.BZDT_NM }],
      dsList01Nm: [{ HTY_NM: '주택형', SIL_AMT: '평균분양가격(원)', SIL_HSH_CNT: '금회공급세대수', TOT_HSH_CNT: '세대수' }],
    });
    expect(n.house_types[0]).toMatchObject({ house_type_name: '55A', sale_price: 352054000, supply_households: 110, deposit: null, monthly_rent: null });
    expect(n.price_sale_min).toBe(352054000);
    expect(n.units[0]?.min_sale_price).toBe(352054000);
  });

  it('LS_GMY가 "평균분양가격"이면 보증금이 아니라 분양가로 본다 ("공고문 참조"는 메모로)', () => {
    const n = normalizeLh(sale(), null, {
      dsList01: [{ HTY_NNA: '059.9800A', LS_GMY: '공고문 참조', NOW_HSH_CNT: '12', SBD_LGO_NM: '광교신도시 A27블록' }],
      dsList01Nm: [{ HTY_NNA: '주택형', LS_GMY: '평균분양가격(원)', NOW_HSH_CNT: '금회공급 세대수' }],
    });
    expect(n.house_types[0]).toMatchObject({ sale_price: null, deposit: null, supply_households: 12, amount_note: '공고문 참조' });
  });

  it('1천만 원보다 싼 분양가는 단위 오류로 보고 비운다', () => {
    const n = normalizeLh(sale(), null, {
      dsList01: [{ HTY_NM: '59.0000A', SIL_AMT: '502000', SIL_HSH_CNT: '146', BZDT_NM: '수원당수 B3' }],
      dsList01Nm: [{ HTY_NM: '주택형', SIL_AMT: '평균분양가격(원)', SIL_HSH_CNT: '금회공급세대수' }],
    });
    expect(n.house_types[0]).toMatchObject({ sale_price: null, amount_note: '분양가 단위 확인 필요', supply_households: 146 });
    expect(n.price_sale_min).toBeNull();
  });

  it('임대 공고는 이름 줄이 "임대보증금"인 LS_GMY를 보증금으로 읽는다', () => {
    const n = normalizeLh(target(), null, {
      dsList01: [{ HTY_NNA: '26A', LS_GMY: '20000000', RFE: '100000', NOW_HSH_CNT: '5' }],
      dsList01Nm: [{ HTY_NNA: '주택형', LS_GMY: '임대보증금(원)', RFE: '월임대료(원)', NOW_HSH_CNT: '금회공급 세대수' }],
    });
    expect(n.house_types[0]).toMatchObject({ deposit: 20000000, monthly_rent: 100000, sale_price: null, supply_households: 5 });
  });
});

describe('LH 시도 보정 ("전국"·"OO 외")', () => {
  it('정상 시도는 그대로', () => expect(lhSido('경기도', '[경기북부] 청년 매입임대', null)).toBe('경기도'));
  it('공급 지역 줄의 시도', () => {
    expect(lhSido('전국', '모집공고', { dsList01: [{ CNP_NM: '경상남도', DNG_HS_ADR: '경남 진주시' }] })).toBe('경상남도');
  });
  it('제목 머리 본부 이름', () => {
    expect(lhSido('전국', '[서울지역본부] 고령자 매입임대주택 예비입주자 모집공고', null)).toBe('서울특별시');
    expect(lhSido('전국', '[정정공고][광주전남지역본부] 고령자 매입임대', null)).toBe('전남광주통합특별시');
    expect(lhSido('대전광역시 외', '[대전충남] 2026년 12월 청년 매입임대주택', null)).toBe('대전광역시');
  });
  it('제목 괄호 속 시도, 없으면 "외"를 뗀다', () => {
    expect(lhSido('전국', '장애인 자립특화형 주택 입주자 모집공고(경기도 김포시)', null)).toBe('경기도');
    expect(lhSido('인천광역시 외', '일반 매입임대주택 입주자 모집 공고', null)).toBe('인천광역시');
    expect(lhSido('전국', '전국 공고', null)).toBe('전국');
  });
  it('제목이 시도로 시작하면 시도·시군구', () => {
    expect(titleRegion('경남 의령군 화정면 다자녀 매입임대주택 예비입주자 모집공고')).toEqual({ sido: '경상남도', sigungu: '의령군' });
    expect(titleRegion('부산수영구 고령자형 매입임대주택 예비입주자 모집 공고')).toEqual({ sido: '부산광역시', sigungu: '수영구' });
    expect(titleRegion('대구신서13,14, 경산삼주봉황1,2 국민임대주택')).toEqual({ sido: '대구광역시', sigungu: null });
    expect(titleRegion('2026년 하반기 청년매입임대')).toEqual({ sido: null, sigungu: null });
    expect(lhSido('전국', '경남 거창군 신원면 다자녀 매입임대주택', null)).toBe('경상남도');
  });
});

describe('매입임대 공급 지역 (공급정보 지역 줄)', () => {
  it('지역 글에서 시군구를 읽는다', () => {
    expect(areaSigungu('경남 창원시(마산)')).toBe('창원시');
    expect(areaSigungu('동두천시 보산동')).toBe('동두천시');
    expect(areaSigungu('경기도 고양시 덕양구')).toBe('고양시 덕양구');
    expect(areaSigungu('매입다가구(대구달서구)')).toBe('달서구');
    expect(areaSigungu('매입다가구(경남창원시)')).toBe('창원시');
    expect(areaSigungu('대구광역시 달서구 달구벌대로 1770(두류동) 308호')).toBe('달서구');
    expect(areaSigungu('경기도 광주시 오포읍')).toBe('광주시');
    expect(areaSigungu('광주시 퇴촌면')).toBe('광주시');
    expect(areaSigungu('당진시(센트럴파크푸르지오)')).toBe('당진시');
    expect(areaSigungu('청년매입임대(청주시 서원구)_20261215 공고')).toBe('청주시 서원구');
    expect(areaSigungu('종로관철동(프라움스테이)', true)).toBe('종로구');
    expect(areaSigungu('동대문답십리동(OO빌)', true)).toBe('동대문구');
    expect(areaSigungu('종로관철동(프라움스테이)')).toBeNull();
    expect(areaSigungu('해당없음')).toBeNull();
  });

  const blocks = (rows: Record<string, string>[], labels: Record<string, string>) => ({ dsList01: rows, dsList01Nm: [labels] });

  it('지역 줄들의 시군구를 중복 없이 모은다', () => {
    const supply = blocks(
      [
        { CNP_NM: '경상남도', DNG_HS_ADR: '경남 창원시(마산)', QUP_CNT: '10' },
        { CNP_NM: '경상남도', DNG_HS_ADR: '경남 창원시(진해)', QUP_CNT: '21' },
        { CNP_NM: '경상남도', DNG_HS_ADR: '경남 진주시', QUP_CNT: '60' },
      ],
      { CNP_NM: '지자체명', DNG_HS_ADR: '주택정보', QUP_CNT: '모집인원' },
    );
    expect(lhSupplyAreas(supply)).toEqual(['창원시', '진주시']);
  });

  it('주택형 줄(단지 공급정보)은 지역으로 보지 않는다', () => {
    const supply = blocks([{ HTY_NNA: '26A', SBD_LGO_NM: '부천원종 행복주택' }], { HTY_NNA: '주택형', SBD_LGO_NM: '단지명' });
    expect(lhSupplyAreas(supply)).toEqual([]);
  });

  it('공고 시군구가 비면 지역이 하나일 때 시군구, 여럿이면 region_areas', () => {
    const one = normalizeLh(target(), null, blocks([{ SBD_LGO_NM: '매입다가구(경남창원시)', QUP_CNT: '250' }], { SBD_LGO_NM: '모집지역' }));
    expect(one.region_sigungu).toBe('창원시');
    expect(one.region_areas).toBeUndefined();
    const many = normalizeLh(
      target(),
      null,
      blocks(
        [
          { SGG_NM: '경기도 의정부시', DNG_HS_ADR: '의정부시' },
          { SGG_NM: '경기도 고양시 덕양구', DNG_HS_ADR: '고양시 덕양구' },
        ],
        { SGG_NM: '지자체명', DNG_HS_ADR: '주택정보' },
      ),
    );
    expect(many.region_sigungu).toBeNull();
    expect(many.region_areas).toEqual(['의정부시', '고양시 덕양구']);
  });
});

describe('LH 발표 안내 문구·목록 마감일', () => {
  const blocks = (guide: string, extra: Record<string, Record<string, unknown>[]> = {}) => ({ dsCtrtPlc: [{ SIL_OFC_GUD_FCTS: guide }], ...extra });

  it('발표일 대신 걸리는 기간을 적은 문구를 짧은 말로 옮긴다', () => {
    expect(lhWinnerNote(blocks('- 당첨여부발표 : 접수일로부터 2개월 이내 개별 통보'))).toBe('접수하고 2개월 안에 따로 알려줘요');
    expect(lhWinnerNote(blocks('-예비자 발표일은 자격검증 등 소요일수(4개월)에 따라 변동 될 수 있으며'))).toBe('자격 확인에 약 4개월 걸리고, 선정되면 따로 알려줘요');
    expect(lhWinnerNote(blocks('- 예비자 발표일은 자격검증 등 소요일수(4개월 이상)에 따라 변동'))).toBe('자격 확인에 4개월 이상 걸리고, 선정되면 따로 알려줘요');
    expect(lhWinnerNote(blocks('서류접수 후 자격검증 및 예비자 순번발표일까지 약3개월 가량 소요됩니다.'))).toBe('자격 확인에 약 3개월 걸려요');
    expect(lhWinnerNote(blocks('이관 후 3개월 뒤 계약일시를 개별 안내'))).toBeNull();
  });

  it('접수 일정이 없으면 목록 마감일을 쓰고, 일찍 마감됐으면 받은 날로 끝낸다', () => {
    const open = { ...target(), PAN_SS: '공고중', CLSG_DT: '2027.11.30' };
    const sub = (i: LhListItem, d: Record<string, Record<string, unknown>[]>) => normalizeLh(i, d, null).rounds.filter((r) => r.kind === 'subscription');
    expect(sub(open, blocks(''))).toMatchObject([{ starts_at: null, ends_at: '2027-11-30T23:59:59+09:00' }]);
    const seen = { resHeader: [{ RS_DTTM: '20261219051200' }] };
    expect(sub({ ...open, PAN_SS: '접수마감' }, blocks('', seen))).toMatchObject([{ ends_at: '2026-12-19T00:00:00+09:00' }]);
    expect(sub({ ...open, PAN_SS: '접수마감', CLSG_DT: '2026.12.07' }, blocks('', seen))).toMatchObject([{ ends_at: '2026-12-07T23:59:59+09:00' }]);
    // 발표 일정이 있으면 문구를 붙이지 않는다
    const dated = normalizeLh(open, blocks('당첨여부발표 : 접수일로부터 2개월 이내', { dsSplScdl: [{ PZWR_ANC_DT: '2027.01.05' }] }), null);
    expect(dated.rounds.filter((r) => r.kind === 'winner')).toMatchObject([{ starts_at: '2027-01-05T00:00:00+09:00', raw_text: null }]);
  });
});

describe('lhCorrections', () => {
  const it_ = (PAN_ID: string, PAN_NM: string, PAN_NT_ST_DT: string, PAN_SS: string) => ({ PAN_ID, PAN_NM, PAN_NT_ST_DT, PAN_SS, AIS_TP_CD: '05' }) as LhListItem;
  it('정정공고중인 공고를 제목이 같은 다음 정정공고에 잇는다', () => {
    const items = [it_('1', '[정정공고]대동2 추가 모집', '2026.11.18', '정정공고중'), it_('2', '[정정공고] 대동2 추가 모집', '2026.12.15', '공고중')];
    expect([...lhCorrections(items)]).toEqual([['2', '1']]);
    // 다른 제목이거나, 정정공고가 아니거나, 상태가 다르면 잇지 않는다
    expect(lhCorrections([items[0]!, it_('3', '[정정공고]대동3 추가 모집', '2026.12.15', '공고중')]).size).toBe(0);
    expect(lhCorrections([items[0]!, it_('4', '대동2 추가 모집', '2026.12.15', '공고중')]).size).toBe(0);
    expect(lhCorrections([{ ...items[0]!, PAN_SS: '접수마감' }, items[1]!]).size).toBe(0);
  });
});
