import { isShRecruit, normalizeSh, parseShDetail, parseShList, pickShForDetail, shDateText, shHouseType, type ShListItem } from './sh.ts';
import { ghCategory } from './gh.ts';
import { seoulGuIn } from './soco.ts';
import { loadTextFixture } from './testing.ts';

const list = loadTextFixture('sh-list.html');
const newlywed = loadTextFixture('sh-detail-314821.html');
const deposit = loadTextFixture('sh-detail-313843.html');

describe('parseShList', () => {
  const page = parseShList(list);

  it('한 쪽 10건과 전체 쪽 수', () => {
    expect(page.items).toHaveLength(10);
    expect(page.totalPages).toBe(47);
  });
  it('칸을 읽는다', () => {
    expect(page.items[0]).toEqual({
      seq: '314821',
      title: '동작구 신혼부부(수요자맞춤형)주택 잔여세대 입주자 모집 공고',
      department: '매입주택공급부',
      posted: '2026-12-14',
    });
  });
  it('표가 없으면 빈 목록', () => {
    expect(parseShList('<html>점검 중</html>')).toEqual({ items: [], totalPages: null });
  });
});

describe('isShRecruit', () => {
  it.each([
    ['동작구 신혼부부(수요자맞춤형)주택 잔여세대 입주자 모집 공고', true],
    ['2026년 영구임대주택 예비입주자모집 공고', true],
    ['[정정] 고덕강일지구 3단지 토지임대부 분양주택 입주자모집공고', true],
    ['2026년 재개발임대 모집공고(2026.9.9.공고) 1순위 청약접수 결과 및 2순위 청약접수 안내', true],
    ['2026년 2차 청년안심주택(2026. 7. 31. 공고) 당첨자 및 예비자 발표', false],
    ['2026년 1차 청년안심주택 서류심사대상자 발표(2026.03.31.공고)', false],
    ['2026년 2차 임대상가 재공급 모집공고', false],
    ['2026년 재개발임대주택 입주자 모집 일정 연기 안내', false],
    ['(일정 변경)성동구 마장 행복마을 사회적경제조직 종사자(수요자맞춤형) 일정 변경 공고', false],
  ])('%s → %s', (title, expected) => {
    expect(isShRecruit(title)).toBe(expected);
  });
});

describe('shDateText', () => {
  it('띄어 쓴 요일·"시"·"까지"를 고친다', () => {
    expect(shDateText('2026.12.14.( 월 ) 10 시 ~ 2026.12.16.( 수 ) 17 시')).toBe('2026.12.14.(월) 10:00 ~ 2026.12.16.(수) 17:00');
    expect(shDateText('2026.12.24.( 목 ) 까지 [등기우편]')).toBe('~ 2026.12.24.(목) 까지 [등기우편]');
    expect(shDateText('2027.1.5.(화) 오후 2시 30분')).toBe('2027.1.5.(화) 14:30');
  });
});

