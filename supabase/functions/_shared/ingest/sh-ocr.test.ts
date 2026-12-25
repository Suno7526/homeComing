import { agreedRentRows, districtsFromPages, isListPage, isLocationPage, matchGu, pricesInAppendix, rentRows, shOcrAmounts, shOcrAreas, shOcrIncome } from './sh-ocr.ts';

// OCR이 읽는 꼴을 흉내 낸 글자 (단지 이름은 지어낸 것)
const TABLE = [
  '전세금액(천원) 세대 당 계약면적',
  '계 240',
  '51 일반 60 426.660 42666 383.904 51,30 2263 45.05 118.98',
  '강서구 가나단지 59 일반 134 483.600 48,360 435,240 59.55 25.91 52.29 137.75 28.02',
  '강동구 다라 59 일반 9 604,600 48,360 435,240 59.98 19.16 5369 12280',
  '84 일반 46 619,320 61,932 557.388 8466 3774 7434 196,74',
].join('\n');

describe('SH 장기전세 표', () => {
  it('쉼표가 빠지거나 점으로 읽힌 전세금을 원으로 바꾸고 면적대마다 낮은·높은 값만 남긴다', () => {
    expect(shOcrAmounts([TABLE])).toEqual([
      { name: '전세금', area: 51.3, deposit: 426_660_000, rent: null, households: null },
      { name: '전세금', area: 59.55, deposit: 483_600_000, rent: null, households: null },
      { name: '전세금', area: 84.66, deposit: 619_320_000, rent: null, households: null },
    ].map((r) => expect.objectContaining({ area: r.area, deposit: r.deposit })));
  });

  it('계·계약금·잔금이 서로 안 맞으면 버린다', () => {
    expect(shOcrAmounts(['전세금액(천원)\n114 2 - 2 468640 46864 412776 11499 2935'])).toEqual([]);
    expect(shOcrAmounts(['전세금액(천원)\n59 일반 3 604,600 48,360 111,111 59.98 19.16'])).toEqual([]);
  });

  it('표가 있는 쪽의 자치구만 센다', () => {
    expect(shOcrAreas([TABLE, '(예시) 2012. 1. 4. 서울시 구로구 전입\n접수처: 강남구 개포로'])).toEqual(expect.arrayContaining(['강서구', '강동구']));
    expect(shOcrAreas([TABLE, '(예시) 서울시 구로구 전입'])).toHaveLength(2);
  });

  it('위치 안내 표를 알아본다', () => {
    const page = '단지 위치 안내\n가 강남구 헌릉로 10\n나 송파구 위례광장로 20\n다 은평구 진관2로 30';
    expect(isLocationPage(page)).toBe(true);
    expect(shOcrAreas([page])).toHaveLength(3);
    expect(isLocationPage('서울시 구로구 전입')).toBe(false);
  });
});

describe('월세형 표', () => {
  it('소득 구간마다 보증금·월임대료 한 쌍씩 읽는다', () => {
    expect(rentRows('임대보증금 월임대료\n202 42.91 20,230,000 264,000 33,770,000 439,900')).toEqual([
      { name: null, area: 42.91, deposit: 20_230_000, rent: 264_000, households: null },
      { name: null, area: 42.91, deposit: 33_770_000, rent: 439_900, households: null },
    ]);
  });

  it('타입 이름을 읽고, 임대료가 아닌 금액 쌍은 버린다', () => {
    expect(rentRows('기준 보증금액 기준 임대료\n(26타입) 1 62,000,000 442,200\n2510호 148,000,000원 62,000,000원')).toEqual([
      { name: '26', area: null, deposit: 62_000_000, rent: 442_200, households: null },
    ]);
    expect(rentRows('62,000,000 442,200')).toEqual([]);
  });
});

describe('여러 번 읽은 월세표', () => {
  it('둘 이상 같게 읽은 금액만 쓰고, 한 번만 나온 값은 버린다', () => {
    const wrong = '임대보증금 월임대료\n202 42.91 20,230,000 264,000 33,770,000 439,900';
    const right = '202 20,250,000 264,000 33,770,000 439,900';
    expect(agreedRentRows([wrong, right, right]).map((r) => [r.area, r.deposit, r.rent])).toEqual([[42.91, 33_770_000, 439_900], [null, 20_250_000, 264_000]]);
    expect(agreedRentRows([wrong])).toEqual([]);
  });
});

