import {
  isLocorpRecruit,
  locorpSupplyType,
  normalizeLocorpAll,
  parseLocorpDetail,
  parseLocorpPeriod,
  pickLocorpForDetail,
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

  it('인천(iH): <li> 목록에서 일반임대 글을 읽고, 동호수 추첨결과·상가 모집은 뺀다', () => {
    const rows = html('incheon');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({ board: 'incheon', id: '4536', posted: '2026-12-15', rent: true });
    expect(recruitTitles(rows)).toEqual([
      '영구임대주택(선학, 연수, 더샵부평) 예비입주자 추가모집 공고',
      '우리집 영구임대주택(만석·만석2·만석3, 인현·인현2, 괭이부리마을, 남촌, 덕적, 옥련) 예비입주자 모집 공고',
      '장기전세주택 예비입주자 모집공고 (청학아파트)',
    ]);
    const n = normalizeLocorpAll(rows).find((x) => x.source_notice_id === 'incheon-4468')!;
    expect(n).toMatchObject({ agency_name: '인천도시공사', region_sido: '인천광역시', supply_type: '영구임대', schedule_kind: 'tbd' });
    expect(n.detail_url).toBe('https://www.ih.co.kr/main/bbs/bbsMsgDetail.do?msg_seq=4468&bcd=notice');
  });

  it('안양 청약센터: 접수 결과·추첨 안내를 빼고 모집 공고만, 게시일·접수기간·공고문은 상세에서', () => {
    const rows = html('anyang');
    expect(rows).toHaveLength(12);
    expect(recruitTitles(rows)).toEqual(['청년임대주택(행복주택) 예비입주자(우선공급) 모집 공고(삼신6차, 비산초교 주변)']);
    const item = rows.find((r) => r.id === '281')!;
    expect(item.posted).toBeNull();
    const d = parseLocorpDetail(loadTextFixture('locorp-anyang-detail.html'), 'anyang');
    expect(d).toMatchObject({ posted: '2026-11-30', range: { start: { date: '2026-12-14' }, end: { date: '2026-12-18' } } });
    expect(d.files).toEqual([{ kind: 'pdf', name: '청년임대주택 예비입주자 모집공고문(삼신6차,비산초교).pdf', url: 'https://auchome.auc.or.kr/jsp/admin/fileDownload.jsp?file_id=209&detail_file_id=466' }]);
    expect(normalizeLocorpAll([item], new Map([['anyang-281', d]]))[0]).toMatchObject({
      agency_name: '안양도시공사', region_sido: '경기도', region_sigungu: '안양시', supply_type: '행복주택', announce_date: '2026-11-30', schedule_kind: 'fixed',
    });
  });

  it('전북: 임대 구분의 모집 글만, 시·군은 제목에서, 끝 날짜만 있는 수시모집은 기간을 만들지 않는다', () => {
    const rows = html('jeonbuk');
    expect(rows).toHaveLength(12);
    expect(normalizeLocorpAll(rows).map((n) => [n.region_sigungu, n.supply_type, n.announce_date])).toEqual([
      ['군산시', '행복주택', '2026-12-07'],
      ['익산시', '공공임대', '2026-10-08'],
      ['익산시', '국민임대', '2026-06-30'],
      ['전주시', '국민임대', '2026-05-27'],
    ]);
    const d = parseLocorpDetail(loadTextFixture('locorp-jeonbuk-detail.html'), 'jeonbuk', '2026-12-07');
    expect(d.range).toBeNull();
    expect(d.files.filter((f) => f.kind === 'pdf').map((f) => f.url)).toEqual(['https://www.jbdc.co.kr/cmm/fms/FileDown.do?atchFileId=FILE_000000000018610&fileSn=1']);
  });

  it('강원: 채용·평가위원 모집과 모집완료 글을 빼고, 본문에서 접수기간을 읽는다', () => {
    const rows = html('gangwon');
    expect(rows.length).toBeGreaterThanOrEqual(10);
    expect(recruitTitles(rows)).toEqual([]);
    const item = { ...rows.find((r) => r.id === '5847')!, title: '속초산수빌 국민임대아파트 예비입주자 모집안내' };
    const d = parseLocorpDetail(loadTextFixture('locorp-gangwon-detail.html'), 'gangwon', item.posted);
    expect(d.range).toMatchObject({ start: { date: '2026-11-30' }, end: { date: '2026-12-10' } });
    expect(normalizeLocorpAll([item], new Map([['gangwon-5847', d]]))[0]).toMatchObject({ region_sigungu: '속초시', supply_type: '국민임대', schedule_kind: 'fixed' });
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

describe('parseLocorpDetail / parseLocorpPeriod', () => {
  const range = (file: string, board: LocorpId) => parseLocorpDetail(loadTextFixture(file), board).range;

  it('대구: 인터넷접수 기간을 시각까지 읽는다', () => {
    expect(range('locorp-daegu-detail.html', 'daegu')).toEqual({
      start: { date: '2026-12-16', time: '10:00' },
      end: { date: '2026-12-22', time: '17:00' },
    });
  });

  it('경북: 주택열람이 아니라 신청접수 기간', () => {
    expect(range('locorp-gyeongbuk-detail.html', 'gyeongbuk')).toEqual({
      start: { date: '2026-10-07', time: null },
      end: { date: '2026-10-08', time: null },
    });
  });

  it('경남: 일정표에서 공고 게시일(끝 없음)은 건너뛰고 신청접수 기간', () => {
    expect(range('locorp-gyeongnam-detail.html', 'gyeongnam')).toEqual({
      start: { date: '2026-11-16', time: null },
      end: { date: '2026-11-18', time: null },
    });
  });

  it('대구 현장접수만 있는 공고', () => {
    expect(parseLocorpPeriod('* 신청방법 현장접수: 2026. 11. 23.(월) ~ 12. 4.(금) 장소 : 대구광역시 북구 침산로 73')).toEqual({
      start: { date: '2026-11-23', time: null },
      end: { date: '2026-12-04', time: null },
    });
  });

  it('공고문 PDF 글자: 울산 일정표의 서류접수, 대전 공급일정의 신청 접수 (연도 없는 흐름도 날짜는 건너뛴다)', () => {
    expect(parseLocorpPeriod('■ 입주자 선정절차 및 일정 서류접수 입주자격 조사 부적격 사유 소명 심사 예비입주자 발표 ‘2026. 12. 9. ~ 12. 11. 2026. 12 ~ 2026. 12. ~ (2027. 02. 예정)')).toEqual({
      start: { date: '2026-12-09', time: null },
      end: { date: '2026-12-11', time: null },
    });
    expect(
      parseLocorpPeriod(
        '모집공고 ▶ 신청접수 ▶ 자격조회 ▶ 결과발표 12. 17.(목) 공사 홈페이지 12. 21.(월) ~ 12. 24.(목) (방문 및 우편) 서류제출기간 마감일(2026. 12. 24.) 18시 ■ 공급일정 구 분 내 용 신청 접수 2026. 12. 21.(월) ~ 2026. 12. 24.(목) 자격 검증 및 소명 2026. 12. 28.(월) ~ 2027. 3월 중',
      ),
    ).toEqual({ start: { date: '2026-12-21', time: null }, end: { date: '2026-12-24', time: null } });
  });

  it('울산 PDF: 요일 뒤 점("09(수). ~")을 읽고, 나이 기준 출생일 범위는 접수 기간으로 보지 않는다', () => {
    expect(parseLocorpPeriod('‣ 접수기간 : 2026. 12. 09(수). ~ 2026. 12. 11.(금) ‣ 접수장소 : 울산도시공사', '2026-12-04')).toEqual({
      start: { date: '2026-12-09', time: null },
      end: { date: '2026-12-11', time: null },
    });
    expect(parseLocorpPeriod('■ 신청자격 접수일 기준 (1987. 12. 04. ~ 2007. 12. 03. 출생자) 청년', '2026-12-04')).toBeNull();
    expect(parseLocorpPeriod('신청기간 2026. 12. 01. ~ 2027. 11. 30. 상시')).toBeNull();
  });

  it('인천 PDF: "신청기간 … 접수 2026. 11. 9.(월)~11. 13.(금)"', () => {
    expect(parseLocorpPeriod('신청기간 예비입주자 발표 접수 2026. 11. 9.(월)~11. 13.(금) (10:00~17:00) 2027. 2. 26.(금) 예정', '2026-10-21')).toEqual({
      start: { date: '2026-11-09', time: null },
      end: { date: '2026-11-13', time: null },
    });
  });

  it('인천 상세: 파일별 받기 링크만 (전체 압축 받기는 뺀다)', () => {
    const files = parseLocorpDetail(loadTextFixture('locorp-incheon-detail.html'), 'incheon').files;
    expect(files).toHaveLength(7);
    expect(files[0]).toEqual({
      kind: 'pdf',
      name: '괭이부리마을_영구임대주택_예비입주자_모집공고문_제물포구_261021.pdf',
      url: 'https://www.ih.co.kr/main/bbs/bbsMsgFileDown.do?bcd=notice&msg_seq=4468&fileno=1',
    });
    expect(files[6]).toMatchObject({ kind: 'hwp', name: '(양식)신청자_제출서식.hwp' });
    expect(files.some((f) => /Compress/.test(f.url))).toBe(false);
  });

  it('기간이 첨부에만 있으면 null, 라벨에서 멀리 떨어진 날짜 쌍은 쓰지 않는다', () => {
    expect(range('locorp-ulsan-detail.html', 'ulsan')).toBeNull();
    expect(parseLocorpPeriod(`신청접수 방법은 공고문 참조 ${'안내 '.repeat(150)} 인증 기간 2026.06.04 ~ 2027.06.03`)).toBeNull();
  });

  it('울산·대전: 첨부 링크(이름·다운로드 주소)를 얻는다', () => {
    const ulsan = parseLocorpDetail(loadTextFixture('locorp-ulsan-detail.html'), 'ulsan').files;
    expect(ulsan[0]).toEqual({
      kind: 'pdf',
      name: '유홈 성안 주거약자 (예비)입주자 모집 공고문(최종) - 261204.pdf',
      url: 'https://www.umca.co.kr/umca/bbs/FileDown.do?bbsId=BBS_0000000000000004&atchFileId=FILE_000000000006280&fileSn=0',
    });
    expect(ulsan[1]).toMatchObject({ kind: 'hwp', name: '입주자 모집 붙임서류.hwp' });
    const daejeon = parseLocorpDetail(loadTextFixture('locorp-daejeon-detail.html'), 'daejeon').files;
    expect(daejeon.find((f) => f.kind === 'pdf')).toEqual({
      kind: 'pdf',
      name: '공고문_2026년 하반기 청년매입임대주택 입주대기자 모집공고_20261217.pdf',
      url: 'https://www.dcco.kr/web/board/download.do?mId=43&brdIdx=24819&fidx=1&itId=file',
    });
    const daegu = parseLocorpDetail(loadTextFixture('locorp-daegu-detail.html'), 'daegu').files;
    expect(daegu[0]).toEqual({
      kind: 'pdf',
      name: '0. 인동촌·상인3동 청아람 더 영 통합공공임대주택 예비입주자모집 공고문.pdf',
      url: 'https://www.dudc.or.kr/dudc/boardDownload/13171.do',
    });
    expect(daegu.length).toBeGreaterThan(3);
  });

  it('읽은 상세로 접수 회차·첨부를 만들고, 기간이 없어도 읽었다고 표시한다', () => {
    const rows = html('daegu');
    const key = 'daegu-9089';
    const detail = parseLocorpDetail(loadTextFixture('locorp-daegu-detail.html'), 'daegu');
    const notices = normalizeLocorpAll(rows, new Map([[key, detail], ['daegu-9088', { range: null, files: [] }]]));
    const withRange = notices.find((n) => n.source_notice_id === key)!;
    expect(withRange.schedule_kind).toBe('fixed');
    expect(withRange.providers).toEqual(['locorp', 'locorp_detail']);
    expect(withRange.rounds).toEqual([
      { kind: 'subscription', label: null, starts_at: '2026-12-16T10:00:00+09:00', ends_at: '2026-12-22T17:00:00+09:00', raw_text: null, sort_order: 0 },
    ]);
    const noRange = notices.find((n) => n.source_notice_id === 'daegu-9088')!;
    expect(noRange).toMatchObject({ schedule_kind: 'tbd', rounds: [], providers: ['locorp', 'locorp_detail'] });
    expect(notices.find((n) => n.source_notice_id === 'daegu-9057')!.providers).toEqual(['locorp']);

    const ulsanRows = html('ulsan');
    const ulsan = normalizeLocorpAll(ulsanRows, new Map([['ulsan-4645', parseLocorpDetail(loadTextFixture('locorp-ulsan-detail.html'), 'ulsan')]]));
    expect(ulsan.find((n) => n.source_notice_id === 'ulsan-4645')!.files.map((f) => f.kind)).toEqual(['pdf', 'hwp']);
  });

  it('상세 대상: 상세를 읽는 게시판(충남 제외)의 안 읽은 모집 글, 최근 글부터 상한까지', () => {
    const items = [...html('ulsan'), ...html('daegu'), ...html('chungnam'), ...json('gyeongnam').items];
    const picked = pickLocorpForDetail(items, new Set(['daegu-9089', 'ulsan-4645']), 4);
    expect(picked.map((i) => `${i.board}-${i.posted}`)).toEqual(['ulsan-2026-12-04', 'daegu-2026-12-04', 'ulsan-2026-11-13', 'daegu-2026-11-09']);
    expect(picked.some((i) => i.board === 'chungnam')).toBe(false);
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
