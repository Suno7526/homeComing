import { detectGroups, extractEligibility, readText } from './extract.ts';
import { lawFor } from './law.ts';

const row = (rows: ReturnType<typeof extractEligibility>, g: string) => rows.find((r) => r.target_group === g);

describe('lawFor', () => {
  it('통합공공임대가 행복주택보다 먼저, 띄어 써도', () => {
    expect(lawFor('통합 공공임대', '')?.ref).toMatch(/5의2/);
    expect(lawFor(null, '행복주택 입주자 모집')?.ref).toMatch(/별표 5$/);
    expect(lawFor('영구임대', '도시재생 임대')?.ref).toMatch(/별표 3$/);
  });

  it('매입임대: 신혼·신생아 Ⅰ·Ⅱ를 나누고, 표시가 없으면 넓은 기준', () => {
    expect(lawFor('신혼·신생아 매입임대', '신혼·신생아 매입임대Ⅱ 입주자 모집')?.groups.newlywed?.income_limit_pct).toBe(130);
    expect(lawFor('신혼·신생아 매입임대', '신혼·신생아 매입임대 I 입주자 모집')?.groups.newlywed?.income_limit_pct).toBe(70);
    const youth = lawFor('청년 매입임대', '2026년 1차 청년 매입임대 입주자 모집')?.groups.youth;
    expect(youth).toMatchObject({ age_min: 19, age_max: 39, unmarried_required: true, income_limit_pct: 100, income_basis: 'urban_worker' });
    expect(lawFor('매입임대', '청년 매입임대')?.ref).toMatch(/매입임대주택 업무처리지침/);
  });

  it('전세임대와 안심주택. 장기안심주택(보증금 지원)은 넣지 않는다', () => {
    expect(lawFor(null, '청년 전세임대 입주자 모집')?.groups.youth?.income_limit_pct).toBe(100);
    const safe = lawFor('청년안심주택', '○○역 청년안심주택 공공임대 모집');
    expect(safe?.ref).toMatch(/안심주택 공급 지원에 관한 조례/);
    expect(safe?.groups.youth).toMatchObject({ age_min: 19, age_max: 39, unmarried_required: true });
    expect(safe?.groups.youth?.income_limit_pct).toBeUndefined();
    expect(lawFor('장기안심주택', '장기안심주택 모집')).toBeNull();
  });

  it('계층 표시가 없으면: 매입임대는 일반, 청년안심주택은 청년·신혼부부', () => {
    const groups = (houseType: string, title: string) => extractEligibility({ houseType, title }).map((r) => r.target_group);
    expect(groups('매입임대', '[부산] 2026년 2차 일반 매입임대주택 입주자 모집 공고')).toEqual(['general']);
    expect(groups('청년안심주택', '[민간임대] 강변역 ○○ 추가모집공고')).toEqual(['youth', 'newlywed']);
    expect(groups('', '2026-2차 신내의료안심주택 잔여세대 입주자 모집공고')).toEqual(['general']);
    const youth = row(extractEligibility({ houseType: '매입임대', title: '자립준비청년 매입임대 예비입주자 모집' }), 'youth');
    expect(youth).toMatchObject({ homeless_required: true, income_limit_pct: null, age_min: null });
  });
});

describe('detectGroups', () => {
  it('괄호 안 설명은 계층으로 보지 않는다', () => {
    expect(detectGroups('서울특별시에 거주하는 무주택세대구성원(예비신혼부부의 경우 …)')).toEqual([]);
    expect(detectGroups('대학생 , 청년 , 신혼부부 , 고령자')).toEqual(['student', 'youth', 'newlywed', 'elderly']);
  });
});

