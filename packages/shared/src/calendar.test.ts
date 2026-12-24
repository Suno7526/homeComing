import { calendarEvents, dedupeCalendar, monthGrid, monthRange, type CalendarNotice } from './calendar';

const notice = (p: Partial<CalendarNotice>): CalendarNotice => ({
  id: 'n1',
  title: '행복주택',
  agency: 'LH',
  types: ['happy'],
  starts_at: '2027-01-05T01:00:00Z',
  ends_at: '2027-01-07T09:00:00Z',
  announce_date: '2026-12-20',
  ...p,
});

describe('일정 캘린더', () => {
  it('달력 칸은 일요일부터, 빈칸은 null', () => {
    const g = monthGrid(2027, 1); // 2027-01-01은 금요일
    expect(g[0]).toEqual([null, null, null, null, null, 1, 2]);
    expect(g.flat().filter((x) => x !== null)).toHaveLength(31);
    expect(g.every((w) => w.length === 7)).toBe(true);
  });
  it('조회 범위는 KST 달의 시작~다음 달 시작', () => {
    expect(monthRange(2027, 1)).toEqual({ from: '2026-12-31T15:00:00.000Z', to: '2027-01-31T15:00:00.000Z' });
  });
  it('공고마다 접수 시작일과 마감일에 하나씩', () => {
    const ev = calendarEvents([notice({})], 2027, 1);
    expect([...ev].map(([d, l]) => [d, l.map((e) => e.tone)])).toEqual([
      [5, ['open']],
      [7, ['urgent']],
    ]);
  });
  it('하루짜리 접수는 마감 하나로', () => {
    const ev = calendarEvents([notice({ ends_at: '2027-01-05T09:00:00Z' })], 2027, 1);
    expect(ev.get(5)).toMatchObject([{ tone: 'urgent', oneDay: true }]);
    expect(ev.size).toBe(1);
  });
  it('마감이나 시작을 모르면 아는 쪽만', () => {
    expect([...calendarEvents([notice({ ends_at: null })], 2027, 1).keys()]).toEqual([5]);
    expect([...calendarEvents([notice({ starts_at: null })], 2027, 1).keys()]).toEqual([7]);
  });
  it('다시 올라온 정정공고는 최신 것 하나만', () => {
    const list = [
      notice({ id: 'a', title: '[정정공고]양산시 국민임대주택', announce_date: '2026-11-16' }),
      notice({ id: 'b', title: '[정정공고][정정공고]양산시  국민임대주택', announce_date: '2026-11-30' }),
      notice({ id: 'c', title: '양산시 국민임대주택', announce_date: null }),
    ];
    expect(dedupeCalendar(list).map((n) => n.id)).toEqual(['b']);
  });
  it('이름이나 기간, 기관이 다르면 합치지 않는다', () => {
    const list = [
      notice({ title: '[경남]신혼 매입임대Ⅰ' }),
      notice({ title: '[경남]신혼 매입임대Ⅱ(전세형)' }),
      notice({ title: '[부산]신혼 매입임대Ⅰ' }),
      notice({ title: '[경남]신혼 매입임대Ⅰ', ends_at: '2027-01-08T09:00:00Z' }),
      notice({ title: '[경남]신혼 매입임대Ⅰ', agency: 'SH' }),
    ];
    expect(dedupeCalendar(list)).toHaveLength(5);
  });
  it('하루 목록은 마감, 시작 순', () => {
    const ev = calendarEvents([notice({ id: 'n2', title: '다른 집', starts_at: '2027-01-07T00:00:00Z', ends_at: '2027-01-09T09:00:00Z' }), notice({})], 2027, 1);
    expect(ev.get(7)?.map((e) => [e.noticeId, e.tone])).toEqual([
      ['n1', 'urgent'],
      ['n2', 'open'],
    ]);
  });
  it('KST 날짜로 나누고 다른 달은 뺀다', () => {
    // UTC 12-31 16:00 = KST 01-01 01:00
    const ev = calendarEvents([notice({ starts_at: '2026-12-31T16:00:00Z', ends_at: '2027-02-01T09:00:00Z' })], 2027, 1);
    expect([...ev.keys()]).toEqual([1]);
  });
});
