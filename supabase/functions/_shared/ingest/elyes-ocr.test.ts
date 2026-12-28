import { elyesImagePaths, elyesScheduleCells, parseElyesOcr, parseElyesPeriod, parseElyesUnits, parseElyesWinner, parseOcrTsv, type OcrWord } from './elyes-ocr.ts';

describe('elyesImagePaths', () => {
  it('본문 이미지 경로를 차례로 뽑고 &amp;를 푼다', () => {
    const html = '<img src="/images/logo.png"><img alt="" src="/getFile/a?x=1&amp;y=2"><img src="/getFile/b">';
    expect(elyesImagePaths(html)).toEqual(['/getFile/a?x=1&y=2', '/getFile/b']);
  });

  it('본문 이미지가 없으면 오류 (사이트 점검 안내 화면을 "읽었음"으로 적지 않게)', () => {
    expect(() => elyesImagePaths('<html><body>시스템 점검 중입니다</body></html>')).toThrow('본문 이미지가 없다');
  });
});

// OCR 결과를 본뜬 짧은 합성 글자 (실제 OCR 글자는 저장하지 않는다)
const one = [
  '를 임대조건 (1세대)',
  '(단위 : 원)',
  '타입             보증금            월 임대료           세대수              비고',
  '16                         36,500,000                  382,000               1',
  '~보풍금 전환 불가능 합니다.',
  '■ 계약신청 안내',
  '신청기간                              신청방법                             당첨자 발표            계약체결기간',
  '엘리스 훌페이지(\\\\.61468.60.1)',
  '2026.12.21(월)                                                                2026.12.22(화)          2026.12.23(수)',
  '09시 ~ 18시까지       > 단지정보 > 공등주랙 or 오피스텔/청년주택           오전 10시           ~ 2026.12.28(월)',
].join('\n');

describe('parseElyesUnits', () => {
  it('한 줄 표: 타입·보증금·월세·세대수', () => {
    expect(parseElyesUnits(one)).toEqual([{ name: '16', deposit: 36_500_000, rentMin: 382_000, rentMax: 382_000, households: 1 }]);
  });

  it('여러 줄 표, OCR 잡음("-", "|", "보중금"), 공급 구분 칸', () => {
    const text = [
      '-          타입          -          보중금         -        월 임대료                 세대수          -           비고',
      '33 121,060,000      :         565,000         |             1             ：         특별공급',
      '33            | 135,330,000         631,000         |             1         일반공급',
      '-            43A            |       173,440,000      |         809,000         |             1                       일반공급',
      '※ 타입별 동·호수는 당첨자에 한하여 공개',
      '50A  200,000,000  900,000  2',
    ].join('\n');
    expect(parseElyesUnits(text)).toEqual([
      { name: '33', deposit: 121_060_000, rentMin: 565_000, rentMax: 565_000, households: 1 },
      { name: '33', deposit: 135_330_000, rentMin: 631_000, rentMax: 631_000, households: 1 },
      { name: '43A', deposit: 173_440_000, rentMin: 809_000, rentMax: 809_000, households: 1 },
    ]);
  });

  it('월세 범위, 세대수 칸이 없는 표(층·용도·방향 칸)', () => {
    expect(parseElyesUnits('El 입    보증금     월 임대료     세대수   비고\n59B   220,000,000   576,000~623,000   3')).toEqual([
      { name: '59B', deposit: 220_000_000, rentMin: 576_000, rentMax: 623_000, households: 3 },
    ]);
    expect(parseElyesUnits('타입  충  용도  방향  보증금  월 임대료  비고\n22A  7  도생  남동  15,000,000  644,000 필독')).toEqual([
      { name: '22A', deposit: 15_000_000, rentMin: 644_000, rentMax: 644_000, households: null },
    ]);
  });

  it('"만" 단위 보증금, 세대수 칸이 보증금 앞, 글자 타입, 잘못 읽은 타입은 null', () => {
    const text = [
      'Eg 전용면적 €       세대수             보증금                     월 임대료                    비고',
      '6       15.38ㅠ 4,12,15       3                1,000만               702,000 ~ 723,000         여성만 입주가능',
      'B       15.38m 4,17         2                1.500만               705,000 ~ 718,000         여성만 입주가능',
      '* 보증금 조정 불가',
    ].join('\n');
    expect(parseElyesUnits(text)).toEqual([
      { name: null, deposit: 10_000_000, rentMin: 702_000, rentMax: 723_000, households: 3 },
      { name: 'B', deposit: 15_000_000, rentMin: 705_000, rentMax: 718_000, households: 2 },
    ]);
    expect(parseElyesUnits('타입   보중금   월 임대료   충수   방향\nAWS   10,000,000   706,000   14   남향\nA   10,000,000   625,000   9   남향')).toEqual([
      { name: null, deposit: 10_000_000, rentMin: 706_000, rentMax: 706_000, households: null },
      { name: 'A', deposit: 10_000_000, rentMin: 625_000, rentMax: 625_000, households: null },
    ]);
  });

  it('B를 8로 읽은 "438"은 "43B", 그 밖의 큰 세 자리는 null, 114처럼 있을 법한 타입은 그대로', () => {
    expect(parseElyesUnits('타입 보증금 월 임대료 세대수\n438 184,800,000 852,000 1\n114 300,000,000 900,000 1\n512 100,000,000 500,000 1').map((r) => r.name)).toEqual(['43B', '114', null]);
  });

  it('표가 없거나 월세가 보증금보다 크면(잘못 읽음) 버린다', () => {
    expect(parseElyesUnits('공지사항\n아무 표도 없음')).toEqual([]);
    expect(parseElyesUnits('타입 보증금 월 임대료\n16 1,500,000 2,000,000')).toEqual([]);
  });
});