describe('readText', () => {
  it('밀린 숫자: "세 이상 세 이하인 미혼자 … 18 39"', () => {
    expect(readText('청년 세 이상 세 이하인 미혼자 미혼인 아동복지시설 퇴소자18 39 , ,').age).toEqual([18, 39]);
    expect(readText('만 19세 이상 만 39세 이하').age).toEqual([19, 39]);
  });

  it('소득: 재계약·갱신 문맥과 가구원수 가산은 뺀다', () => {
    const t = '재계약이 가능함 ※ 해당 세대 월평균소득이 전년도 도시근로자 가구당 월평균소득의 105% 이하이고 재계약 횟수 연장';
    expect(readText(t).incomes).toEqual([]);
    const add = '도시근로자 월평균 가구소득 70%이하[1인(90%) 3,432,027원 이하]';
    expect(readText(add).incomes).toEqual([{ pct: 70, basis: 'urban_worker' }]);
    expect(readText('기준 중위소득의 150퍼센트 이하').incomes).toEqual([{ pct: 150, basis: 'median' }]);
  });

  it('"금회 공고는 청년 … 모집하지 않습니다"', () => {
    expect(readText('금회 공고는 청년 자립준비청년 주거급여수급자 를 모집하지 않습니다').excluded).toEqual(['youth']);
  });

  it('자산: 요약 줄 → "그 밖의 경우" → 첫 총자산', () => {
    expect(readText('- 자산 : 총자산가액 34,500만원 이하, 자동차가액 4,542만원 이하')).toMatchObject({ asset: 345_000_000, car: 45_420_000 });
    expect(readText('그 밖의 경우 - 41,700만원 이하 4,542만원 이하')).toMatchObject({ asset: 417_000_000, car: 45_420_000 });
    expect(readText('총자산 범위 - 본인 기준 34,500만원 이하')).toMatchObject({ asset: 345_000_000, car: null });
  });

  it('거주지·혼인 기간', () => {
    expect(readText('공고일 현재 서울특별시 거주하는 성년자').residence).toBe('서울특별시');
    expect(readText('혼인기간이 7년 이내').marriageYears).toBe(7);
    expect(readText('아무 조건 없음')).toMatchObject({ residence: null, marriageYears: null, homeless: false, age: null });
  });
});

