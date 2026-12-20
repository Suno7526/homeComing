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