describe('parseShDetail', () => {
  it('접수기간·당첨자 발표, 공급 호수, 문의처, 첨부', () => {
    const d = parseShDetail(newlywed);
    expect(d.rounds.map((r) => [r.kind, r.starts_at, r.ends_at])).toEqual([
      ['subscription', '2026-12-21T00:00:00+09:00', '2027-01-04T23:59:59+09:00'],
      ['winner', '2027-03-15T17:00:00+09:00', null],
    ]);
    expect(d.supplyCount).toBe(4);
    expect(d.contact).toMatch(/^동작구청 주택과 임대주택관리팀\(02-820-9384\) · 계약관련 문의/);
    expect(d.files).toHaveLength(3);
    expect(d.files[1]).toEqual({
      kind: 'hwp',
      name: '2_ 제출서류 양식.hwpx',
      url: 'https://www.i-sh.co.kr/main/com/util/htmlConverter.do?brd_id=GS0401&seq=314821&data_tp=A&file_seq=2',
    });
  });
  it('인터넷 청약접수 시각, 끝만 있는 서류제출기간', () => {
    const d = parseShDetail(deposit);
    expect(d.rounds.map((r) => [r.kind, r.starts_at, r.ends_at])).toEqual([
      ['subscription', '2026-12-14T10:00:00+09:00', '2026-12-16T17:00:00+09:00'],
      ['documents', null, '2026-12-24T23:59:59+09:00'],
      ['winner', '2027-03-18T14:00:00+09:00', null],
    ]);
    expect(d.supplyCount).toBe(7000);
    expect(d.contact).toBe('서울주택도시개발공사 콜센터 T.1600-3456');
  });
  it('큰 항목과 ○ 줄이 겹쳐도 접수 회차는 하나', () => {
    expect(parseShDetail(newlywed).rounds.filter((r) => r.kind === 'subscription')).toHaveLength(1);
  });
  it('"□ 공급일정 ○ 인터넷 청약신청 : …" 꼴', () => {
    const d = parseShDetail(loadTextFixture('sh-detail-314150.html'));
    expect(d.rounds.map((r) => [r.kind, r.starts_at, r.ends_at])).toEqual([
      ['subscription', '2026-12-14T10:00:00+09:00', '2026-12-18T17:00:00+09:00'],
      ['documents', '2026-12-21T00:00:00+09:00', '2026-12-28T23:59:59+09:00'],
      ['winner', '2027-02-19T16:00:00+09:00', null],
    ]);
    expect(d.supplyCount).toBe(25);
    expect(d.contact).toBe('매입주택공급부 1600-3456');
    // "공급위치 : 서울특별시 6개 자치구 (강남구, 강동구, …)"는 한 구가 아니다
    expect(d.sigungu).toBeNull();
  });
  it('원문 연도 오기 "2026. 11. 30. ~ 2025. 12. 04."를 고쳐 읽고, 예비입주자 발표는 당첨자 발표', () => {
    const d = parseShDetail(loadTextFixture('sh-detail-313610.html'));
    expect(d.rounds.map((r) => [r.kind, r.starts_at, r.ends_at])).toEqual([
      ['subscription', '2026-11-30T00:00:00+09:00', '2026-12-04T23:59:59+09:00'],
      ['winner', '2027-03-25T00:00:00+09:00', null],
    ]);
  });
  it('제목의 공고일이 아니라 본문의 2순위 접수일 (하루 10:00~17:00)', () => {
    const d = parseShDetail(loadTextFixture('sh-detail-311200.html'));
    expect(d.rounds.map((r) => [r.kind, r.starts_at, r.ends_at])).toEqual([
      ['subscription', '2026-10-08T10:00:00+09:00', '2026-10-08T17:00:00+09:00'],
    ]);
  });
  it('큰 항목과 날짜가 같은 하위 줄은 한 회차, 날짜가 다른 하위 줄은 이름 붙은 회차', () => {
    const html =
      '<div class="detailTable"><tr class="gs0401tr"></tr><p>■ 청약접수 : ○ 인터넷접수 : 2026.12.15.(화) 10시 ~ 12.17.(목) 17시 ○ 방문접수 : 2026.12.15.(화) 10시 ~ 12.16.(수) 17시 ■ 서류제출기간 : 2027.1.4.(월) ~ 1.7.(목)</p></div>이전글/다음글';
    const d = parseShDetail(html);
    expect(d.rounds.map((r) => [r.kind, r.label, r.starts_at, r.ends_at])).toEqual([
      ['subscription', null, '2026-12-15T10:00:00+09:00', '2026-12-17T17:00:00+09:00'],
      ['subscription', '방문접수', '2026-12-15T10:00:00+09:00', '2026-12-16T17:00:00+09:00'],
      ['documents', null, '2027-01-04T00:00:00+09:00', '2027-01-07T23:59:59+09:00'],
    ]);
  });
  it('■ 표시가 없으면 본문에서 접수기간을 찾는다', () => {
    const html = '<div class="detailTable"><p>○ 접수기간 : 2027. 1. 5.(화) 10:00 ~ 1. 7.(목) 17:00 ○ 당첨자 발표 2027.2.1.</p></div>이전글/다음글';
    const d = parseShDetail(html);
    expect(d.rounds).toHaveLength(1);
    expect(d.rounds[0]).toMatchObject({ kind: 'subscription', starts_at: '2027-01-05T10:00:00+09:00', ends_at: '2027-01-07T17:00:00+09:00' });
  });
  it('본문이 없으면 꼬리의 담당부서·전화번호', () => {
    const d = parseShDetail('<div class="detailTable"></div>이전글/다음글<li><span>담당부서</span> : 맞춤주택공급부</li><li><span>전화번호</span> : 1600-3456</li>');
    expect(d.rounds).toEqual([]);
    expect(d.contact).toBe('맞춤주택공급부 1600-3456');
  });
});