describe('extractEligibility', () => {
  it('글자 없이 유형 기준만: 행복주택 4계층, 확신도 0.7', () => {
    const rows = extractEligibility({ title: '행복주택 입주자 모집', houseType: '행복주택' });
    expect(rows.map((r) => r.target_group)).toEqual(['student', 'youth', 'newlywed', 'elderly']);
    expect(row(rows, 'youth')).toMatchObject({ age_min: 19, age_max: 39, income_limit_pct: 100, source: 'law', parse_confidence: 0.7 });
    expect(row(rows, 'youth')?.source_ref).toMatch(/별표 5/);
  });

  it('1·2인 가산: 법에 있는 유형만 켜고, 1인 기준이 이미 들어간 70%와 공공분양은 켜지 않는다', () => {
    const plus = (title: string, more = {}) => extractEligibility({ title, houseType: null, ...more }).map((r) => r.income_small_plus);
    expect(plus('행복주택 입주자 모집')).toEqual([true, true, true, true]);
    expect(plus('국민임대주택 예비입주자 모집')).toEqual([true]);
    expect(plus('통합공공임대주택 입주자 모집')).toEqual([true, true, true, true]);
    expect(plus('청년 매입임대주택 입주자 모집')).toEqual([true]);
    expect(plus('청년 전세임대 입주자 모집')).toEqual([true]);
    // 50% 기준에 1인 70%·2인 60%
    expect(plus('영구임대주택 예비입주자 모집')).toEqual([true]);
    expect(plus('일반 매입임대 입주자 모집')).toEqual([null]);
    expect(plus('공공분양주택 입주자모집공고', { areas: [59.8] })).toEqual([null]);
    expect(plus('국민임대주택 입주자격완화 모집')).toEqual([null]);
    expect(plus('일반 매입임대 입주자 모집', { ranks: '전년도 도시근로자 가구당 월평균소득의 100% 이하인 자' })).toEqual([true]);
  });

  it('맞벌이·출생 자녀 가산: 기준 %가 법과 같을 때만 맞벌이 %p를 붙인다', () => {
    const plus = (title: string, more = {}) => extractEligibility({ title, houseType: null, ...more }).map((r) => [r.target_group, r.income_dual_plus, r.income_birth_plus]);
    expect(plus('행복주택 입주자 모집')).toEqual([['student', null, true], ['youth', null, true], ['newlywed', 20, true], ['elderly', null, true]]);
    expect(plus('신혼부부 통합공공임대주택 입주자 모집')).toEqual([['newlywed', 30, true]]);
    expect(plus('신혼·신생아 매입임대주택Ⅰ 입주자 모집')).toEqual([['newlywed', 20, null]]);
    expect(plus('신혼·신생아 매입임대주택Ⅱ 입주자 모집')).toEqual([['newlywed', 70, null]]);
    expect(plus('신혼부부 전세임대 입주자 모집')).toEqual([['newlywed', 70, null]]);
    expect(plus('신혼부부 전세임대 입주자 모집', { text: '전년도 도시근로자 가구당 월평균소득의 70% 이하' })).toEqual([['newlywed', 20, null]]);
    expect(plus('신혼부부 전세임대 입주자 모집', { text: '전년도 도시근로자 가구당 월평균소득의 100% 이하' })).toEqual([['newlywed', null, null]]);
    expect(plus('공공분양주택 입주자모집공고', { areas: [59.8] })).toEqual([['general', 100, null]]);
    expect(plus('국민임대주택 예비입주자 모집')).toEqual([['general', null, true]]);
    // 소득 기준을 모르면 가산도 비운다
    expect(plus('장기전세주택 입주자 모집')).toEqual([['general', null, null]]);
  });

  it('신혼 매입임대 Ⅰ·Ⅱ: 숫자가 "매입임대" 앞에 와도 구분한다 (LH 부산 제목)', () => {
    const one = (title: string) => extractEligibility({ title, houseType: null, supplyType: '매입임대' }).map((r) => [r.target_group, r.income_limit_pct, r.income_dual_plus, /제(11|12|3)조/.exec(r.source_ref ?? '')?.[1]]);
    expect(one('[부산]신혼부부Ⅰ 매입임대주택 예비입주자 모집 공고')).toEqual([['newlywed', 70, 20, '11']]);
    expect(one('[부산]신혼부부Ⅱ(전세형) 매입임대주택 예비입주자 모집공고')).toEqual([['newlywed', 130, 70, '12']]);
    expect(one('[충북지역본부]신혼·신생아 매입임대주택Ⅰ 예비입주자 모집공고')).toEqual([['newlywed', 70, 20, '11']]);
    expect(one('신혼부부 매입임대주택 예비입주자 모집공고')).toEqual([['newlywed', 130, 70, '3']]);
  });

  it('1·2인 가산: 법에 없는 유형은 공고문에 적혀 있을 때만', () => {
    const pdf = (text: string) => extractEligibility({ title: '장기전세주택 입주자 모집', houseType: null, text, source: 'pdf' })[0];
    expect(pdf('도시근로자 월평균 가구소득 100% 이하[1인(120%) 4,576,036원 이하]')).toMatchObject({ income_limit_pct: 100, income_small_plus: true });
    expect(pdf('도시근로자 월평균소득 100% 이하 (1인 가구 20%p, 2인 가구 10%p 가산)')).toMatchObject({ income_limit_pct: 100, income_small_plus: true });
    expect(pdf('도시근로자 월평균소득 100% 이하')).toMatchObject({ income_limit_pct: 100, income_small_plus: null });
  });

  it('제목의 계층이 유형 기준보다 우선', () => {
    const rows = extractEligibility({ title: '청년 행복주택', houseType: '행복주택' });
    expect(rows.map((r) => r.target_group)).toEqual(['youth']);
  });

  it('유형도 계층도 모르면 일반 한 줄, 확신도 0.5', () => {
    const rows = extractEligibility({ title: '잔여세대 모집', houseType: null });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ target_group: 'general', income_limit_pct: null, parse_confidence: 0.5 });
  });

  it('본문 값이 법정 기준을 확인하면 확신도가 오른다', () => {
    const text = '무주택세대구성원 도시근로자 가구원수별 가구당 월평균소득의 70% 이하 - 자산 : 총자산가액 34,500만원 이하, 자동차가액 4,542만원 이하';
    const [r] = extractEligibility({ title: '국민임대 예비입주자 모집', houseType: '국민임대', text, source: 'pdf', sourceRef: '공고문.pdf' });
    expect(r).toMatchObject({ income_limit_pct: 70, asset_limit: 345_000_000, homeless_required: true, source: 'pdf', parse_confidence: 0.9 });
    expect(r?.source_ref).toBe('공공주택 특별법 시행규칙 별표 4 · 공고문.pdf');
  });

  it('계층이 둘 이상이면 자산 한도는 넣지 않는다', () => {
    const text = '그 밖의 경우 - 10,800만원 이하';
    const rows = extractEligibility({ title: '행복주택', houseType: '행복주택', text });
    expect(rows.every((r) => r.asset_limit === null)).toBe(true);
  });
});

