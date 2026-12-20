import { ghCategory, ghDetailUrl, normalizeGh, parseGhDetail, parseGhList, pickGhForDetail, type GhListItem } from './gh.ts';
import { loadTextFixture } from './testing.ts';

const rentList = loadTextFixture('gh-sr7150-list.html');
const buyList = loadTextFixture('gh-sr7155-list.html');
const rentDetail = loadTextFixture('gh-detail-931.html');
const buyDetail = loadTextFixture('gh-detail-855.html');

describe('parseGhList', () => {
  const rows = parseGhList(rentList, 'sr7150');

  it('한 쪽 10건', () => {
    expect(rows).toHaveLength(10);
    expect(parseGhList(buyList, 'sr7155')).toHaveLength(10);
  });
  it('칸을 읽는다', () => {
    expect(rows[0]).toEqual({
      board: 'sr7150',
      pbancNo: '931',
      kndCd: '01',
      type: '장기전세',
      title: '[정정공고] e편한세상초지역센트럴포레(59형) 장기전세주택 예비입주자 모집',
      region: '안산시',
      posted: '2026-12-11',
      deadline: '2026-12-24',
      status: '공고중',
    });
  });
  it('마감일·상태가 "-"이면 null, 엔티티를 푼다', () => {
    const buy = parseGhList(buyList, 'sr7155');
    const noDeadline = buy.find((r) => r.deadline === null);
    expect(noDeadline?.status).toBeNull();
    expect(buy.some((r) => r.title.startsWith("'26년"))).toBe(true);
  });
  it('표가 없으면 빈 배열', () => {
    expect(parseGhList('<html><body>점검 중</body></html>', 'sr7150')).toEqual([]);
  });
});

describe('parseGhDetail', () => {
  it('임대주택: 공급일정을 항목별로, 시각까지', () => {
    const d = parseGhDetail(rentDetail);
    expect(d.rounds.map((r) => [r.kind, r.label, r.starts_at, r.ends_at])).toEqual([
      ['subscription', null, '2026-12-21T10:00:00+09:00', '2026-12-24T16:00:00+09:00'],
      ['subscription', '현장접수', '2026-12-21T10:00:00+09:00', '2026-12-24T16:00:00+09:00'],
      ['document_target_announce', null, '2026-12-28T17:00:00+09:00', null],
      ['documents', null, '2026-12-29T10:00:00+09:00', '2027-01-06T17:00:00+09:00'],
      ['winner', null, '2027-04-23T17:00:00+09:00', null],
    ]);
    expect(d.rounds.map((r) => r.sort_order)).toEqual([0, 1, 2, 3, 4]);
  });
  it('주택형 표: 금액이 "공고문 확인"이면 note', () => {
    expect(parseGhDetail(rentDetail).houseTypes).toEqual([
      {
        unit_key: null,
        house_type_name: '59형',
        exclusive_area: 59.974,
        supply_area: null,
        households: null,
        supply_households: 8,
        deposit: null,
        monthly_rent: null,
        sale_price: null,
        amount_note: '공고문 확인',
      },
    ]);
  });
  it('접수처 전화·소재지, 첨부 링크(중복 제거)', () => {
    const d = parseGhDetail(rentDetail);
    expect(d.phone).toBe('031-378-1040');
    expect(d.complexName).toBe('재건축 매입임대(안산 이편한세상초지역) 49형,59형');
    expect(d.complexAddress).toBe('경기도 안산시 단원구 원곡동 1002 (원곡동, e편한세상 초지역 센트럴포레)');
    expect(d.officeAddress).toBe('경기도 오산시 내삼미동 861-16 세교프라자 401호');
    expect(d.files.length).toBeGreaterThan(0);
    expect(new Set(d.files.map((f) => f.url)).size).toBe(d.files.length);
    expect(d.files.every((f) => f.url.startsWith('https://apply-cdn.gh.or.kr/') && !f.url.includes('&amp;'))).toBe(true);
    expect(d.files.some((f) => f.kind === 'hwp')).toBe(true);
  });
  it('매입임대: 공급일정이 없으면 본문 □ 접수기간의 순위별 일정을 합친다', () => {
    const d = parseGhDetail(buyDetail);
    expect(d.rounds).toHaveLength(1);
    expect(d.rounds[0]).toMatchObject({
      kind: 'subscription',
      starts_at: '2026-12-09T10:00:00+09:00',
      ends_at: '2026-12-11T17:00:00+09:00',
    });
  });
  it('일정이 전혀 없으면 회차 없음', () => {
    expect(parseGhDetail('<html><body>안내</body></html>').rounds).toEqual([]);
  });
});

