import { complexName, mergeTables, noticeTable, tableAmounts, tableRows, type TableRow } from './sh-table.ts';

/** 칸마다 같은 글자를 네 번 읽었다고 본다 */
const cells = (...texts: string[]) => texts.map((t) => [t, t, t, t, t, t]);
const line = (gu: string | null, ...texts: string[]) => ({ gu, cells: cells(...texts) });
// 80,000천 원 · 월 300,000원, 연 6%로 40,000천 원 늘리면 월 100,000원, 연 2.5%로 24,000천 원 줄이면 월 350,000원
const BACK = ['가람마을', '22', '청년', '소득있음', '80,000', '16,000', '64,000', '300,000', '120,000', '100,000', '56,000', '350,000'];

describe('행복주택 표', () => {
  it('별표 한 줄: 전환 금액 두 쌍이 맞는 월세를 쓴다', () => {
    expect(tableRows([line(null, ...BACK)], '')).toEqual([expect.objectContaining({ type: '22', target: '청년(소득 있음)', deposit: 80_000_000, rent: 300_000 })]);
  });

  it('5를 9로 똑같이 잘못 읽어도 식으로 되돌리고, 식이 안 맞으면 비운다', () => {
    const at = (rent: string, up = '100,000', down = '350,000', downDeposit = '56,000') => tableRows([line(null, ...BACK.slice(0, 7), rent, '120,000', up, downDeposit, down)], '')[0]?.rent;
    expect(at('300,000', '100,000', '390,000')).toBe(300_000);
    expect(at('310,000')).toBeNull();
    // 595,000 = 395,000 + 200,000 = 670,000 − 75,000
    expect(at('999,000', '399,000', '670,000', '44,000')).toBe(595_000);
    // 595,000과 599,000이 둘 다 맞으면 고르지 않는다
    expect(at('999,000', '399,000', '649,000')).toBeNull();
  });

  it('보증금은 계·계약금·잔금 중 둘이 맞으면 된다', () => {
    const with_ = (a: string, b: string, c: string) => tableRows([line(null, ...BACK.slice(0, 4), a, b, c, ...BACK.slice(7))], '')[0]?.deposit;
    expect(with_('89,000', '16,000', '64,000')).toBe(80_000_000);
    expect(with_('89,000', '16,000', '61,000')).toBeUndefined();
  });

  it('공급표 한 줄: 자치구와 면적을 읽고, 유형 숫자를 못 읽어도 줄은 살린다', () => {
    const front = ['가람마을', '이', '청년', '소득없음', '3', '0', '1', '2', '80,000', '16,000', '64,000', '300,000', '22,64', '2535', '37.73', '8572'];
    expect(tableRows([line('강남구', ...front)], '')).toEqual([expect.objectContaining({ gu: '강남구', type: null, target: '청년(소득 없음)', area: 22.64, rent: null })]);
  });

  it('머리 줄은 금액 줄로 보지 않는다', () => {
    expect(tableRows([line(null, '단지명', '공급유형', '공급구분', '계', '계약금', '잔금', '월임대료', '임대보증금')], '')).toEqual([]);
  });
});

describe('미리내집 표', () => {
  const row = line(null, '강서구\n(신규)', '나래홈\n(가나로1길 2)', '1A', '51.99,\n52.13', '3', '10', '70,000', '700,000', '84,000', '840,000');
  it('소득 구간마다 한 줄, 면적은 작은 쪽', () => {
    expect(tableAmounts(tableRows([row], '첼평균소독 80%이내, 월평균소득130%이내'))).toEqual([
      { name: '강서구 나래홈 1A · 소득 80% 이하', area: 51.99, deposit: 70_000_000, rent: 700_000, households: null },
      { name: '강서구 나래홈 1A · 소득 130% 이하', area: 51.99, deposit: 84_000_000, rent: 840_000, households: null },
    ]);
  });
  it('소득 구간을 모르거나 두 쌍의 비율이 다르면 쓰지 않는다', () => {
    expect(tableRows([row], '')).toEqual([]);
    expect(tableRows([row], '소득 80% 이하\n소득 200% 이하')).toEqual([]);
    expect(tableRows([{ gu: null, cells: [...row.cells.slice(0, -1), ['890,000']] }], '소득 80%이하 소득 130%이하')).toEqual([]);
  });
});

describe('단지 이름', () => {
  const six = (...t: string[]) => [...t, ...new Array<string>(6 - t.length).fill(t[0]!)];
  it('괄호와 서울리츠를 떼고, 여섯 번 중 다섯 번 넘게 같을 때만', () => {
    expect(complexName([six('가람마을(신정3)_서울리츠2호')])).toBe('가람마을');
    expect(complexName([six('가람마을', '가랑마을')])).toBe('가람마을');
    expect(complexName([six('가람마을', '가랑마을', '가랑마을')])).toBeNull();
  });
  it('또렷한 별표를 믿고, 사라진 ㅊ의 점은 되살린다', () => {
    expect(complexName([six('승덕동마을'), six('공덕동마을')])).toBe('공덕동마을');
    expect(complexName([six('서초마을', '서조마을'), six('서조마을')])).toBe('서초마을');
    expect(complexName([six('6편한세상가람')])).toBe('e편한세상가람');
  });
});

describe('공급표와 별표 합치기', () => {
  const row = (deposit: number, extra: Partial<TableRow> = {}): TableRow => ({ gu: null, names: [], type: '22', target: '고령자', area: null, deposit, rent: null, ...extra });
  const front = Array.from({ length: 10 }, (_, i) => row(i + 1, { gu: '강남구', area: 22 }));
  const back = Array.from({ length: 10 }, (_, i) => row(i + 1, { rent: 1_000 * (i + 1) }));

  it('보증금 순서로 맞추고, 한 줄이 빠져도 나머지는 제자리에', () => {
    expect(mergeTables(front, back).map((r) => [r.gu, r.rent])).toEqual(back.map((r) => ['강남구', r.rent]));
    const missing = mergeTables(front, back.filter((_, i) => i !== 4));
    expect(missing[4]!.rent).toBeNull();
    expect(missing[5]!.rent).toBe(6_000);
  });
  it('다른 표면 합치지 않고, 금액을 못 정한 줄이 있으면 목록 전체를 쓰지 않는다', () => {
    expect(mergeTables(front, [row(99, { rent: 1 })])).toEqual(front);
    expect(tableAmounts(mergeTables(front, back))).toHaveLength(10);
    expect(tableAmounts(mergeTables(front, back.slice(1)))).toBeNull();
  });
  it('이어진 쪽끼리 한 표로 보고, 사이에 못 읽은 금액 쪽이 있으면 비운다', () => {
    const pages = [{ page: 11, rows: front.slice(0, 5) }, { page: 12, rows: front.slice(5) }, { page: 51, rows: back }];
    expect(noticeTable(pages, [11, 12, 51])).toHaveLength(10);
    expect(noticeTable(pages, [11, 12, 13, 51])).toEqual([]);
    expect(noticeTable([], [])).toEqual([]);
  });
});
