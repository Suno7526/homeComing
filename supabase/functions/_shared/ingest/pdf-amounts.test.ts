import { parseListAmounts, parsePdfAmounts } from './pdf-amounts.ts';

// 공고문 PDF 글자를 본뜬 짧은 합성 글자 (실제 PDF 글자는 저장하지 않는다)
describe('parsePdfAmounts', () => {
  it('청년안심주택: 만 원 단위, 면적 줄과 타입·호실 줄이 나뉜 표', () => {
    const text = [
      '[공급현황] (단위 : 만 원)',
      '공급',
      '유형',
      '주거 전용',
      '(타입) 호실 금회',
      '공급 호수 보증금 임대료',
      '청년 일반 23.95㎡',
      '(23A) 1107호 1 8,900 40',
      '합 계 1',
      '- 상기 보증금 및 임대료는 타입별 기준 금액이며',
    ].join('\n');
    expect(parsePdfAmounts(text)).toEqual([{ name: '23A', area: 23.95, deposit: 89_000_000, rent: 400_000, households: 1 }]);
  });

  it('원 단위, 한 줄에 한 타입, 같은 값은 한 번만', () => {
    const text = [
      '임대조건 (단위: 원)',
      '주택형 전용면적 공급호수 임대보증금 월임대료',
      '26A 26.52㎡ 12 12,345,000 123,450',
      '26A 26.52㎡ 12 12,345,000 123,450',
      '36B 36.10㎡ 4 20,000,000 210,000',
      '※ 임대조건은 변경될 수 있음',
      '44 44㎡ 9 99,000,000 999,000',
    ].join('\n');
    expect(parsePdfAmounts(text)).toEqual([
      { name: '26A', area: 26.52, deposit: 12_345_000, rent: 123_450, households: 12 },
      { name: '36B', area: 36.1, deposit: 20_000_000, rent: 210_000, households: 4 },
    ]);
  });

  it('보증금만 있는 표(전세형)', () => {
    const text = ['(단위 : 천원)', '구분 면적 호수 전세보증금', '일반 59㎡ 3 150,000'].join('\n');
    expect(parsePdfAmounts(text)).toEqual([{ name: null, area: 59, deposit: 150_000_000, rent: null, households: 3 }]);
  });

  it('임대료 뒤에 다른 칸이 있으면 건너뛴다', () => {
    const text = ['(단위 : 만 원)', '타입 보증금 임대료 관리비', '23A 8,900 40 12'].join('\n');
    expect(parsePdfAmounts(text)).toEqual([]);
  });

  it('청년안심주택: 머리가 여러 줄로 갈리고 끝에 입주지정기간 날짜 칸', () => {
    const text = ['(단위 : 원)', '공급', '유형', '주거', '전용', '(타입)', '공급', '호수', '기준 임대료', '입주지정기간', '보증금 임대료', '일반', '공급 청년 19A', '(904호) 1 66,000,000 458,200 2027.02.10.', '합 계 1'].join('\n');
    expect(parsePdfAmounts(text)).toEqual([{ name: '19A', area: null, deposit: 66_000_000, rent: 458_200, households: 1 }]);
  });

  it('청년안심주택: 보증금 비율별 쌍이 여러 개, (36TYPE) 이름', () => {
    const text = [
      '(단위 : 만원)',
      '기준 보증금 50% 보증금 60% 보증금 70%',
      '보증금 임대료 보증금 임대료 보증금 임대료',
      '36.93㎡',
      '(36TYPE)',
      '예비자',
      '20,400 81 24,500 65 28,600 48',
      '소 계 예비자',
    ].join('\n');
    expect(parsePdfAmounts(text)).toEqual([
      { name: '36', area: 36.93, deposit: 204_000_000, rent: 810_000, households: null },
      { name: '36', area: 36.93, deposit: 245_000_000, rent: 650_000, households: null },
      { name: '36', area: 36.93, deposit: 286_000_000, rent: 480_000, households: null },
    ]);
  });

  it('청년안심주택: 호실마다 한 줄, "보증금액(기준) 임대료" 머리', () => {
    const text = ['[공급현황] (단위 : 원)', '공급유형 주거전용', '(타입) 호수 보증금액(기준) 임대료', '17.05㎡', '(26A)', '1509호 73,561,000 320,000', '1613호 73,561,000 320,000'].join('\n');
    expect(parsePdfAmounts(text)).toEqual([{ name: '26A', area: 17.05, deposit: 73_561_000, rent: 320_000, households: null }]);
  });

  it('GH 장기전세 "임대조건": 임대보증금(원) 계·계약금·잔금, 59(B)형', () => {
    const text = ['3. 임대조건', '단지명 주택형', '임대보증금(원)', '비고', '계 계약금(계약 시) 잔금(입주 시)', '힐스테이트 구리역 59(B)형 308,935,000 30,893,000 278,042,000 -', '• 본 단지의 임대조건은 임대보증금으로만'].join('\n');
    expect(parsePdfAmounts(text)).toEqual([{ name: '59B', area: null, deposit: 308_935_000, rent: null, households: null }]);
  });

  it('지방공사 "임대조건": 계 = 계약금 + 잔금 줄만 (전환 조건은 뺀다)', () => {
    const text = [
      '■ 임대조건(※ 2027년 1월부터 임대조건이 4.5% 인상될 예정임)',
      '주택형',
      '표준임대조건(원) 전환조건',
      '임대보증금 월임대료 임대보증금(원) 월임대료(원)',
      '계(100%) 계약금(20%) 잔금(80%)',
      '26A/B 9,564,000 1,913,000 7,651,000 145,000',
      '1 14,607,000 120,000',
      '3(최대) 24,693,000 69,000',
      '• 주거약자용 주택은',
    ].join('\n');
    expect(parsePdfAmounts(text)).toEqual([
      { name: '26A/B', area: null, deposit: 9_564_000, rent: 145_000, households: null },
    ]);
  });

  it('GH 창업특화: 임대조건(원) 아래 "보증금 월 임대료" 쌍 3개 + 끝에 모집 호수, ㎡ 없는 면적 칸', () => {
    const text = [
      '면적(㎡) 임대조건(원) 모집',
      '호수계 전용 공용 보증금 최대 증액 보증금 1600만원 기준 기본 임대조건',
      '보증금 월 임대료 보증금 월 임대료 보증금 월 임대료',
      '210호',
      '39.40 29.40 10.00 32,600,000 338,000 16,000,000 434,900 3,288,000 499,000 120',
      '1. 공급일정',
    ].join('\n');
    expect(parsePdfAmounts(text)).toEqual([
      { name: null, area: null, deposit: 3_288_000, rent: 499_000, households: 120 },
      { name: null, area: null, deposit: 16_000_000, rent: 434_900, households: 120 },
      { name: null, area: null, deposit: 32_600_000, rent: 338_000, households: 120 },
    ]);
  });

  it('행복주택: 천원 단위, 계·계약금·잔금·월임대료, 면적은 합계로 확인', () => {
    const text = ['(단위 : ㎡, 천원)', '19A 19.9732 11.0384 17.8340 48.8456', '22,440 2,244 20,196 102,800 +13,000 35,440 55,000'].join('\n');
    expect(parsePdfAmounts(text)[0]).toMatchObject({ area: 19.9732, deposit: 22_440_000, rent: 102_800 });
  });

  it('통합공공임대: 【29형】 제목 아래 구간별 줄', () => {
    const text = ['【29형】 (단위 : 원)', '1구간 5,806,500 290,000 5,516,500 55,700', '2구간 6,900,000 345,000 6,555,000 66,300'].join('\n');
    expect(parsePdfAmounts(text)).toMatchObject([
      { deposit: 5_806_500, rent: 55_700 },
      { deposit: 6_900_000, rent: 66_300 },
    ]);
  });

  it('청년안심주택: 만원 표인데 원으로 적은 금액, 소수 월세, m2', () => {
    expect(parsePdfAmounts('(단위 : 만원)\n타입 호실 보증금 임대료\n17.05m2 (17A) 1203호 1 85,000,000 390,000')).toMatchObject([{ area: 17.05, deposit: 85_000_000, rent: 390_000 }]);
    expect(parsePdfAmounts('(단위 : 만원)\n타입 호실 보증금 임대료\n17.05m2 (17A) 1203호 1 8,500 39.9')).toMatchObject([{ deposit: 85_000_000, rent: 399_000 }]);
  });

  it('주택목록 엑셀: 가장 낮은·높은 조건', () => {
    const rows = [
      ['연번', '주소', '임대보증금', '월임대료', '', '', '비고'],
      ['1', '중구', '1,000,000원 ~ 2,000,000원', '141000', '～', '181890', ''],
      ['2', '서구', '1,000,000원 ~ 2,000,000원', '102170', '～', '131000', ''],
    ];
    expect(parseListAmounts(rows)).toEqual([
      { name: '가장 낮은 조건', area: null, deposit: 1_000_000, rent: 102_170, households: null },
      { name: '가장 높은 조건', area: null, deposit: 2_000_000, rent: 181_890, households: null },
    ]);
    expect(parseListAmounts([['연번', '주소']])).toEqual([]);
  });

  it('월세를 소수 둘째 자리까지 적은 표, ㎡ 없는 면적은 월세로 세지 않는다', () => {
    const table = (...rows: string[]) => ['(단위 : 만 원)', '공급유형 주거전용(타입) 금번 공급 호수 금 액', '보증금 임대료', ...rows, '합계 2'].join('\n');
    expect(parsePdfAmounts(table('801호(30㎡형) 1 9,000 79.95', '905호(30㎡형) 1 15,450 54.67'))).toEqual([
      { name: null, area: 30, deposit: 90_000_000, rent: 799_500, households: 1 },
      { name: null, area: 30, deposit: 154_500_000, rent: 546_700, households: 1 },
    ]);
    expect(parsePdfAmounts(table('일반 29.95 1 9,000 55'))).toEqual([{ name: null, area: null, deposit: 90_000_000, rent: 550_000, households: 1 }]);
  });

  it('단위 표시가 없거나 상식 밖 숫자면 아무것도 없다', () => {
    expect(parsePdfAmounts('타입 보증금 임대료\n23A 8,900 40')).toEqual([]);
    expect(parsePdfAmounts('(단위 : 원)\n타입 보증금 임대료\n23A 8,900 40')).toEqual([]);
  });
});
