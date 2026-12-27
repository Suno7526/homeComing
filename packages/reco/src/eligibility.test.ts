import { evaluateEligibility, evaluateNotice, possibleAges } from './eligibility';
import { NOW, eligibility, profile, youth, youthRule } from './testing';
import type { EligibilityResult, ReasonField } from './types';

const level = (r: EligibilityResult, field: ReasonField) => r.reasons.find((x) => x.field === field)?.level;

describe('possibleAges (KST 기준 만 나이, 생일을 모르면 두 가지)', () => {
  it('2026년에 2001년생은 만 24~25세', () => {
    expect(possibleAges(2001, NOW)).toEqual([24, 25]);
  });
  it('KST로 해가 바뀐 순간부터 새해', () => {
    expect(possibleAges(2001, new Date('2026-12-31T15:00:00Z'))).toEqual([25, 26]); // 2027-01-01 00:00 KST
  });
});

describe('evaluateEligibility', () => {
  it('청년: 모든 조건 충족 → eligible', () => {
    const r = evaluateEligibility(youth, youthRule, NOW);
    expect(r.status).toBe('eligible');
    expect(r.reasons.every((x) => x.level === 'ok')).toBe(true);
    expect(r.reasons.map((x) => x.field).sort()).toEqual(['age', 'assets', 'car', 'homeless', 'income', 'residence']);
  });

  describe('나이 상한 경계 (만 39세까지)', () => {
    it.each([
      [1988, 'ok'], // 37~38
      [1987, 'ok'], // 38~39
      [1986, 'check'], // 39~40: 생일에 따라 다름
      [1985, 'fail'], // 40~41
    ])('%i년생 → %s', (birth, expected) => {
      expect(level(evaluateEligibility(profile({ birth_year: birth }), eligibility({ age_max: 39 }), NOW), 'age')).toBe(expected);
    });
  });

  it('나이 하한 경계: 만 19세부터 (2007년생은 18~19 → 확인)', () => {
    expect(level(evaluateEligibility(profile({ birth_year: 2007 }), eligibility({ age_min: 19 }), NOW), 'age')).toBe('check');
    expect(level(evaluateEligibility(profile({ birth_year: 2008 }), eligibility({ age_min: 19 }), NOW), 'age')).toBe('fail');
  });

  it('고령자: 만 65세 이상', () => {
    const rule = eligibility({ target_group: 'elderly', age_min: 65, homeless_required: true });
    expect(evaluateEligibility(profile({ birth_year: 1955, is_homeless: true }), rule, NOW).status).toBe('eligible');
    expect(evaluateEligibility(profile({ birth_year: 1970, is_homeless: true }), rule, NOW).status).toBe('ineligible');
  });

  describe('소득 % 경계 (구간 상한·하한으로 판정)', () => {
    it.each([
      [100, 100, 'ok'], // 100% 이하 구간 ≤ 100% 조건
      [100, 70, 'ok'],
      [100, 120, 'fail'], // 100% 초과 120% 이하 → 100% 넘음
      [110, 120, 'check'], // 100~120% 구간이 110% 조건에 걸침
      [150, 999, 'fail'], // 150% 초과
      [150, 150, 'ok'],
    ])('조건 %i%%, 구간 %i → %s', (limit, bracket, expected) => {
      const r = evaluateEligibility(profile({ monthly_income_bracket: bracket }), eligibility({ income_limit_pct: limit }), NOW);
      expect(level(r, 'income')).toBe(expected);
    });
  });

  it('소득 초과 → ineligible, 사유에 조건과 구간', () => {
    const r = evaluateEligibility({ ...youth, monthly_income_bracket: 120 }, youthRule, NOW);
    expect(r.status).toBe('ineligible');
    expect(r.reasons.find((x) => x.field === 'income')?.message).toMatch(/100%/);
  });

  it('자산: 구간이 한도 안 / 걸침 / 넘음', () => {
    const rule = eligibility({ asset_limit: 345_000_000 });
    expect(level(evaluateEligibility(profile({ total_assets_bracket: 34_500 }), rule, NOW), 'assets')).toBe('ok');
    expect(level(evaluateEligibility(profile({ total_assets_bracket: 50_000 }), rule, NOW), 'assets')).toBe('fail');
    expect(level(evaluateEligibility(profile({ total_assets_bracket: 34_500 }), eligibility({ asset_limit: 300_000_000 }), NOW), 'assets')).toBe('check');
  });

  it('자동차가액 초과', () => {
    const car = (value: number | null, limit: number) => evaluateEligibility(profile({ car_value_bracket: value }), eligibility({ car_asset_limit: limit }), NOW);
    expect(level(car(99_999_999, 45_420_000), 'car')).toBe('fail');
    expect(level(car(4_542, 45_420_000), 'car')).toBe('ok');
    expect(level(car(4_542, 37_080_000), 'car')).toBe('check');
    // 행복주택 대학생: 차가 없어야 한다
    expect(level(car(0, 0), 'car')).toBe('ok');
    expect(level(car(4_542, 0), 'car')).toBe('fail');
  });

  it('자동차를 답하지 않았으면 조건만 알려 주고 판정은 그대로', () => {
    const r = evaluateEligibility({ ...youth, car_value_bracket: null }, { ...youthRule, car_asset_limit: 45_420_000 }, NOW);
    expect(r.status).toBe('eligible');
    expect(r.reasons.find((x) => x.field === 'car')).toEqual({ field: 'car', level: 'info', message: '자동차가 있다면 4,542만 원 이하여야 해요' });
  });

  it('한도 금액은 반올림하지 않는다', () => {
    const r = evaluateEligibility(profile({ total_assets_bracket: 34_500 }), eligibility({ asset_limit: 345_000_000 }), NOW);
    expect(r.reasons.find((x) => x.field === 'assets')?.message).toBe('총자산 3억 4,500만 원 이하 · 조건 3억 4,500만 원 이하');
  });

  it('영구임대: 50% 기준에 1인 70%·2인 60%', () => {
    const rule = eligibility({ income_limit_pct: 50, income_basis: 'urban_worker', income_small_plus: true });
    const at = (household_size: number) => level(evaluateEligibility(profile({ household_size, monthly_income_bracket: 70 }), rule, NOW), 'income');
    expect([at(1), at(2), at(3)]).toEqual(['ok', 'check', 'fail']);
  });

  it('무주택 아님 → ineligible', () => {
    const r = evaluateEligibility({ ...youth, is_homeless: false }, youthRule, NOW);
    expect(r.status).toBe('ineligible');
    expect(level(r, 'homeless')).toBe('fail');
  });

  describe('신혼부부: 혼인 7년 이내', () => {
    const rule = eligibility({ target_group: 'newlywed', marriage_years_max: 7 });
    it.each([
      [{ marital_status: 'married' as const, marriage_years: 7 }, 'ok'],
      [{ marital_status: 'married' as const, marriage_years: 8 }, 'fail'],
      [{ marital_status: 'married' as const, marriage_years: null }, 'check'],
      [{ marital_status: 'engaged' as const }, 'ok'],
      [{ marital_status: 'single' as const }, 'fail'],
      [{}, 'check'],
    ])('%o → %s', (over, expected) => {
      expect(level(evaluateEligibility(profile(over), rule, NOW), 'marriage')).toBe(expected);
    });
  });

  it('다자녀: 자녀 2명 이상', () => {
    const rule = eligibility({ children_min: 2 });
    expect(level(evaluateEligibility(profile({ children_count: 2 }), rule, NOW), 'children')).toBe('ok');
    expect(level(evaluateEligibility(profile({ children_count: 1 }), rule, NOW), 'children')).toBe('fail');
    expect(level(evaluateEligibility(profile(), rule, NOW), 'children')).toBe('check');
  });

  it('청약통장: 없음 / 납입 개월 부족 / 충족', () => {
    const rule = eligibility({ subscription_account_required: true, subscription_months_min: 24 });
    expect(level(evaluateEligibility(profile({ has_subscription_account: false }), rule, NOW), 'subscription_account')).toBe('fail');
    expect(level(evaluateEligibility(profile({ has_subscription_account: true, subscription_months: 12 }), rule, NOW), 'subscription_months')).toBe('fail');
    const ok = evaluateEligibility(profile({ has_subscription_account: true, subscription_months: 24 }), rule, NOW);
    expect(ok.status).toBe('eligible');
  });

  describe('거주지', () => {
    it('시도 요건', () => {
      const rule = eligibility({ residence_region_required: ['서울특별시'] });
      expect(level(evaluateEligibility(profile({ residence_sido: '서울특별시' }), rule, NOW), 'residence')).toBe('ok');
      expect(level(evaluateEligibility(profile({ residence_sido: '경기도' }), rule, NOW), 'residence')).toBe('fail');
    });
    it('시군구 요건: 다른 구는 미충족, 구를 모르면 확인', () => {
      const rule = eligibility({ residence_region_required: ['서울특별시 강남구'] });
      expect(level(evaluateEligibility(profile({ residence_sido: '서울특별시', residence_sigungu: '강남구' }), rule, NOW), 'residence')).toBe('ok');
      expect(level(evaluateEligibility(profile({ residence_sido: '서울특별시', residence_sigungu: '강동구' }), rule, NOW), 'residence')).toBe('fail');
      expect(level(evaluateEligibility(profile({ residence_sido: '서울특별시' }), rule, NOW), 'residence')).toBe('check');
    });
    it('"서울" 같은 줄임 이름도 같은 시도로 본다', () => {
      const rule = eligibility({ residence_region_required: ['서울'] });
      expect(level(evaluateEligibility(profile({ residence_sido: '서울특별시' }), rule, NOW), 'residence')).toBe('ok');
    });
  });

  it('정보 누락: 프로필이 비면 모든 조건이 확인 필요 → maybe', () => {
    const r = evaluateEligibility(profile(), youthRule, NOW);
    expect(r.status).toBe('maybe');
    expect(r.reasons.every((x) => x.level === 'check' || (x.field === 'car' && x.level === 'info'))).toBe(true);
  });

  it('공고에 자격 정보가 없으면 maybe', () => {
    const r = evaluateEligibility(youth, null, NOW);
    expect(r.status).toBe('maybe');
    expect(r.reasons).toEqual([{ field: 'notice', level: 'check', message: expect.stringMatching(/공고문/) }]);
  });

  it('추출 확신도가 낮으면 미충족을 확인 필요로 낮춘다', () => {
    const r = evaluateEligibility({ ...youth, is_homeless: false }, { ...youthRule, parse_confidence: 0.4 }, NOW);
    expect(r.status).toBe('maybe');
    expect(level(r, 'homeless')).toBe('check');
    expect(level(r, 'confidence')).toBe('check');
  });

  it('조건이 하나도 없으면 eligible이 아니라 maybe (확인할 근거가 없다)', () => {
    expect(evaluateEligibility(youth, eligibility(), NOW).status).toBe('maybe');
  });
});

