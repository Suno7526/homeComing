import { formatKstDateTime, formatWon, splitWon, splitWonRange } from './format';
import { ddayInfo, kstDay, openNoticesFilter, roundNote, timelineSteps, withPdfWinner } from './notice';

// 2026-12-20(일) 12:00 KST
const NOW = new Date('2026-12-20T03:00:00Z');
const kst = (s: string) => `${s}+09:00`;

describe('ddayInfo', () => {
  it('KST 자정 경계: UTC로는 전날이어도 KST 날짜로 센다', () => {
    expect(kstDay(new Date('2026-12-19T15:00:00Z'))).toBe(kstDay(new Date('2026-12-20T14:59:59Z')));
  });

  it.each([
    [kst('2026-12-20T23:59:59'), 'urgent', '오늘 마감', '오늘 마감이에요'],
    [kst('2026-12-21T17:00:00'), 'urgent', 'D-1', '내일 마감이에요'],
    [kst('2026-12-22T17:00:00'), 'urgent', 'D-2', '모레 마감이에요'],
    [kst('2026-12-23T17:00:00'), 'urgent', 'D-3', '3일 뒤 마감이에요'],
    [kst('2026-12-24T17:00:00'), 'open', '접수 중', '4일 뒤 마감이에요'],
  ])('접수 중, 마감 %s → %s %s', (endsAt, phase, label, hint) => {
    expect(ddayInfo({ startsAt: kst('2026-12-10T10:00:00'), endsAt }, NOW)).toMatchObject({ phase, label, hint });
  });

  it('시작 전: 시작일까지 D-day, 같은 날 늦은 시각이면 오늘 시작', () => {
    expect(ddayInfo({ startsAt: kst('2026-12-25T10:00:00'), endsAt: kst('2026-12-31T17:00:00') }, NOW)).toMatchObject({
      phase: 'upcoming',
      label: 'D-5 시작',
      days: 5,
    });
    expect(ddayInfo({ startsAt: kst('2026-12-20T18:00:00'), endsAt: null }, NOW)).toMatchObject({ phase: 'upcoming', label: '오늘 시작', hint: '오늘 접수를 시작해요' });
  });

  it('마감 뒤·마감일 모름·일정 미정', () => {
    expect(ddayInfo({ startsAt: null, endsAt: kst('2026-12-20T09:00:00') }, NOW).phase).toBe('closed');
    expect(ddayInfo({ startsAt: kst('2026-12-01T10:00:00'), endsAt: null }, NOW)).toMatchObject({ phase: 'open', days: null });
    expect(ddayInfo({ startsAt: null, endsAt: null }, NOW)).toMatchObject({ phase: 'unknown', label: '일정 미정' });
    expect(ddayInfo({ startsAt: 'not a date', endsAt: null }, NOW).phase).toBe('unknown');
  });
});

describe('timelineSteps', () => {
  const rounds = [
    { label: '당첨자 발표', startsAt: kst('2027-02-10T10:00:00'), endsAt: null },
    { label: '청약 접수', startsAt: kst('2026-12-15T10:00:00'), endsAt: kst('2026-12-22T17:00:00') },
    { label: '계약', startsAt: null, endsAt: null },
    { label: '공고', startsAt: kst('2026-12-05T00:00:00'), endsAt: null },
  ];

  it('시간순으로 놓고 진행 중인 단계를 current로', () => {
    expect(timelineSteps(rounds, NOW).map((s) => [s.label, s.state])).toEqual([
      ['공고', 'done'],
      ['청약 접수', 'current'],
      ['당첨자 발표', 'next'],
      ['계약', 'next'],
    ]);
  });

  it('진행 중인 단계가 없으면 다음 단계가 current', () => {
    const later = new Date('2026-12-28T03:00:00Z');
    expect(timelineSteps(rounds, later).map((s) => s.state)).toEqual(['done', 'done', 'current', 'next']);
  });

  it('모든 단계가 지났으면 current가 없다', () => {
    const past = [{ label: '접수', startsAt: kst('2026-12-01T10:00:00'), endsAt: kst('2026-12-02T17:00:00') }];
    expect(timelineSteps(past, NOW).map((s) => s.state)).toEqual(['done']);
  });
});

