import { ELYES_VIEW_URL, elyesRegion, isElyesRecruit, normalizeElyes, parseElyesList, parseElyesTitle, type ElyesItem } from './elyes.ts';
import { loadFixture } from './testing.ts';

const list = (name: string): ElyesItem[] => {
  const r = parseElyesList(loadFixture(name));
  if (!r.ok) throw new Error(r.error.message);
  return r.value.items;
};
const page1 = list('elyes-list-1');
const page3 = list('elyes-list-3');

describe('parseElyesList', () => {
  it('recruitList와 전체 쪽 수를 읽는다', () => {
    const r = parseElyesList(loadFixture('elyes-list-1'));
    expect(r.ok && r.value.items).toHaveLength(10);
    expect(r.ok && r.value.totalPages).toBe(25);
  });
  it('형식이 바뀌면 parse 오류', () => {
    expect(parseElyesList({ list: [] }).ok).toBe(false);
  });
});

describe('parseElyesTitle', () => {
  it.each([
    ['[어바니엘 천호] 공실세대 모집공고 (접수기간: 12/18~12/20)', '2026.12.18', '2026-12-18', null, '2026-12-20', null],
    ['[하단 롯데캐슬]재임대 모집공고(모집기간 : 26.11.05~26.11.08)---------마감', '2026.11.04', '2026-11-05', null, '2026-11-08', null],
    ['[하단 롯데캐슬]재임대 모집공고문(모집기간 : 2026.08.08~2026.08.10) → 마감되었습니다.', '2026.08.07', '2026-08-08', null, '2026-08-10', null],
    ["[독산역 롯데캐슬] 59타입 재임대 모집공고(접수일시: &#39;26. 12.18(금) 10시~15시)", '2026.12.11', '2026-12-18', '10:00', '2026-12-18', '15:00'],
    ["[용산원효루미니] 추가모집공고(접수일 &#39;26.12.15)--&gt;마감되었습니다.", '2026.12.10', '2026-12-15', null, '2026-12-15', null],
    ['[어바니엘 염창] 공실세대 모집공고 (접수기간: 9/4 ~ 9/6)', '2026.09.03', '2026-09-04', null, '2026-09-06', null],
    ['[어바니엘 X] 공실세대 모집공고 (접수기간: 12/30~1/3)', '2026.12.29', '2026-12-30', null, '2027-01-03', null],
    ['[어바니엘 X] 공실세대 모집공고 (접수기간: 1/2~1/4)', '2026.12.30', '2027-01-02', null, '2027-01-04', null],
  ])('%s', (title, posted, s, st, e, et) => {
    const t = parseElyesTitle(title, posted.replace(/\./g, '-'));
    expect(t.start).toEqual({ date: s, time: st });
    expect(t.end).toEqual({ date: e, time: et });
  });

  it('단지 이름, 마감 꼬리, 공고일', () => {
    const t = parseElyesTitle("[어바니엘 충정로] 공실세대 모집공고 (공고일:&#39;26.12.17)", '2026-12-17');
    expect(t).toMatchObject({ complex: '어바니엘 충정로', closed: false, announce: '2026-12-17', start: null });
    expect(t.title).toBe("[어바니엘 충정로] 공실세대 모집공고 (공고일:'26.12.17)");
    const c = parseElyesTitle('[한강 롯데캐슬 22단지]재임대 모집공고 안내(접수기간:26.10.03~26.10.11)_마감되었습니다,', '2026-10-02');
    expect(c.closed).toBe(true);
    expect(c.title).toBe('[한강 롯데캐슬 22단지]재임대 모집공고 안내(접수기간:26.10.03~26.10.11)');
  });

  it('"접수 현황" 글은 공고가 아니다', () => {
    expect(isElyesRecruit('[독산역 롯데캐슬]2026.12.11 재임대 모집공고 접수 현황')).toBe(false);
    expect(isElyesRecruit('[문래 롯데캐슬] 재임대 모집공고(공고일 26.12.04)')).toBe(true);
  });

  it('주소를 아는 단지만 지역을 붙인다', () => {
    expect(elyesRegion('독산역 롯데캐슬')).toEqual({ sido: '서울특별시', sigungu: '금천구' });
    expect(elyesRegion('사송 롯데캐슬')).toEqual({ sido: '경상남도', sigungu: '양산시' });
    expect(elyesRegion('어바니엘 한강')).toEqual({ sido: null, sigungu: null });
  });
});

describe('normalizeElyes', () => {
  const notices = normalizeElyes([...page1, ...page3]);
  const byId = (id: string) => notices.find((n) => n.source_notice_id === id)!;

  it('모집 글만, 글 번호를 id로, 원문 링크', () => {
    expect(notices.every((n) => !/현황/.test(n.title))).toBe(true);
    const n = byId('23788');
    expect(n).toMatchObject({ source: 'elyes', category: 'rent', supply_type: '민간임대 공실세대', agency_name: '롯데 엘리스', region_sigungu: '강동구' });
    expect(n.detail_url).toBe(`${ELYES_VIEW_URL}${encodeURIComponent(page1[0]!.nt_idx)}`);
    expect(n.rounds[0]).toMatchObject({ kind: 'subscription', starts_at: '2026-12-18T00:00:00+09:00', ends_at: '2026-12-20T23:59:59+09:00' });
    expect(n.schedule_kind).toBe('fixed');
  });

  it('접수 기간 없는 글: 같은 단지 새 글이 있으면 그 전날까지, 없으면 열린 채', () => {
    // 충정로 12/11 글 → 12/17 새 글 → 12/16에 끝
    expect(byId('23763').rounds[0]).toMatchObject({ starts_at: '2026-12-11T00:00:00+09:00', ends_at: '2026-12-16T23:59:59+09:00' });
    expect(byId('23781').rounds[0]).toMatchObject({ starts_at: '2026-12-17T00:00:00+09:00', ends_at: null });
    expect(byId('23781').schedule_kind).toBe('tbd');
  });

  it('같은 단지의 "접수 현황" 글이 올라오면 그 전날 끝난 것으로 본다', () => {
    // 문래 12/04 모집 → 12/07 접수 현황 (실제 2쪽 글)
    const row = (nt_idx2: string, nt_title: string, row_input_date: string): ElyesItem => ({ nt_idx2, nt_idx: `x${nt_idx2}`, nt_title, row_input_date });
    const [n] = normalizeElyes([
      row('23741', '[문래 롯데캐슬] &#39;26.12.04 재임대 모집공고 접수 현황', '2026.12.07'),
      row('23738', '[문래 롯데캐슬] 재임대 모집공고(공고일 26.12.04) ', '2026.12.04'),
    ]);
    expect(n!.rounds[0]).toMatchObject({ starts_at: '2026-12-04T00:00:00+09:00', ends_at: '2026-12-06T23:59:59+09:00' });
  });

  it('가운데 적힌 "접수 마감"도 마감', () => {
    const t = parseElyesTitle('[신동탄 롯데캐슬] 공실세대 임대차계약신청 안내((접수 마감.추후 재모집 공고 예정 없음.)', '2026-06-05');
    expect(t.closed).toBe(true);
  });

  it('보증금·월세는 원문(이미지)에만 있어 비운다', () => {
    expect(notices.every((n) => n.price_deposit_min === null && n.house_types.length === 0)).toBe(true);
  });
});