describe('계층이 여럿인 공고', () => {
  const youthRow = eligibility({ target_group: 'youth', age_min: 19, age_max: 39, unmarried_required: true });
  const newlywedRow = eligibility({ target_group: 'newlywed', marriage_years_max: 7 });
  const elderlyRow = eligibility({ target_group: 'elderly', age_min: 65 });

  it('가장 유리한 계층으로 판정한다 (순서와 무관)', () => {
    for (const rows of [[elderlyRow, youthRow, newlywedRow], [newlywedRow, youthRow, elderlyRow]]) {
      const r = evaluateEligibility(youth, rows, NOW);
      expect(r.status).toBe('eligible');
      expect(r.group).toBe('youth');
    }
  });

  it('기혼 청년은 청년 계층에서 미충족, 신혼부부 계층으로 충족', () => {
    const married = profile({ birth_year: 1996, marital_status: 'married', marriage_years: 3 });
    const r = evaluateEligibility(married, [youthRow, newlywedRow, elderlyRow], NOW);
    expect(r.group).toBe('newlywed');
    expect(r.status).toBe('eligible');
    expect(level(evaluateEligibility(married, youthRow, NOW), 'unmarried')).toBe('fail');
  });

  it('모든 계층이 미충족이면 미충족', () => {
    const old = profile({ birth_year: 1970, marital_status: 'single' });
    expect(evaluateEligibility(old, [youthRow, newlywedRow, elderlyRow], NOW).status).toBe('ineligible');
  });

  it('대학생 계층은 재학 여부를 몰라 확인 필요, 청년 계층이 맞으면 청년을 고른다', () => {
    const studentRow = eligibility({ target_group: 'student', age_min: 19, age_max: 39 });
    expect(evaluateEligibility(youth, studentRow, NOW)).toMatchObject({ status: 'maybe', group: 'student' });
    expect(evaluateEligibility(youth, [studentRow, youthRow], NOW)).toMatchObject({ status: 'eligible', group: 'youth' });
  });

  it('빈 목록은 아직 모른다', () => {
    expect(evaluateEligibility(youth, [], NOW)).toMatchObject({ status: 'maybe', group: null });
  });

  it('미혼 요건: 예비신혼은 충족, 혼인 상태를 모르면 확인 필요', () => {
    expect(level(evaluateEligibility(profile({ marital_status: 'engaged' }), youthRow, NOW), 'unmarried')).toBe('ok');
    expect(level(evaluateEligibility(profile({ marital_status: null }), youthRow, NOW), 'unmarried')).toBe('check');
  });

  describe('기준 중위소득 기준: 가구원 수로 금액을 바꿔 비교', () => {
    // 2026년 1인: 중위소득 150% = 3,846,357원. 도시근로자 100% = 3,813,363원, 120% = 4,576,036원
    const rule = eligibility({ income_limit_pct: 150, income_basis: 'median' });
    it.each([
      [70, 'ok'],
      [100, 'ok'],
      [120, 'check'], // 381만~457만 원 구간이 384만 원에 걸침
      [150, 'fail'], // 하한 457만 원 > 384만 원
      [999, 'fail'],
    ])('1인 가구, 구간 %i → %s', (bracket, expected) => {
      expect(level(evaluateEligibility({ ...youth, monthly_income_bracket: bracket }, rule, NOW), 'income')).toBe(expected);
    });

    it('사유에 금액과 기준', () => {
      const r = evaluateEligibility(youth, rule, NOW);
      expect(r.reasons.find((x) => x.field === 'income')?.message).toBe('소득 월 266만 원 이하 · 조건 월 384만 원(기준 중위소득 150%) 이하');
    });

    it('가구원 수를 모르면 확인 필요', () => {
      const r = evaluateEligibility({ ...youth, household_size: null }, rule, NOW);
      expect(level(r, 'income')).toBe('check');
      expect(r.reasons.find((x) => x.field === 'income')?.message).toMatch(/중위소득 150%/);
    });
  });

  describe('1인 +20%p, 2인 +10%p 가산', () => {
    const rule = eligibility({ income_limit_pct: 100, income_small_plus: true });
    it.each([
      [1, 120, 'ok'],
      [1, 150, 'fail'],
      [2, 100, 'ok'],
      [2, 120, 'check'], // 100~120% 구간이 110%에 걸침
      [3, 120, 'fail'],
      [null, 120, 'check'], // 1인 가구라면 맞을 수 있다
      [null, 150, 'fail'],
    ])('가구원 %s명, 구간 %i → %s', (size, bracket, expected) => {
      expect(level(evaluateEligibility({ ...youth, household_size: size, monthly_income_bracket: bracket }, rule, NOW), 'income')).toBe(expected);
    });

    it('가산이 없는 공고는 그대로 비교한다', () => {
      expect(level(evaluateEligibility({ ...youth, monthly_income_bracket: 120 }, eligibility({ income_limit_pct: 100 }), NOW), 'income')).toBe('fail');
    });

    it('사유에 가구원 수별 기준을 적는다', () => {
      const msg = (r: typeof rule) => evaluateEligibility({ ...youth, monthly_income_bracket: 120 }, r, NOW).reasons.find((x) => x.field === 'income')?.message;
      expect(msg(rule)).toBe('소득 월 457만 원 이하 · 조건 월 457만 원(1인 가구 120%) 이하');
      expect(msg(eligibility({ income_limit_pct: 150, income_basis: 'median', income_small_plus: true }))).toBe('소득 월 457만 원 이하 · 조건 월 435만 원(기준 중위소득 1인 가구 170%) 이하');
    });
  });

  it('도시근로자 기준: 가구원 수를 알면 금액으로 보여 준다', () => {
    const r = evaluateEligibility(youth, youthRule, NOW);
    expect(r.reasons.find((x) => x.field === 'income')?.message).toBe('소득 월 266만 원 이하 · 조건 월 381만 원(100%) 이하');
    const unknown = evaluateEligibility({ ...youth, household_size: null }, youthRule, NOW);
    expect(unknown.reasons.find((x) => x.field === 'income')?.message).toBe('소득 70% 이하 · 조건 100% 이하');
  });
});