describe('withPdfWinner', () => {
  const sub = { id: 'a', kind: 'subscription' as const, label: null, starts_at: '2026-12-15T00:00:00+09:00', ends_at: '2026-12-18T23:59:59+09:00', sort_order: 0 };
  const contract = { id: 'b', kind: 'contract' as const, label: null, starts_at: '2027-01-04T00:00:00+09:00', ends_at: null, sort_order: 3 };

  it('발표 회차가 없으면 PDF 일시를 공통 회차로 붙인다', () => {
    expect(withPdfWinner([sub, contract], '2026-12-24T17:00:00+09:00')).toEqual([
      sub,
      contract,
      { id: 'pdf-winner', kind: 'winner', label: null, starts_at: '2026-12-24T17:00:00+09:00', ends_at: null, sort_order: 4 },
    ]);
  });

  it('날짜 없는 발표 회차만 안내 문구를 보여 준다', () => {
    const note = { ...contract, kind: 'winner' as const, starts_at: null, raw_text: '접수하고 2개월 안에 따로 알려줘요' };
    expect(roundNote(note)).toBe('접수하고 2개월 안에 따로 알려줘요');
    expect(roundNote({ ...note, starts_at: '2027-01-04T00:00:00+09:00' })).toBeNull();
    expect(roundNote({ ...sub, raw_text: '1순위' })).toBeNull();
  });

  it('수집한 발표 회차가 있거나 PDF 값이 없으면 그대로', () => {
    const winner = { ...contract, id: 'c', kind: 'winner' as const };
    expect(withPdfWinner([sub, winner], '2026-12-24T17:00:00+09:00')).toEqual([sub, winner]);
    expect(withPdfWinner([sub], null)).toEqual([sub]);
  });
});

describe('format', () => {
  it.each([
    [14_200_000, '1,420만 원'],
    [130_000, '13만 원'],
    [120_000_000, '1.2억 원'],
    [300_000_000, '3억 원'],
    [8_000, '8,000원'],
  ])('formatWon(%d) = %s', (won, text) => {
    expect(formatWon(won)).toBe(text);
  });

  it('splitWon은 숫자와 단위를 나눈다', () => {
    expect(splitWon(14_200_000)).toEqual({ value: '1,420', unit: '만 원' });
    expect(splitWon(8_000)).toEqual({ value: '8,000', unit: '원' });
  });

  it('KST 날짜·시각', () => {
    expect(formatKstDateTime(kst('2026-12-22T10:00:00'))).toBe('12월 22일 (화) 오전 10시');
    expect(formatKstDateTime(kst('2026-12-22T14:30:00'))).toBe('12월 22일 (화) 오후 2시 30분');
    expect(formatKstDateTime(kst('2026-12-22T00:00:00'))).toBe('12월 22일 (화)');
    expect(formatKstDateTime(kst('2026-12-22T12:00:00'), false)).toBe('12월 22일 (화)');
    // 먼 해의 날짜만 연도를 붙인다
    const now = new Date(kst('2026-12-22T09:00:00'));
    expect(formatKstDateTime(kst('2027-11-30T23:59:59'), false, now)).toBe('2027년 11월 30일 (화)');
    expect(formatKstDateTime(kst('2027-01-05T00:00:00'), true, now)).toBe('1월 5일 (화)');
  });
});

describe('splitWonRange', () => {
  it('최대가 없거나 같으면 하나만', () => {
    expect(splitWonRange(14_200_000, null)).toEqual({ value: '1,420', unit: '만 원' });
    expect(splitWonRange(14_200_000, 14_200_000)).toEqual({ value: '1,420', unit: '만 원' });
    expect(splitWonRange(14_200_000, 14_204_000)).toEqual({ value: '1,420', unit: '만 원' });
  });
  it('같은 단위면 숫자만 범위로', () => {
    expect(splitWonRange(52_352_000, 88_514_000)).toEqual({ value: '5,235~8,851', unit: '만 원' });
  });
  it('단위가 다르면 앞 단위를 숫자에 붙인다', () => {
    expect(splitWonRange(98_000_000, 120_000_000)).toEqual({ value: '9,800만~1.2', unit: '억 원' });
  });
});

describe('openNoticesFilter', () => {
  it('마감 안 지난 공고, 상시 모집, 게시 60일 안의 일정 미정만 남긴다 (KST 날짜 기준)', () => {
    expect(openNoticesFilter(NOW)).toBe(
      'subscription_ends_at.gte.2026-12-20T03:00:00.000Z,' +
        'and(subscription_ends_at.is.null,or(schedule_kind.neq.tbd,announce_date.gte.2026-10-21,and(announce_date.is.null,first_seen_at.gte.2026-10-21T03:00:00.000Z)))',
    );
  });
});
