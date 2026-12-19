import { bulletFields, guFromCode, htmlText, normalizeSoco, parseSocoList, parseSocoRange, socoRounds, socoUnits } from './soco.ts';
import { loadFixture } from './testing.ts';

const list = loadFixture('soco-list');

describe('parseSocoRange', () => {
  it('하루짜리 시각 범위', () => {
    expect(parseSocoRange('‘26. 12. 21. (월) 10:00 ~ 23:00')).toEqual({
      start: { date: '2026-12-21', time: '10:00' },
      end: { date: '2026-12-21', time: '23:00' },
    });
  });
  it('연도 없는 끝 날짜', () => {
    expect(parseSocoRange('‘26. 12. 21. (월) 00:00 ~ 12. 22. (화) 23:00')).toEqual({
      start: { date: '2026-12-21', time: '00:00' },
      end: { date: '2026-12-22', time: '23:00' },
    });
  });
  it('해를 넘기는 두 자리 연도', () => {
    expect(parseSocoRange('‘26. 12. 28. (월) ~ 27. 01. 04. (월) 10:00 ~ 16:00')).toEqual({
      start: { date: '2026-12-28', time: '10:00' },
      end: { date: '2027-01-04', time: '16:00' },
    });
  });
  it('연도 없는 끝이 시작보다 앞이면 다음 해', () => {
    expect(parseSocoRange('2026. 12. 30. ~ 01. 02.')?.end).toEqual({ date: '2027-01-02', time: null });
  });
  it('마감만 있는 일정', () => {
    expect(parseSocoRange('~ ‘26. 12. 27. (일) 23:00')).toEqual({ start: null, end: { date: '2026-12-27', time: '23:00' } });
  });
  it('끝 연도를 잘못 적으면 시작 연도로 고친다', () => {
    expect(parseSocoRange('2026. 11. 30.(월) ~ 2025. 12. 04.(금)')).toEqual({
      start: { date: '2026-11-30', time: null },
      end: { date: '2026-12-04', time: null },
    });
    expect(parseSocoRange('2026.12.28. ~ 2026.01.04.')?.end?.date).toBe('2027-01-04');
  });
  it('네 자리 연도와 하루짜리', () => {
    expect(parseSocoRange('2026. 08. 11. (화) 10:00 ~ 2026. 08. 13.')).toEqual({
      start: { date: '2026-08-11', time: '10:00' },
      end: { date: '2026-08-13', time: null },
    });
    expect(parseSocoRange('‘26. 12. 22. (화) 16:00')).toEqual({ start: { date: '2026-12-22', time: '16:00' }, end: null });
  });
  it('날짜가 아니면 null', () => {
    expect(parseSocoRange('추후 공지')).toBeNull();
    expect(parseSocoRange('‘26. 13. 40.')).toBeNull();
  });
});

describe('본문 읽기', () => {
  const text = htmlText(
    '<p>[단지개요]</p><p>■단지명&nbsp;: 상봉동양엔파트</p><p>■주택위치 : 서울특별시 중랑구 망우로 266 (7호선 상봉역)</p>' +
      '<p>■공급호수 : 총 299세대 중 금회 추가모집 공공지원민간임대 5세대</p><p>[공급일정]</p>' +
      '<p>■청약신청 : &lsquo;26. 12. 21. (월) 10:00 ~ 23:00</p><p>■서류심사 대상자 발표 : ‘26. 12. 22. (화) 16:00</p>' +
      '<p>■계약체결 및 원본서류제출 : ‘26. 12. 28. (월) ~ 27. 01. 04. (월) 10:00 ~ 16:00</p>',
  );

  it('HTML을 평문으로', () => {
    expect(text).toContain('■단지명 : 상봉동양엔파트');
    expect(text).toContain('‘26. 12. 21.');
  });
  it('■ 항목을 라벨·값으로', () => {
    const f = bulletFields(text);
    expect(f.find((x) => x.label === '주택위치')?.value).toBe('서울특별시 중랑구 망우로 266 (7호선 상봉역)');
    expect(f.find((x) => x.label === '공급호수')?.value).not.toContain('[공급일정]');
  });
  it('금회 세대수만 읽는다', () => {
    expect(socoUnits(text)).toBe(5);
    expect(socoUnits('■공급호수 : 총 299세대')).toBeNull();
  });
  it('접수·서류 발표·계약 회차', () => {
    const rounds = socoRounds(bulletFields(text), '2026-12-21');
    expect(rounds.map((r) => [r.kind, r.starts_at, r.ends_at])).toEqual([
      ['subscription', '2026-12-21T10:00:00+09:00', '2026-12-21T23:00:00+09:00'],
      ['document_target_announce', '2026-12-22T16:00:00+09:00', null],
      ['contract', '2026-12-28T10:00:00+09:00', '2027-01-04T16:00:00+09:00'],
    ]);
  });
  it('본문에 일정이 없으면 목록 청약신청일로 접수 시작만 채운다', () => {
    expect(socoRounds([], '2026-12-21')).toEqual([
      { kind: 'subscription', label: null, starts_at: '2026-12-21T00:00:00+09:00', ends_at: null, raw_text: '목록 청약신청일', sort_order: 0 },
    ]);
    expect(socoRounds([], null)).toEqual([]);
  });
  it('gubunCd는 가나다순 자치구', () => {
    expect(guFromCode('01')).toBe('강남구');
    expect(guFromCode('25')).toBe('중랑구');
    expect(guFromCode('26')).toBeNull();
  });
});

describe('normalizeSoco (실제 목록 1쪽)', () => {
  const parsed = parseSocoList(list);
  if (!parsed.ok) throw new Error('fixture');
  const notices = normalizeSoco(parsed.value.items);

  it('10건, 쪽 수 60', () => {
    expect(parsed.value.items).toHaveLength(10);
    expect(parsed.value.totalPages).toBe(60);
    expect(notices).toHaveLength(10);
  });
  it('첫 공고의 필드', () => {
    expect(notices[0]).toMatchObject({
      source: 'seoul_youth',
      source_notice_id: '6945',
      title: '[민간임대] 상봉역 상봉동양엔파트 추가모집공고',
      agency_name: '김대용',
      category: 'rent',
      supply_type: '민간임대 추가모집',
      house_type: '청년안심주택',
      announce_date: '2026-12-17',
      region_sido: '서울특별시',
      region_sigungu: '중랑구',
      supply_count_total: 5,
      schedule_kind: 'fixed',
      detail_url: 'https://soco.seoul.go.kr/youth/bbs/BMSR00015/view.do?menuNo=400008&boardId=6945',
      providers: ['soco'],
    });
    expect(notices[0]?.units[0]?.complex_name).toBe('상봉동양엔파트');
    expect(notices[0]?.rounds[0]).toMatchObject({ kind: 'subscription', starts_at: '2026-12-21T10:00:00+09:00', ends_at: '2026-12-21T23:00:00+09:00' });
  });
  it('모든 공고에 접수 시작일이 있다', () => {
    expect(notices.every((n) => n.rounds.some((r) => r.kind === 'subscription' && r.starts_at))).toBe(true);
  });
  it('본문은 저장하지 않는다', () => {
    const raw = notices[0]?.raw.soco as Record<string, unknown>;
    expect(raw.content).toBeUndefined();
    expect(raw.boardId).toBe(6945);
  });
  it('응답 형식이 바뀌면 parse 오류', () => {
    const r = parseSocoList({ foo: 1 });
    expect(!r.ok && r.error.code).toBe('parse');
  });
});