describe('normalizeSh', () => {
  const item = parseShList(list).items[0] as ShListItem;

  it('상세가 있으면 회차·자치구·공급수', () => {
    const n = normalizeSh(item, parseShDetail(newlywed));
    expect(n).toMatchObject({
      source: 'sh',
      source_notice_id: '314821',
      agency_name: '서울주택도시개발공사',
      category: 'rent',
      house_type: '수요자맞춤형',
      region_sido: '서울특별시',
      region_sigungu: '동작구',
      schedule_kind: 'fixed',
      supply_count_total: 4,
      announce_date: '2026-12-14',
      detail_url: 'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/view.do?seq=314821',
      providers: ['sh_list', 'sh_detail'],
      is_correction: false,
    });
    expect(n.rounds).toHaveLength(2);
    expect(n.units[0]).toMatchObject({ source_unit_key: '314821', supply_count: 4, region_sigungu: '동작구' });
  });
  it('상세가 없으면 목록만, 문의처는 담당부서', () => {
    const n = normalizeSh(item, null);
    expect(n.providers).toEqual(['sh_list']);
    expect(n.rounds).toEqual([]);
    expect(n.schedule_kind).toBe('tbd');
    expect(n.contact).toBe('매입주택공급부');
  });
  it('정정·수정 공고, 토지임대부 분양', () => {
    const base = { seq: '1', department: null, posted: null };
    expect(normalizeSh({ ...base, title: '[정정] 고덕강일지구 3단지 토지임대부 분양주택 입주자모집공고' }, null)).toMatchObject({
      is_correction: true,
      category: 'sale',
      house_type: '토지임대부 분양주택',
    });
    expect(normalizeSh({ ...base, title: '(수정) 2026년 2차 장기미임대 매입임대주택 입주자모집공고' }, null).is_correction).toBe(true);
  });
});

describe('보조 함수', () => {
  it('shHouseType', () => {
    expect(shHouseType('2026년 1차 청년안심주택(공공임대) 입주자 모집공고')).toBe('청년안심주택');
    expect(shHouseType('제8차 장기전세주택2(미리내집) 입주자 모집 공고')).toBe('장기전세주택2');
    expect(shHouseType('2026년 1차 기숙사형 청년주택 입주자모집 공고')).toBe('기숙사형 청년주택');
    expect(shHouseType('알 수 없는 공고')).toBeNull();
  });
  it('seoulGuIn: 앞뒤가 한글이면 자치구로 보지 않는다', () => {
    expect(seoulGuIn('2026년 성북구 연극인주택')).toBe('성북구');
    expect(seoulGuIn('동작구청 주택과')).toBeNull();
    expect(seoulGuIn('중구, 종로구 일대')).toBe('중구');
  });
  it('ghCategory: 토지임대부 분양주택은 분양', () => {
    expect(ghCategory('마곡지구 17단지 토지임대부 분양주택 입주자모집공고')).toBe('sale');
    expect(ghCategory('행복주택 분양전환 안내')).toBe('rent');
  });
  it('pickShForDetail: 상세 없는 공고 먼저, 그다음 최근 7일', () => {
    const now = new Date('2026-12-19T00:00:00Z');
    const it = (seq: string, posted: string): ShListItem => ({ seq, title: 't', department: null, posted });
    const items = [it('1', '2026-12-01'), it('2', '2026-12-15'), it('3', '2026-12-18'), it('4', '2026-12-10')];
    const picked = pickShForDetail(items, new Set(['2', '3', '4']), 10, now).map((i) => i.seq);
    expect(picked).toEqual(['1', '3', '2']);
    expect(pickShForDetail(items, new Set(), 2, now).map((i) => i.seq)).toEqual(['3', '2']);
  });
});

describe('쌍점 없는 청약신청 일정', () => {
  it('순위별 접수일을 모두 합치고, 결과 게시일을 접수일로 읽지 않는다', () => {
    const body = '<div class="detailTable">조회수</tr>■ 모집공고일 : 2026. 12. 21.(월) ■ 청약신청 일정 ( 인터넷 및 방문 ) ○ [1 순위 ] 2027. 1. 14.( 목 ) 10:00 ~ 2027. 1. 15.( 금 ) 17:00 ○ [2 순위 ] 2027. 1. 18.( 월 ) 10:00 ~ 17:00 ○ [3·4 순위 ] 2027. 1. 19.( 화 ) 10:00 ~ 17:00 ※ 순위별 청약접수 결과는 아래 일정으로 게시합니다 . - 1 순위 청약접수 결과 : 2027. 1. 18.( 월 ) 오전 9 시 이후 ■ 당첨자 발표 : 2027. 7. 16.( 금 ) 16:00 이후</div>이전글/다음글';
    const sub = parseShDetail(body).rounds.filter((r) => r.kind === 'subscription');
    expect(sub).toMatchObject([{ starts_at: '2027-01-14T10:00:00+09:00', ends_at: '2027-01-19T17:00:00+09:00' }]);
  });
});