describe('parseElyesPeriod', () => {
  it('하루짜리: 첫 칸의 날짜 + 다음 줄 "09시 ~ 18시" (옆 칸 발표·계약 날짜는 쓰지 않는다)', () => {
    expect(parseElyesPeriod(one, '2026-12-17')).toEqual({ startsAt: '2026-12-21T09:00:00+09:00', endsAt: '2026-12-21T18:00:00+09:00' });
  });

  it('"[10~15시]" 시각', () => {
    const text = '신청기간   신청방법   당첨자 발표   계약체결\n2026.12.18(금)   엘리스   2026.12.18(금)   2026.12.21(월)~22(화)\n[10~15시]   >» 단지정보   [16시_개별통보]';
    expect(parseElyesPeriod(text)).toEqual({ startsAt: '2026-12-18T10:00:00+09:00', endsAt: '2026-12-18T15:00:00+09:00' });
  });

  it('여러 날: 시작 줄의 시각과 다음 줄 "~ 날짜 시각"', () => {
    const text = '신청기간    신청방법    당첨자 발표    계약체결\nms 홀페이지    |\n2026.12.18(큼) 18:00  (www.elyes.co.kr    2026.12.21(월)\n~ 2026.12.20(일) 18:00 > 단지정보   2026.12.21(월) 10:00   ~ 2026.12.24(목)';
    expect(parseElyesPeriod(text)).toEqual({ startsAt: '2026-12-18T18:00:00+09:00', endsAt: '2026-12-20T18:00:00+09:00' });
  });

  it('두 자리 연도 "26.12.18(금) 18시 / ~ 26.12.20(일) 18시"', () => {
    const text = '신청기간    신청방법    당첨자 발표    계약체결기간\n26.12.18(금) 18시 엘리스 홈페이지    26.12.21(월) 10시\n~ 26.12.20(일) 18시 > 단지정보    ~ 26.12.24(목) 17시';
    expect(parseElyesPeriod(text, '2026-12-18')).toEqual({ startsAt: '2026-12-18T18:00:00+09:00', endsAt: '2026-12-20T18:00:00+09:00' });
  });

  it('같은 줄 "~ 12.20", 시각 없음 → 마감일 끝', () => {
    expect(parseElyesPeriod('접수기간\n2026.12.18(금) ~ 12.20(일)  홈페이지')).toEqual({
      startsAt: '2026-12-18T00:00:00+09:00',
      endsAt: '2026-12-20T23:59:59+09:00',
    });
  });

  it('머리줄이 없거나 날짜가 첫 칸이 아니거나 게시일에서 멀면 null', () => {
    expect(parseElyesPeriod('2026.12.18(금) 접수')).toBeNull();
    expect(parseElyesPeriod('신청기간    신청방법\n엘리스 홈페이지에서 신청          2026.12.22(화)')).toBeNull();
    expect(parseElyesPeriod('신청기간\n2025.12.18(금)\n09시 ~ 18시', '2026-12-17')).toBeNull();
  });
});

