import {
  parseDate,
  kstStart,
  kstEnd,
  parseDateTimeRange,
  parseAmount,
  parseNumber,
  parseRegion,
  cleanText,
  inferSchedule,
} from './parse.ts';

describe('parseDate', () => {
  it.each([
    ['20270111', '2027-01-11'],
    ['2026.09.30', '2026-09-30'],
    ['2026-12-19', '2026-12-19'],
    [' 2026.01.02 ', '2026-01-02'],
  ])('%s → %s', (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it.each(['', '20260230', '2026.13.01', '공고문 참조', '2026', '9999.12.31', null, undefined])('잘못된 값 %p → null', (input) => {
    expect(parseDate(input)).toBeNull();
  });
});

describe('KST 시각', () => {
  it('시작은 그날 00:00, 끝은 23:59:59 (KST)', () => {
    expect(kstStart('2027-01-11')).toBe('2027-01-11T00:00:00+09:00');
    expect(kstEnd('2027-01-22')).toBe('2027-01-22T23:59:59+09:00');
  });
  it('시각이 있으면 그 시각을 쓴다', () => {
    expect(kstStart('2026-09-30', '10:00')).toBe('2026-09-30T10:00:00+09:00');
    expect(kstEnd('2026-09-30', '16:10')).toBe('2026-09-30T16:10:00+09:00');
  });
  it('null 날짜는 null', () => {
    expect(kstStart(null)).toBeNull();
    expect(kstEnd(null)).toBeNull();
  });
});

describe('parseDateTimeRange (LH ACP_DTTM)', () => {
  it('날짜·시각 범위를 읽는다', () => {
    expect(parseDateTimeRange('2026.09.30 10:00 ~ 2026.09.30 16:10')).toEqual({
      start: { date: '2026-09-30', time: '10:00' },
      end: { date: '2026-09-30', time: '16:10' },
    });
  });
  it('시각이 없어도 읽는다', () => {
    expect(parseDateTimeRange('2026.10.01 ~ 2026.10.05')).toEqual({
      start: { date: '2026-10-01', time: null },
      end: { date: '2026-10-05', time: null },
    });
  });
  it('형식이 다르면 null', () => {
    expect(parseDateTimeRange('추후 안내')).toBeNull();
    expect(parseDateTimeRange('')).toBeNull();
  });
});

describe('parseAmount', () => {
  it('숫자는 그대로', () => {
    expect(parseAmount(2520000)).toEqual({ value: 2520000, note: null });
    expect(parseAmount(0)).toEqual({ value: 0, note: null });
  });
  it('쉼표·원 단위를 걷어낸다', () => {
    expect(parseAmount('1,234,000')).toEqual({ value: 1234000, note: null });
    expect(parseAmount('50,160원')).toEqual({ value: 50160, note: null });
  });
  it('숫자가 아니면 note로 남긴다', () => {
    expect(parseAmount('공고문 참조')).toEqual({ value: null, note: '공고문 참조' });
  });
  it('빈 값은 둘 다 null', () => {
    expect(parseAmount('')).toEqual({ value: null, note: null });
    expect(parseAmount(undefined)).toEqual({ value: null, note: null });
    expect(parseAmount(-5)).toEqual({ value: null, note: null });
  });
});

describe('parseNumber', () => {
  it('정수·소수·범위의 첫 값', () => {
    expect(parseNumber('390')).toBe(390);
    expect(parseNumber('65.4298')).toBe(65.4298);
    expect(parseNumber('49.86~59.92')).toBe(49.86);
    expect(parseNumber(250)).toBe(250);
  });
  it('빈 값·문자는 null', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('미정')).toBeNull();
    expect(parseNumber(null)).toBeNull();
  });
});

describe('parseRegion', () => {
  it.each([
    ['경기도 의정부시 효자로 38(민락동,송산주공아파트)', '경기도', '의정부시'],
    ['경기도 수원시 권선구 당수동 484', '경기도', '수원시 권선구'],
    ['전북특별자치도 정읍시 수성2로 13-12 ', '전북특별자치도', '정읍시'],
    ['서울특별시 강남구 개포로 1', '서울특별시', '강남구'],
    ['경상북도 칠곡군 왜관읍', '경상북도', '칠곡군'],
    ['세종특별자치시 한누리대로 2130', '세종특별자치시', null],
  ])('%s', (address, sido, sigungu) => {
    expect(parseRegion(address)).toEqual({ sido, sigungu });
  });
  it('빈 주소', () => {
    expect(parseRegion('')).toEqual({ sido: null, sigungu: null });
  });
});

describe('cleanText', () => {
  it('앞뒤 공백 제거, 빈 문자열은 null', () => {
    expect(cleanText('  군산금광 ')).toBe('군산금광');
    expect(cleanText('   ')).toBeNull();
    expect(cleanText(12)).toBe('12');
    expect(cleanText(undefined)).toBeNull();
  });
});

describe('inferSchedule', () => {
  it('접수일이 있으면 fixed', () => {
    expect(inferSchedule('정읍수성1 영구임대주택 모집공고', true)).toEqual({ kind: 'fixed', earlyClose: false });
  });
  it('접수일이 없으면 tbd', () => {
    expect(inferSchedule('행복주택 모집공고', false)).toEqual({ kind: 'tbd', earlyClose: false });
  });
  it('상시·수시 모집은 rolling', () => {
    expect(inferSchedule('2026년 군산금광 행복주택 예비입주자 수시모집 공고', true).kind).toBe('rolling');
    expect(inferSchedule('매입임대 상시모집', true).kind).toBe('rolling');
  });
  it('선착순·소진 시 마감은 조기 마감 가능', () => {
    expect(inferSchedule('잔여세대 선착순 계약', true)).toEqual({ kind: 'rolling', earlyClose: true });
    expect(inferSchedule('예비입주자 모집 (소진 시까지)', true)).toEqual({ kind: 'until_notice', earlyClose: true });
  });
});
