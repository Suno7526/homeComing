import {
  isLocorpRecruit,
  locorpSupplyType,
  normalizeLocorpAll,
  parseLocorpHtml,
  parseLocorpJson,
  type LocorpId,
  type LocorpItem,
} from './locorp.ts';
import { loadFixture, loadTextFixture } from './testing.ts';

const html = (id: LocorpId) => parseLocorpHtml(loadTextFixture(`locorp-${id}.html`), id);
const json = (id: LocorpId) => parseLocorpJson(loadFixture(`locorp-${id}`), id)!;
const recruitTitles = (items: LocorpItem[]) => normalizeLocorpAll(items).map((n) => n.title);

describe('parseLocorpHtml', () => {
  it('울산: 10행을 읽고 주거약자 모집 공고 5건만 남긴다', () => {
    const rows = html('ulsan');
    expect(rows).toHaveLength(10);
    expect(rows[0]).toMatchObject({ board: 'ulsan', posted: '2026-12-11', rent: true });
    expect(recruitTitles(rows)).toEqual([
      '유홈 성안 주거약자 세대 (예비)입주자 모집 재공고',
      '유홈 양정 및 방어 주거약자 세대 자격(소득)완화 (예비)입주자 모집 공고',
      '2026년 하반기 율동위드유아파트 주거약자용 예비입주자 모집공고',
      '유홈 성안 주거약자 세대 (예비)입주자 모집 공고',
      '유홈 청년희망주택 주거약자 (예비)입주자 모집 공고',
    ]);
  });

  it('대구: 임대 분류만, 결과 발표·외국인 전용·상가는 뺀다', () => {
    const rows = html('daegu');
    expect(rows.find((r) => /금호워터폴리스/.test(r.title))?.rent).toBe(false);
    expect(recruitTitles(rows)).toEqual([
      '인동촌·상인3동 청아람 더 영 통합공공임대주택 예비입주자 모집 공고',
      '수성알파시티·원대·송현·안심 청아람 행복주택 예비입주자 모집 공고',
      '복현지구 주거환경개선사업 영구임대주택 지구주민 우선공급 입주자 모집 공고',
    ]);
  });

  it('대전: 분류 꼬리표를 제목에서 떼고 [모집공고][주택임대]만 남긴다', () => {
    const rows = html('daejeon');
    expect(rows.every((r) => !/\[/.test(r.title))).toBe(true);
    expect(recruitTitles(rows)).toEqual([
      '2026년 하반기 청년매입임대주택 입주대기자 모집공고',
      '2026년 2차 영구임대아파트 예비입주자 모집공고',
      '낭월 다가온 청년주택 추가모집 공고',
    ]);
  });

  it('충남: 공지·입찰이 섞인 게시판에서 모집 글이 없으면 0건', () => {
    const rows = html('chungnam');
    expect(rows.length).toBeGreaterThanOrEqual(10);
    expect(rows.find((r) => r.id === '2506120135')?.title).toBe('충청남도개발공사 제9기 기술자문위원 후보자 등록공고');
    expect(recruitTitles(rows)).toEqual([]);
  });

  it('표가 없으면 빈 배열', () => {
    expect(parseLocorpHtml('<html><body>점검 중</body></html>', 'ulsan')).toEqual([]);
  });
});

describe('parseLocorpJson', () => {
  it('경북: 매입임대 모집 5건, 결과 안내·매입 재공고는 뺀다. 시·군을 제목에서 찾는다', () => {
    const { items, totalPages } = json('gyeongbuk');
    expect(items).toHaveLength(10);
    expect(totalPages).toBeGreaterThan(1);
    const notices = normalizeLocorpAll(items);
    expect(notices).toHaveLength(5);
    expect(notices.map((n) => n.region_sigungu).sort()).toEqual(['영주시', '영주시', '영주시', '칠곡군', '칠곡군']);
    expect(notices.every((n) => n.supply_type === '매입임대')).toBe(true);
  });

  it('경남: 지역 칸과 제목으로 시·군을 찾고, 당첨자 명단·기존주택 매입·골프장 공모는 뺀다', () => {
    const notices = normalizeLocorpAll(json('gyeongnam').items);
    expect(notices.map((n) => n.title)).toEqual([
      '2026년 청년매입임대주택 입주자모집 공고',
      '2026년 거북이집 1호(청년셰어하우스) 입주자 모집 공고',
      '2026년 진주정촌올리움 국민임대 예비입주자 1차 모집 공고',
      '2026년 전세임대주택 입주자모집(제2차) 공고',
      '진주강남 청년머뭄센터 통합공공임대주택 입주자모집',
      '2026년 전세임대주택 입주자모집 공고',
      '민간참여형 청년주택(거북이집 7호) 입주자 모집 공고(4차)',
    ]);
    const byTitle = Object.fromEntries(notices.map((n) => [n.title, n]));
    expect(byTitle['2026년 청년매입임대주택 입주자모집 공고']!.region_sigungu).toBe('진주시');
    expect(byTitle['2026년 거북이집 1호(청년셰어하우스) 입주자 모집 공고']!.region_sigungu).toBe('창원시');
    expect(byTitle['2026년 전세임대주택 입주자모집 공고']!.region_sigungu).toBeNull();
    expect(byTitle['2026년 진주정촌올리움 국민임대 예비입주자 1차 모집 공고']!.supply_type).toBe('국민임대');
  });

  it('형식이 다르면 null', () => {
    expect(parseLocorpJson({ error: 'x' }, 'gyeongbuk')).toBeNull();
  });
});

describe('normalizeLocorp', () => {
  it('제목·게시일·원문 링크만 담고 일정은 원문 확인(tbd)으로 둔다', () => {
    const [n] = normalizeLocorpAll(html('daegu'));
    expect(n).toMatchObject({
      source: 'locorp',
      source_notice_id: 'daegu-9089',
      agency_name: '대구도시개발공사',
      category: 'rent',
      supply_type: '통합공공임대',
      announce_date: '2026-12-04',
      schedule_kind: 'tbd',
      region_sido: '대구광역시',
      region_sigungu: null,
      providers: ['locorp'],
      rounds: [],
      files: [],
    });
    expect(n!.detail_url).toBe('https://www.dudc.or.kr/ko/page.do?mnu_uid=101&appId=sale&board_idx=9089&cmd=2');
  });

  it('같은 글이 두 쪽에 나오면 하나만', () => {
    const rows = html('ulsan');
    expect(normalizeLocorpAll([...rows, ...rows])).toHaveLength(5);
  });
});

describe('isLocorpRecruit / locorpSupplyType', () => {
  it.each([
    ['2026년 하반기 충남형 행복주택(매입형) 예비입주자 모집 공고', true],
    ['2026년 제천 영천동 행복주택 예비입주자 모집공고', true],
    ['구암 다가온 청년주택 예비입주자 모집 당첨자 선정결과 공고', false],
    ['영구임대상가 선착순 임차인 모집 안내', false],
    ['2026년 청년매입임대주택사업 기존주택 매입 공고', false],
    ['[공지] 율동위드유(26A) 공공임대주택 2차 입주자 모집 종료 안내', false],
    ['2026년 하반기 사원 모집 면접시험 시행 공고', false],
  ])('%s → %s', (title, expected) => {
    expect(isLocorpRecruit(title)).toBe(expected);
  });

  it('유형', () => {
    expect(locorpSupplyType('2026년 영주시 드림주택(신혼·신생아 매입임대주택Ⅰ) 입주자 모집공고')).toBe('매입임대');
    expect(locorpSupplyType('낭월 다가온 청년주택 추가모집 공고')).toBe('공공임대');
    expect(locorpSupplyType('2026년 2차 영구임대아파트 예비입주자 모집공고')).toBe('영구임대');
  });
});
