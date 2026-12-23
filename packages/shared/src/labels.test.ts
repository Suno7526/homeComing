import { homeTypeFilter, homeTypesOf, agencyShort, areasLabel, mergeRounds, regionLabel, roundLabel, sidoNames, sidoShort, typeBadge } from './labels';

describe('labels', () => {
  it('기관 이름을 줄인다', () => {
    expect(agencyShort('lh', 'LH')).toBe('LH');
    expect(agencyShort('sh', '서울주택도시개발공사')).toBe('SH');
    expect(agencyShort('applyhome', '대방건설 주식회사')).toBe('민간임대');
    expect(agencyShort('myhome', '경기주택도시공사')).toBe('GH');
    expect(agencyShort('myhome', '어느 기관 이름이 긴 곳')).toBe('공공');
    expect(agencyShort('applyhome', '한국토지주택공사 경기남부지역본부,현대건설(주)')).toBe('LH');
    expect(agencyShort('applyhome', '인천도시공사')).toBe('iH');
    expect(agencyShort('applyhome', '시흥도시공사')).toBe('시흥도시공사');
    expect(agencyShort('applyhome', '전북개발공사')).toBe('전북개발공사');
    // 지방공사 임대 게시판 (locorp)
    expect(agencyShort('locorp', '대구도시개발공사')).toBe('대구도개공');
    expect(agencyShort('locorp', '경상북도개발공사')).toBe('경북개발공사');
    expect(agencyShort('locorp', '충청남도개발공사')).toBe('충남개발공사');
    expect(agencyShort('locorp', '울산도시공사')).toBe('울산도시공사');
    expect(agencyShort('locorp', '경남개발공사')).toBe('경남개발공사');
  });
  it('시·도를 줄이고, 필터용 원래 이름을 돌려준다', () => {
    expect(sidoShort('서울특별시')).toBe('서울');
    expect(sidoShort('전국')).toBe('전국');
    expect(sidoNames('서울').sort()).toEqual(['서울시', '서울특별시']);
    expect(sidoNames('전국')).toEqual(['전국']);
    expect(regionLabel('경기도', '수원시')).toBe('경기 수원시');
    expect(regionLabel(null, null)).toBeNull();
  });
  it('여러 단지 위치: 같은 시는 시 이름, 둘은 가운뎃점, 셋 이상은 외 n곳', () => {
    expect(areasLabel(['부천시 소사구', '부천시 오정구', '부천시 원미구'])).toBe('부천시');
    expect(areasLabel(['광산구', '영광군'])).toBe('광산구·영광군');
    expect(areasLabel(['구미시', '김천시', '의성군'])).toBe('구미시 외 2곳');
    expect(areasLabel(['강서구'])).toBe('강서구');
    expect(areasLabel(null)).toBeNull();
    expect(regionLabel('경기도', areasLabel(['부천시 소사구', '부천시 원미구']))).toBe('경기 부천시');
  });
  it('유형 배지와 필터 유형', () => {
    const n = (supplyType: string | null, houseType: string | null, title = '모집공고') => ({ supplyType, houseType, title });
    expect(typeBadge(n('임대주택', '장기전세'))).toBe('장기전세');
    expect(typeBadge(n('행복주택(신혼희망)', '아파트'))).toBe('신혼희망');
    expect(typeBadge(n('통합공공임대', '아파트'))).toBe('통합임대');
    expect(typeBadge(n(null, null, '○○ 국민임대 예비입주자 모집'))).toBe('국민임대');
    expect(typeBadge(n(null, null))).toBeNull();
    expect(homeTypesOf(n('임대주택', '장기전세'))).toEqual(['jeonse']);
    expect(homeTypesOf(n('분양주택', '아파트'))).toEqual(['sale']);
    expect(homeTypesOf(n(null, null, '○○ 행복주택 모집'))).toEqual(['happy']);
  });

  it('날짜 없는 일정은 합치지 않는다', () => {
    const r = { kind: 'winner' as const, label: null, starts_at: null, ends_at: null };
    expect(mergeRounds([r, r])).toHaveLength(2);
  });

  it('회차 이름', () => {
    expect(roundLabel('subscription')).toBe('청약 접수');
    expect(roundLabel('subscription', '1순위')).toBe('청약 접수 · 1순위');
    expect(roundLabel('winner', null)).toBe('당첨자 발표');
  });
});

describe('목록 필터', () => {
  it('광주·전남은 통합 전 이름까지 찾는다', () => {
    expect(sidoNames('광주·전남')).toEqual(expect.arrayContaining(['전남광주통합특별시', '광주광역시', '전라남도']));
    expect(sidoNames('서울')).toEqual(['서울특별시', '서울시']);
  });

  it('주택 유형은 공급 유형과 주택 종류 두 칸에서 찾고, 고른 것이 없으면 조건이 없다', () => {
    expect(homeTypeFilter([])).toBeNull();
    expect(homeTypeFilter(['happy'])).toBe('supply_type.ilike.*행복주택*,house_type.ilike.*행복주택*');
    expect(homeTypeFilter(['happy', 'jeonse'])).toContain('house_type.ilike.*미리내집*');
  });
});