describe('parseElyesOcr', () => {
  it('표와 기간을 함께', () => {
    expect(parseElyesOcr(one, '2026-12-17')).toMatchObject({ units: [{ name: '16' }], startsAt: '2026-12-21T09:00:00+09:00' });
    expect(parseElyesOcr('글자 없음')).toEqual({ units: [], startsAt: null, endsAt: null, winnerAt: null });
  });
});

describe('칸별 읽기 (낱말 좌표)', () => {
  // 발표 칸이 신청기간 두 줄 사이 가운데에 있는 표 (좌표만 본뜬 합성 값)
  const w = (text: string, x: number, y: number, width: number): OcrWord => ({ text, x, y, w: width, h: 45 });
  const head = [w('신청', 453, 1000, 130), w('기간', 588, 1000, 109), w('신청', 1389, 1000, 114), w('방법', 1515, 1000, 110), w('당첨자', 2286, 1000, 178), w('발표', 2490, 1000, 118), w('계약', 2950, 1000, 116), w('체결', 3085, 1000, 101)];
  const table = [
    ...head,
    w('26.12.07(', 404, 1168, 329), w('월)', 671, 1166, 60), w('엘리스', 930, 1169, 154), w('2026.12.08(화)', 2840, 1168, 398),
    w('26.12.07(', 2210, 1201, 329), w('월)', 2481, 1200, 60), w('14', 2568, 1202, 60), w('시', 2632, 1198, 49),
    w('09', 429, 1235, 60), w('시', 504, 1232, 47), w('~', 565, 1240, 27), w('12', 621, 1235, 50), w('시', 680, 1232, 51), w('2026.12.10(목)', 2867, 1234, 395),
  ];

  it('신청기간과 발표 칸을 나누고, 옆 계약 칸 날짜는 섞지 않는다', () => {
    expect(elyesScheduleCells(table)).toEqual({ period: ['26.12.07(월)', '09시~12시'], winner: ['26.12.07(월)14시'] });
    expect(parseElyesOcr('줄 단위로는 못 읽음', '2026-12-04', table)).toMatchObject({
      startsAt: '2026-12-07T09:00:00+09:00',
      endsAt: '2026-12-07T12:00:00+09:00',
      winnerAt: '2026-12-07T14:00:00+09:00',
    });
    expect(elyesScheduleCells([w('당첨자', 100, 10, 178), w('발표', 300, 10, 118)])).toBeNull();
  });

  it('둘째 줄 날짜는 "~"를 놓쳐도 마감일', () => {
    const cells = [...head, w('2026.12.18(금)', 404, 1160, 329), w('2026.12.20(일)18:00', 404, 1230, 329), w('2026.12.21(월)', 2210, 1200, 329)];
    expect(parseElyesOcr('', null, cells)).toMatchObject({ endsAt: '2026-12-20T18:00:00+09:00', winnerAt: '2026-12-21T00:00:00+09:00' });
  });

  it('발표 시각: 다음 줄 "오전 10시"·"[16시_개별통보]", 말이 안 되는 날짜는 버린다', () => {
    const end = '2026-12-21T18:00:00+09:00';
    expect(parseElyesWinner(['2026.12.22(화)', '오전10시'], end)).toBe('2026-12-22T10:00:00+09:00');
    expect(parseElyesWinner(['2026.12.21(월)', '[16시_개별통보]'], end)).toBe('2026-12-21T16:00:00+09:00');
    expect(parseElyesWinner(['2026.12.22(화)'], end)).toBe('2026-12-22T00:00:00+09:00');
    expect(parseElyesWinner(['2026.12.20(일)'], end)).toBeNull();
    expect(parseElyesWinner(['2027.12.22(수)'], end)).toBeNull();
    expect(parseElyesWinner(['개별 통보'], end)).toBeNull();
  });

  it('TSV: 낱말 줄(level 5)만', () => {
    expect(parseOcrTsv('level\tpage\n4\t1\t1\t1\t1\t0\t0\t0\t9\t9\t-1\t\n5\t1\t1\t1\t1\t1\t10\t20\t30\t40\t96\t발표')).toEqual([{ x: 10, y: 20, w: 30, h: 40, text: '발표' }]);
  });
});