describe('보증금은 천 원, 월세는 원인 표', () => {
  const pairs = (reads: string[]) => agreedRentRows(reads).map((r) => [r.deposit, r.rent, r.area]);

  it('행복주택 별표: 전환 보증금 식이 맞으면 한 번만 읽어도 쓰고, 계 한 칸이 틀려도 살린다', () => {
    expect(pairs(['가단지 22 청년 80,000 16,000 64.000 300,000 110,000 150,000 40,000 380,000'])).toEqual([[80_000_000, 300_000, null]]);
    expect(pairs(['가단지 22 청년 89,000 16,000 64,000 300,000 110,000 150,000 40,000 380,000'])).toEqual([[80_000_000, 300_000, null]]);
  });

  it('위아래 줄이 섞여 식이 안 맞는 월세는 세 번 이상 같고 다른 값이 없을 때만 쓴다', () => {
    const mixed = '가단지 80,000 16,000 64,000 320,000 105,000 160,000';
    expect(pairs([mixed, mixed])).toEqual([]);
    expect(pairs([mixed, mixed, mixed])).toHaveLength(1);
    expect(pairs([mixed, mixed, mixed, '가단지 80,000 16,000 64,000 300,000'])).toEqual([]);
  });

  it('공급표: 전용 + 공용 + 기타 = 합계가 맞으면 면적도 읽는다', () => {
    const line = '나단지 48 신혼부부 6 1 1 4 127,000 25,400 101,600 510,000 48.60 18.80 37,10 10450';
    expect(pairs([line, line, line])).toEqual([[127_000_000, 510_000, 48.6]]);
    expect(pairs([line, line, line].map((l) => l.replace('10450', '10950')))).toEqual([[127_000_000, 510_000, null]]);
  });

  it('소득 구간 두 쌍의 비율이 같으면 쓴다', () => {
    expect(pairs(['(다로20길 6) 2A 57.51 2 22 90,000 930,000 105,000 1,085,000'])).toEqual([[90_000_000, 930_000, null], [105_000_000, 1_085_000, null]]);
    expect(pairs(['(다로20길 6) 2A 57.51 2 22 90,000 930,000 105,000 1,035,000'])).toEqual([]);
  });

  it('이름 없는 줄이 많으면 양 끝만, 면적은 둘 다 알 때만 남긴다', () => {
    const row = (deposit: number, rent: number, area: number | null) => ({ name: null, area, deposit, rent, households: null });
    const many = [30, 40, 50, 55, 60, 70].map((n) => row(n * 1_000_000, n * 5_000, null));
    expect(shOcrAmounts([''], [...many, row(70_000_000, 350_000, 59)])).toEqual([
      { name: '가장 낮은 조건', area: null, deposit: 30_000_000, rent: 150_000, households: null },
      { name: '가장 높은 조건', area: null, deposit: 70_000_000, rent: 350_000, households: null },
    ]);
    expect(shOcrAmounts([''], [row(30_000_000, 150_000, null), row(30_000_000, 150_000, 29)])).toEqual([row(30_000_000, 150_000, 29)]);
  });

  it('계약금 20% 표를 전세금으로 읽지 않는다', () => {
    expect(shOcrAmounts(['전세금 (천원)\n가단지 25 청년 80,000 16,000 64,000 25.00 11.48 5.68 42.16'])).toEqual([]);
  });

  it('호별 목록: 옆 칸을 잘못 읽으면 뒤 칸과 짝짓지 않고, 자치구는 읽는다', () => {
    const list = ['1 강서구 라 1A 51.99 3 70,000,000 700,00 170,000 140,000', '2 강서구 라 1A 52.13 3 71,000,000 710,000 171,000 141,000', '3 구로구 마 2A 57.29 2 80,000,000 800,000 180,000 160,000'].join('\n');
    expect(rentRows(`임대보증금 임대료\n${list}`).map((r) => [r.deposit, r.rent])).toEqual([[71_000_000, 710_000], [80_000_000, 800_000]]);
    expect(isListPage(list)).toBe(true);
    expect(shOcrAreas([list])).toEqual(['강서구', '구로구']);
  });

  it('금액이 뒤쪽 별표에 있는 공고문을 알아본다', () => {
    expect(pricesInAppendix(['전환 임대금액은 공고문 [별표1)을 통해 확인'])).toBe(true);
    expect(pricesInAppendix(['임대보증금 안내'])).toBe(false);
  });
});

describe('세로로 적힌 자치구', () => {
  it('한 글자까지 틀려도 하나로 정해질 때만 알아본다', () => {
    expect(matchGu('강남구')).toBe('강남구');
    expect(matchGu('서대운구')).toBe('서대문구');
    expect(matchGu('강님구')).toBeNull(); // 강남·강동·강북·강서
    expect(matchGu('종구')).toBeNull();
    expect(matchGu('사업소득')).toBeNull();
  });

  it('이어진 표의 칸을 모두 읽었을 때만 쓴다', () => {
    const none = { found: [], complete: true };
    const [a, b] = [{ found: ['강남구'], complete: true }, { found: ['마포구', '강남구'], complete: true }];
    const failed = { found: [], complete: false };
    expect(districtsFromPages([none, a, b, none, failed])).toEqual(['강남구', '마포구']);
    expect(districtsFromPages([none, a, { ...b, complete: false }, none])).toEqual([]);
    expect(districtsFromPages([a, b, failed])).toEqual([]);
    expect(districtsFromPages([a, none, b])).toEqual([]);
    expect(districtsFromPages([none, failed])).toEqual([]);
  });
});

describe('소득 기준', () => {
  it('처음 나오는 쪽에서 가장 넓은 값을 쓰고 맞벌이 가산은 뺀다', () => {
    expect(shOcrIncome(['표지', '월평균소득 1순위 70% 이하\n3순위 105% 이하\n(맞벌이: 140% 이하)\n60초과 150% 이ㅎ\n(맞벌이: 200% 이하)', '소득기준 50% 이하'])).toBe(150);
    expect(shOcrIncome(['월평균소득 50% 초과 70% 이하'])).toBe(70);
  });

  it('재계약 기준은 신청 자격으로 읽지 않는다', () => {
    expect(shOcrIncome(['4회 재계약 이후 추가 연장계약을 원할 경우 해당 세대 월평균 소득이 전년도 도시\n근로자 가구당 월평균 소득 105% 이하이고'])).toBeNull();
  });

  it('소득 얘기가 없는 비율은 읽지 않는다', () => {
    expect(shOcrIncome(['공급량의 40% 이하 배정, 90% 이하 납부'])).toBeNull();
  });
});
