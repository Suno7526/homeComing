import { calendarEvents, monthGrid, monthRange, type CalendarRound } from './calendar';

const round = (p: Partial<CalendarRound>): CalendarRound => ({
  notice_id: 'n1',
  title: '행복주택',
  agency: 'LH',
  kind: 'subscription',
  label: null,
  types: ['happy'],
  starts_at: '2027-01-05T01:00:00Z',
  ends_at: '2027-01-07T09:00:00Z',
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
  it('청약 접수는 시작일과 마감일에 하나씩', () => {
    const ev = calendarEvents([round({})], 2027, 1);
    expect(ev.get(5)?.map((e) => [e.name, e.tone])).toEqual([['청약 접수 시작', 'open']]);
    expect(ev.get(7)?.map((e) => [e.name, e.tone])).toEqual([['청약 접수 마감', 'urgent']]);
  });
  it('하루짜리 접수와 다른 일정은 시작일에만', () => {
    const ev = calendarEvents(
      [round({ ends_at: '2027-01-05T09:00:00Z' }), round({ kind: 'winner', starts_at: '2027-01-20T01:00:00Z', ends_at: null })],
      2027,
      1,
    );
    expect(ev.get(5)?.map((e) => e.name)).toEqual(['청약 접수']);
    expect(ev.get(20)?.map((e) => [e.name, e.tone])).toEqual([['당첨자 발표', 'upcoming']]);
  });
  it('신청 대상마다 되풀이되는 같은 날 일정은 공고마다 하나로', () => {
    const day = { starts_at: '2027-01-04T01:00:00Z', ends_at: '2027-01-04T08:00:00Z' };
    const names = (list: CalendarRound[]) => calendarEvents(list, 2027, 1).get(4)?.map((e) => e.name);
    expect(names(['1회차', '2회차', '3회차'].map((label) => round({ ...day, label })))).toEqual(['청약 접수']);
    expect(names(['A단지', 'B단지', 'C단지'].map((label) => round({ ...day, label })))).toEqual(['청약 접수 · A단지 외 2']);
    // 다른 공고는 합치지 않는다
    expect(names([round(day), round({ ...day, notice_id: 'n2' })])).toHaveLength(2);
  });
  it('하루 목록은 마감, 시작, 나머지 순', () => {
    const at = '2027-01-07T00:00:00Z';
    const ev = calendarEvents([round({ kind: 'contract', starts_at: at, ends_at: null }), round({ notice_id: 'n2', starts_at: at, ends_at: '2027-01-09T09:00:00Z' }), round({ notice_id: 'n3' })], 2027, 1);
    expect(ev.get(7)?.map((e) => e.tone)).toEqual(['urgent', 'open', 'upcoming']);
  });
  it('KST 날짜로 나누고 다른 달은 뺀다', () => {
    // UTC 12-31 16:00 = KST 01-01 01:00
    const ev = calendarEvents([round({ starts_at: '2026-12-31T16:00:00Z', ends_at: '2027-02-01T09:00:00Z' })], 2027, 1);
    expect([...ev.keys()]).toEqual([1]);
  });
});