describe('추천 점검에서 찾은 잘못된 판정', () => {
  const open = { age_min: null, age_max: null, income_limit_pct: null, asset_limit: null, car_asset_limit: null, unmarried_required: false, subscription_account_required: false, residence_region_required: null, marriage_years_max: null, homeless_required: true } as const;
  const mirinae = eligibility({ ...open, target_group: 'newlywed' });

  it('신혼 계층은 혼인 기간을 못 읽었어도 미혼에게 맞지 않는다 (미리내집)', () => {
    const one = (p: Parameters<typeof profile>[0]) => evaluateEligibility(profile({ is_homeless: true, ...p }), mirinae, NOW).status;
    expect(one({ marital_status: 'single', children_count: 0 })).toBe('ineligible');
    expect(one({ marital_status: 'engaged', children_count: 0 })).toBe('eligible');
    expect(one({ marital_status: 'married', marriage_years: 3, children_count: 0 })).toBe('eligible');
    expect(one({ marital_status: 'married', marriage_years: 9, children_count: 0 })).toBe('ineligible');
  });

  it('자녀가 있는 한부모·오래된 부부는 숨기지 않고 확인 필요로 둔다', () => {
    const one = (p: Parameters<typeof profile>[0]) => evaluateEligibility(profile({ is_homeless: true, ...p }), mirinae, NOW).status;
    expect(one({ marital_status: 'other', children_count: 1 })).toBe('maybe');
    expect(one({ marital_status: 'married', marriage_years: 9, children_count: 1 })).toBe('maybe');
  });

  it('대학생 계층 때문에 40세 이상에게 행복주택을 추천하지 않는다', () => {
    const student = eligibility({ ...open, target_group: 'student' });
    const year = new Date(NOW.getTime() + 9 * 3_600_000).getUTCFullYear();
    expect(evaluateEligibility(profile({ is_homeless: true, birth_year: year - 45 }), student, NOW).status).toBe('ineligible');
    expect(evaluateEligibility(profile({ is_homeless: true, birth_year: year - 22 }), student, NOW).status).toBe('maybe');
  });

  it('소득 기준을 못 읽은 임대는 고소득자에게 맞다고 하지 않는다', () => {
    const rule = [eligibility({ ...open, target_group: 'general' })];
    const one = (bracket: number, category: 'rent' | 'sale') => evaluateNotice(profile({ is_homeless: true, monthly_income_bracket: bracket }), { title: '장기전세주택', category, eligibility: rule }, NOW).status;
    expect(one(999, 'rent')).toBe('maybe');
    expect(one(70, 'rent')).toBe('eligible');
    expect(one(999, 'sale')).toBe('eligible');
  });
});