describe('유형별 소득 기준 보완', () => {
  const one = (title: string, more: Partial<Parameters<typeof extractEligibility>[0]> = {}) => extractEligibility({ title, houseType: null, ...more });

  it('영구임대·고령자 매입임대는 2순위 50%, 일반 매입임대는 70%, 자격완화 공고는 비워 둔다', () => {
    expect(one('○○ 영구임대주택 예비입주자 모집')).toMatchObject([{ target_group: 'general', income_limit_pct: 50, income_small_plus: true }]);
    expect(one('고령자 매입임대주택 예비입주자 모집')).toMatchObject([{ target_group: 'elderly', income_limit_pct: 50, income_small_plus: true, age_min: 65 }]);
    expect(one('일반 매입임대주택 예비입주자 모집')).toMatchObject([{ target_group: 'general', income_limit_pct: 70, income_small_plus: null }]);
    expect(one('○○ 영구임대주택 입주자격완화 예비입주자 모집')).toMatchObject([{ income_limit_pct: null, homeless_required: true }]);
    expect(one('○○시 국민(매입)임대주택 입주자 모집')).toMatchObject([{ income_limit_pct: 70 }]);
  });

  it('공공분양 일반공급: 모두 60㎡ 이하일 때만 100%, 잔여세대는 비워 둔다', () => {
    const t = '○○ A-1블록 공공분양주택 입주자모집공고';
    expect(one(t, { areas: [51.97, 59.83] })[0]?.income_limit_pct).toBe(100);
    expect(one(t, { areas: [59.98, 84.77] })[0]?.income_limit_pct).toBeNull();
    expect(one(t)[0]?.income_limit_pct).toBeNull();
    expect(one('○○ 공공분양주택 잔여세대 추가입주자모집', { areas: [59.34] })[0]?.income_limit_pct).toBeNull();
  });

  it('신혼희망타운은 공급 유형에서도 알아본다', () => {
    expect(one('양산시 사송A1 예비입주자 모집공고', { supplyType: '행복주택(신혼희망)' })).toMatchObject([{ target_group: 'newlywed', income_limit_pct: 100 }]);
    expect(one('○○ 신혼희망타운(공공분양) 입주자모집공고')).toMatchObject([{ target_group: 'newlywed', income_limit_pct: 130, subscription_months_min: 6 }]);
  });

  it('LH 순위 글: 장애인 줄을 빼고 가장 넓은 소득 기준', () => {
    const ranks = '무주택세대구성원\n장애인 중 월평균소득이 전년도 도시근로자 가구당 월평균소득의 100% 이하인 자\n전년도 도시근로자 가구당 월평균소득의 50% 이하인 자';
    expect(one('일반 매입임대 입주자 모집', { ranks })).toMatchObject([{ income_limit_pct: 70, source: 'text' }]);
    expect(one('일반 매입임대 입주자 모집', { ranks: ranks + '\n전년도 도시근로자 가구당 월평균소득의 100% 이하인 자' })).toMatchObject([{ income_limit_pct: 100 }]);
    expect(one('특화형 주택 입주자 모집', { supplyType: '매입임대', ranks: '1인 가구 무주택자' })).toMatchObject([{ income_limit_pct: null }]);
    expect(one('신혼·신생아 매입임대주택Ⅰ 예비입주자 모집')).toMatchObject([{ income_limit_pct: 70 }]);
    expect(one('제9차 장기전세주택2(미리내집) 입주자 모집')).toMatchObject([{ target_group: 'newlywed', marriage_years_max: 7 }]);
    const dorm = one('기숙사형 청년주택 예비입주자 모집', { ranks: '무주택자인 미혼 청년\n19세 이상 39세 이하인 사람' });
    expect(dorm.map((r) => r.target_group)).toEqual(['student', 'youth']);
    expect(dorm[1]).toMatchObject({ income_limit_pct: 100, age_min: 19, age_max: 39, unmarried_required: true });
  });
});

describe('총자산·자동차 한도 (2026년도 적용기준)', () => {
  const at = (title: string, announceDate: string | null = '2026-12-01', more = {}) =>
    Object.fromEntries(extractEligibility({ title, houseType: null, announceDate, ...more }).map((r) => [r.target_group, [r.asset_limit, r.car_asset_limit]]));

  it('행복주택은 계층마다 다르다', () => {
    expect(at('○○ 행복주택 입주자 모집')).toEqual({
      student: [108_000_000, 0],
      youth: [251_000_000, 45_420_000],
      newlywed: [345_000_000, 45_420_000],
      elderly: [345_000_000, 45_420_000],
    });
  });
  it('국민임대·영구임대·전세임대', () => {
    expect(at('○○ 국민임대 예비입주자 모집')).toEqual({ general: [345_000_000, 45_420_000] });
    expect(at('○○ 영구임대 예비입주자 모집')).toEqual({ general: [245_000_000, 45_420_000] });
    expect(at('청년 전세임대 입주자 모집')).toEqual({ youth: [345_000_000, 45_420_000] });
  });
  it('공고일이 적용 기간 밖이거나 모르면, 자격 완화 공고면 비워 둔다', () => {
    const none = { general: [null, null] };
    expect(at('○○ 국민임대 모집', '2026-02-26')).toEqual(none);
    expect(at('○○ 국민임대 모집', '2027-02-27')).toEqual(none);
    expect(at('○○ 국민임대 모집', null)).toEqual(none);
    expect(at('○○ 국민임대 입주자격완화 모집')).toEqual(none);
    expect(at('○○ 장기전세 모집')).toEqual(none);
  });
  it('공고문에서 읽은 값이 우선한다', () => {
    const text = '총자산가액 33,700만원 이하, 자동차가액 4,563만원 이하';
    expect(at('○○ 국민임대 모집', '2026-12-01', { text })).toEqual({ general: [337_000_000, 45_630_000] });
  });
});