describe('normalizeGh', () => {
  const item = parseGhList(rentList, 'sr7150')[0] as GhListItem;

  it('목록만: gh_list, 일정 미정', () => {
    const n = normalizeGh(item, null);
    expect(n).toMatchObject({
      source: 'gh',
      source_notice_id: 'sr7150-931',
      agency_name: '경기주택도시공사',
      category: 'rent',
      supply_type: '임대주택',
      house_type: '장기전세',
      is_correction: true,
      announce_date: '2026-12-11',
      region_sido: '경기도',
      region_sigungu: '안산시',
      schedule_kind: 'tbd',
      providers: ['gh_list'],
      detail_url: 'https://apply.gh.or.kr/sb/sr/sr7150/selectPbancDetailView.do?pbancNo=931&pbancKndCd=01',
    });
  });
  it('상세 포함: 회차·주택형·세대수·문의처', () => {
    const n = normalizeGh(item, parseGhDetail(rentDetail));
    expect(n.providers).toEqual(['gh_list', 'gh_detail']);
    expect(n.schedule_kind).toBe('fixed');
    expect(n.supply_count_total).toBe(8);
    expect(n.house_types[0]?.unit_key).toBe('sr7150-931');
    expect(n.contact).toBe('031-378-1040 · 경기도 오산시 내삼미동 861-16 세교프라자 401호');
    expect([n.region_sido, n.region_sigungu]).toEqual(['경기도', '안산시 단원구']);
    expect(n.units[0]?.address).toContain('원곡동 1002');
  });
  it('지역이 "경기도"면 시군구 없음', () => {
    const n = normalizeGh({ ...item, region: '경기도' }, null);
    expect([n.region_sido, n.region_sigungu]).toEqual(['경기도', null]);
  });
  it('상세 URL은 종류 코드가 없으면 빼고 만든다', () => {
    expect(ghDetailUrl({ board: 'sr7155', pbancNo: '1', kndCd: null })).toBe(
      'https://apply.gh.or.kr/sb/sr/sr7155/selectPbancDetailView.do?pbancNo=1',
    );
  });
});

describe('pickGhForDetail', () => {
  const base = { board: 'sr7150' as const, kndCd: '01', type: null, title: 't', region: null, deadline: null };
  const items: GhListItem[] = [
    { ...base, pbancNo: '1', posted: '2026-12-01', status: '접수마감' },
    { ...base, pbancNo: '2', posted: '2026-12-10', status: '공고중' },
    { ...base, pbancNo: '3', posted: '2026-12-05', status: '공고중' },
  ];
  it('상세 없는 것(최근 순) → 마감 전인 것, 마감·상세 있는 것은 뺀다', () => {
    const picked = pickGhForDetail(items, new Set(['sr7150-1', 'sr7150-3']), 10).map((i) => i.pbancNo);
    expect(picked).toEqual(['2', '3']);
  });
  it('상한', () => {
    expect(pickGhForDetail(items, new Set(), 1).map((i) => i.pbancNo)).toEqual(['2']);
  });
});

describe('ghCategory', () => {
  it('매각·분양은 sale, 임대·분양전환은 rent', () => {
    expect(ghCategory('김포한강 호수마을이편한세상3단지 잔여세대 일반매각 공고')).toBe('sale');
    expect(ghCategory('OO지구 공공분양 입주자 모집')).toBe('sale');
    expect(ghCategory('안양냉천 경기행복주택 입주자 모집 공고')).toBe('rent');
    expect(ghCategory('10년 공공임대 분양전환 안내')).toBe('rent');
  });
});

describe('GH 주택형 표 칸 구성', () => {
  it('예비입주자 세대수 칸이 끼어도 보증금·공급 세대수를 머리 이름으로 찾는다 (sr7150-793)', () => {
    const d = parseGhDetail(loadTextFixture('gh-detail-793.html'));
    const a = d.houseTypes.find((h) => h.house_type_name === '51A');
    expect(a).toMatchObject({ exclusive_area: 51.83, supply_households: 221, deposit: null, monthly_rent: null, amount_note: '공고문 확인' });
    expect(d.houseTypes.every((h) => h.deposit === null)).toBe(true);
  });

  it('칸이 6개인 표는 그대로 (931)', () => {
    const d = parseGhDetail(loadTextFixture('gh-detail-931.html'));
    expect(d.houseTypes[0]).toMatchObject({ house_type_name: '59형', exclusive_area: 59.974, supply_households: 8 });
  });
});
