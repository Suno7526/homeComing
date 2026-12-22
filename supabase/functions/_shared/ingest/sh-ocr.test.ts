import { agreedRentRows, isLocationPage, rentRows, shOcrAmounts, shOcrAreas, shOcrIncome } from './sh-ocr.ts';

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