describe('맞벌이·출생 자녀 가산', () => {
  const happy = eligibility({ target_group: 'newlywed', income_limit_pct: 100, income_small_plus: true, income_dual_plus: 20, income_birth_plus: true, marriage_years_max: 7 });
  const couple = profile({ marital_status: 'married', marriage_years: 3, household_size: 3, monthly_income_bracket: 120, children_count: 0 });
  const income = (p: Partial<typeof couple>, rule = happy) => evaluateEligibility({ ...couple, ...p }, rule, NOW).reasons.find((x) => x.field === 'income')!;

  it('맞벌이면 신혼 기준이 120%로 올라가고, 외벌이면 그대로다', () => {
    expect(income({ dual_income: true })).toMatchObject({ level: 'ok', message: expect.stringContaining('980만 원(맞벌이 120%)') });
    expect(income({ dual_income: false }).level).toBe('fail');
  });
  it('답하지 않았으면 안 맞음 대신 확인 필요. 가산을 더해도 넘으면 안 맞음', () => {
    expect(income({ dual_income: null })).toMatchObject({ level: 'check', message: expect.stringContaining('맞벌이 가구는 더 높아요') });
    expect(income({ dual_income: null, monthly_income_bracket: 150 }).level).toBe('fail');
    expect(income({ dual_income: null, marital_status: 'single' }).level).toBe('fail');
  });
  it('GH 행복주택 공고문 표: 2인 맞벌이 130%, 3인 자녀 1명 110%·맞벌이 130%, 2명 이상 120%·140%', () => {
    const label = (p: Partial<typeof couple>) => /([\d,]+만 원)\(([^)]*)\) 이하/.exec(income(p).message)?.slice(1);
    expect(label({ dual_income: true, household_size: 2 })).toEqual(['762만 원', '2인 가구 맞벌이 130%']);
    expect(label({ dual_income: false, children_count: 1, recent_births: 1 })).toEqual(['898만 원', '출산 110%']);
    expect(label({ dual_income: true, children_count: 1, recent_births: 1 })).toEqual(['1,061만 원', '맞벌이·출산 130%']);
    // 2023.3.28. 전에 태어난 자녀도 있으면 한 명만 태어났어도 +20%p
    expect(label({ dual_income: false, children_count: 2, recent_births: 1 })).toEqual(['980만 원', '출산 120%']);
    expect(label({ dual_income: true, children_count: 2, recent_births: 2 })).toEqual(['1,143만 원', '맞벌이·출산 140%']);
  });
  it('자녀는 있는데 태어난 날을 모르면 확인 필요, 가산이 없는 유형은 안 맞음', () => {
    expect(income({ dual_income: false, children_count: 1, recent_births: null })).toMatchObject({ level: 'check', message: expect.stringContaining('어린 자녀') });
    expect(income({ dual_income: false, children_count: 1, recent_births: 1 }, { ...happy, income_birth_plus: null }).level).toBe('fail');
  });
  it('맞벌이 가산을 공고문에서만 알 수 있는 신혼 공고는 확인 필요', () => {
    expect(income({ dual_income: true }, { ...happy, income_dual_plus: null }).level).toBe('check');
    expect(income({ dual_income: true }, { ...happy, income_dual_plus: null, target_group: 'general' }).level).toBe('fail');
  });
  it('기준 중위소득에도 더한다 (통합공공임대 맞벌이 180%)', () => {
    const median = { ...happy, income_basis: 'median' as const, income_limit_pct: 150, income_dual_plus: 30 };
    expect(income({ dual_income: true }, median).message).toContain('기준 중위소득 맞벌이 180%');
  });
  it('자산 한도도 자녀 수만큼 올려 판정하고, 6세 이하 자녀가 있으면 혼인 7년이 넘어도 신혼 계층이다', () => {
    const rule = { ...happy, income_limit_pct: null, asset_limit: 345_000_000 };
    const at = (p: Partial<typeof couple>, field: string) => evaluateEligibility({ ...couple, ...p }, rule, NOW).reasons.find((x) => x.field === field)?.level;
    expect(at({ total_assets_bracket: 50_000 }, 'assets')).toBe('fail');
    expect(at({ total_assets_bracket: 50_000, children_count: 1, recent_births: 1 }, 'assets')).toBe('check');
    expect(at({ marriage_years: 8, children_count: 1, recent_births: 1 }, 'marriage')).toBe('ok');
    expect(at({ marriage_years: 8, children_count: 1, recent_births: 0 }, 'marriage')).toBe('check');
    expect(at({ marriage_years: 8 }, 'marriage')).toBe('fail');
  });
  it('가산 열이 아직 없는 서버(값이 undefined)는 모르는 것으로 본다. 청년안심주택을 맞다고 하지 않는다', () => {
    const old = { ...happy, income_dual_plus: undefined, income_birth_plus: undefined } as unknown as typeof happy;
    const family = { ...couple, marriage_years: 9, children_count: 1, recent_births: 1 };
    expect(evaluateEligibility(family, { ...old, income_limit_pct: null }, NOW).status).toBe('maybe');
    expect(income({ dual_income: true }, old).level).toBe('check');
  });
});
