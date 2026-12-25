// 공고 자격 조건 추출: 유형별 법정 기준(law.ts) + 공고 본문/공고문 PDF 글자에서 읽은 값.
// 규칙 기반이다. 읽은 근거가 많을수록 parse_confidence가 오르고, 낮으면 추천에서 "미충족"을 "확인 필요"로 낮춘다.
// PDF 글자는 표 순서가 섞여 "세 이상 세 이하인19 39", "이하일 것100%"처럼 숫자가 뒤로 밀리기도 한다.
import { assetLimitFor } from './limits.ts';
import { lawFor, smallPlusFor, type LawEntry } from './law.ts';
import type { EligibilityPayload, EligibilityRule, EligibilitySource, IncomeBasis, TargetGroup } from './types.ts';

/** 앞부분만 본다. 자격·소득·자산 기준은 공고문 앞쪽에 있고, 뒤쪽 유의사항·갱신 조건이 섞이면 틀리기 쉽다 */
export const TEXT_WINDOW = 32_000;

export interface ExtractInput {
  title: string;
  houseType: string | null;
  /** 본문 또는 PDF 글자. 없으면 유형 기준만 */
  text?: string | null;
  source?: Exclude<EligibilitySource, 'law'>;
  /** 공고문 파일 이름 등 */
  sourceRef?: string | null;
  /** LH 공급 유형 (제목·주택 유형으로 법정 기준을 못 찾을 때) */
  supplyType?: string | null;
  /** 주택형 전용면적(㎡). 면적에 따라 갈리는 기준에 쓴다 */
  areas?: ReadonlyArray<number | null>;
  /** 순위별 신청자격 글(LH 상세). 어느 순위로든 들어갈 수 있는 가장 넓은 소득 기준을 쓴다. 장애인 줄은 뺀다 */
  ranks?: string | null;
  /** 공고일 YYYY-MM-DD. 그해의 총자산·자동차 한도를 고를 때 쓴다 */
  announceDate?: string | null;
}

const GROUP_WORDS: Array<[TargetGroup, RegExp]> = [
  ['student', /대학생|대학원생|취업준비생|기숙사|희망하우징/],
  ['youth', /청년|사회초년생/],
  ['newlywed', /신혼|신생아|한부모|예비부부|미리내집/],
  ['elderly', /고령자|어르신/],
];

export function detectGroups(text: string): TargetGroup[] {
  // 괄호 안은 부가 설명이라 뺀다. 미리내집(신혼 전용 장기전세)은 괄호 안에만 적혀 있다
  const plain = text.replace(/\((?!미리내집)[^)]*\)/g, ' ');
  return GROUP_WORDS.filter(([, re]) => re.test(plain)).map(([g]) => g);
}

const SIDO_NAMES: Record<string, string> = {
  서울: '서울특별시', 서울특별시: '서울특별시', 경기: '경기도', 경기도: '경기도', 인천: '인천광역시', 인천광역시: '인천광역시',
};

const num = (s: string) => Number(s.replace(/,/g, ''));
const manwon = (s: string | undefined) => (s ? num(s) * 10_000 : null);

interface TextFacts {
  groups: TargetGroup[];
  excluded: TargetGroup[];
  age: [number, number] | null;
  incomes: Array<{ pct: number; basis: IncomeBasis }>;
  /** 글에 1인 가구 가산이 적혀 있다: "1인 가구 20%p 가산", "70% 이하[1인(90%)]" */
  smallPlus: boolean;
  asset: number | null;
  car: number | null;
  homeless: boolean;
  marriageYears: number | null;
  residence: string | null;
}

/** 소득 기준 % 후보. 임대료·갱신·할증·재계약 문맥과 가구원수 가산(1인(90%))은 뺀다 */
function incomeCandidates(t: string): Array<{ pct: number; basis: IncomeBasis }> {
  const out: Array<{ pct: number; basis: IncomeBasis }> = [];
  const re = /(도시근로자|중위\s*소득)([^%]{0,45}?)(\d{2,3})\s*(?:%|퍼센트)/g;
  for (const m of t.matchAll(re)) {
    const inner = m[2] ?? '';
    const before = t.slice(Math.max(0, m.index - 50), m.index);
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 40);
    if (/임대료|할증|갱신|재계약|연장|초과|구간/.test(before + inner + after)) continue;
    if (/인\s*(?:가구)?\s*[:：(]?\s*$|[~∼+]\s*$|\d\s*$/.test(inner)) continue;
    const pct = Number(m[3]);
    if (pct < 30 || pct > 200) continue;
    out.push({ pct, basis: /중위/.test(m[1] ?? '') ? 'median' : 'urban_worker' });
  }
  return out;
}

/** 1인 가구 가산: "1인 가구 20%p" 또는 기준 % 바로 뒤의 "1인(기준+20%)" */
function hasSmallPlus(t: string): boolean {
  if (/1\s*인\s*(?:가구)?[^\d%]{0,12}20\s*(?:%\s*p|%\s*포인트|퍼센트\s*포인트|%\s*가산)/i.test(t)) return true;
  for (const m of t.matchAll(/(\d{2,3})\s*(?:%|퍼센트)[^%]{0,40}?1\s*(?:인|명)\s*(?:가구|인\s*경우(?:에는)?)?\s*[:：(]?\s*(\d{2,3})\s*(?:%|퍼센트)/g)) {
    if (Number(m[2]) === Number(m[1]) + 20) return true;
  }
  return false;
}

function assetsIn(t: string): { asset: number | null; car: number | null } {
  const summary = /자산\s*:\s*총자산가액\s*([\d,]+)\s*만\s*원[^.]{0,20}?자동차가액\s*([\d,]+)\s*만\s*원/.exec(t);
  if (summary) return { asset: manwon(summary[1]), car: manwon(summary[2]) };
  const other = /그\s*밖의\s*경우\s*-?\s*([\d,]+)\s*만\s*원\s*이하(?:\s*([\d,]+)\s*만\s*원\s*이하)?/.exec(t);
  if (other) return { asset: manwon(other[1]), car: manwon(other[2]) };
  const asset = /총\s*자산(?:가액)?\s*(?:범위)?[^\d]{0,30}?([\d,]{5,})\s*만\s*원/.exec(t);
  const car = /자동차(?:가액)?\s*(?:범위)?[^\d]{0,30}?([\d,]{3,})\s*만\s*원/.exec(t);
  return { asset: manwon(asset?.[1]), car: manwon(car?.[1]) };
}

export function readText(raw: string): TextFacts {
  const t = raw.slice(0, TEXT_WINDOW).replace(/\s+/g, ' ');
  const summary = /(?:신청|입주)\s*자격\s*[:：]\s*([^■□○※]{0,120})/.exec(t)?.[1] ?? '';
  const excludedPhrase = /(?:금회|이번)\s*공고(?:는|에서는)\s*([^.]{0,80}?)\s*(?:을|를)?\s*모집하지\s*않/.exec(t)?.[1] ?? '';
  const age =
    /(?:만\s*)?(1[5-9]|2\d)\s*세\s*(?:이상|부터)\s*[~∼-]?\s*(?:만\s*)?([34]\d)\s*세\s*(?:이하|까지)/.exec(t) ??
    /세\s*이상\s*세\s*이하[^\d]{0,60}?(1[5-9])\s*,?\s*([34]\d)(?!\d)/.exec(t);
  const marriage = /혼인\s*(?:기간이?\s*)?(\d{1,2})\s*년\s*이내/.exec(t);
  const residence = /(?:공고일|기준|현재)[^.]{0,60}?(서울특별시|서울|경기도|인천광역시)\s*에?\s*(?:거주|주민등록)/.exec(t);
  const { asset, car } = assetsIn(t);
  const ok = (v: number | null, lo: number, hi: number) => (v !== null && v >= lo && v <= hi ? v : null);
  return {
    groups: detectGroups(summary),
    excluded: detectGroups(excludedPhrase),
    age: age ? [Number(age[1]), Number(age[2])] : null,
    incomes: incomeCandidates(t),
    smallPlus: hasSmallPlus(t),
    asset: ok(asset, 10_000_000, 2_000_000_000),
    car: ok(car, 1_000_000, 200_000_000),
    homeless: /무주택/.test(t),
    marriageYears: marriage ? Number(marriage[1]) : null,
    residence: residence ? (SIDO_NAMES[residence[1] ?? ''] ?? null) : null,
  };
}

/** 가장 자주 나온 값 (같으면 먼저 나온 값). 법정 기준값이 후보에 있으면 그 값 */
function pickIncome(cands: TextFacts['incomes'], law: EligibilityRule | undefined): { pct: number; basis: IncomeBasis } | null {
  if (cands.length === 0) return null;
  if (law?.income_limit_pct != null) {
    const hit = cands.find((c) => c.pct === law.income_limit_pct && c.basis === law.income_basis);
    if (hit) return hit;
  }
  const counts = new Map<string, { c: (typeof cands)[number]; n: number }>();
  for (const c of cands) {
    const k = `${c.basis}:${c.pct}`;
    const e = counts.get(k);
    if (e) e.n += 1;
    else counts.set(k, { c, n: 1 });
  }
  return [...counts.values()].reduce((a, b) => (b.n > a.n ? b : a)).c;
}

const EMPTY: Required<EligibilityRule> = {
  age_min: null,
  age_max: null,
  income_limit_pct: null,
  income_basis: null,
  income_small_plus: null,
  income_dual_plus: null,
  income_birth_plus: null,
  asset_limit: null,
  car_asset_limit: null,
  homeless_required: null,
  unmarried_required: null,
  subscription_account_required: null,
  subscription_months_min: null,
  residence_region_required: null,
  marriage_years_max: null,
  children_min: null,
};

/** 제목이 "입주자격 완화"·"소득기준완화"면 법정 소득 기준보다 넓다. 숫자는 공고문에서만 알 수 있다 */
const RELAXED = /(자격|소득|기준)\s*\)?\s*완화/;
/** 분양하고 남은 세대는 소득 기준을 보지 않거나 따로 정하는 공고가 많다 */
const LEFTOVER = /잔여|추가|선착순|무순위|공가/;

function lawRuleFor(law: LawEntry | null, group: TargetGroup, input: ExtractInput): EligibilityRule | undefined {
  const areas = (input.areas ?? []).filter((a): a is number => a !== null);
  const small = law?.small && areas.length > 0 && areas.every((a) => a <= law.small!.maxArea) ? law.small.groups[group] : undefined;
  const rule = law?.groups[group];
  if (!rule) return small;
  const limit = assetLimitFor(law?.assets?.[group], input.announceDate);
  const merged = { ...rule, ...small, ...(limit ? { asset_limit: limit.asset, car_asset_limit: limit.car } : {}) };
  const open = RELAXED.test(input.title) || (/분양/.test(`${input.title} ${input.supplyType ?? ''}`) && LEFTOVER.test(input.title));
  return open ? { ...merged, income_limit_pct: null, income_basis: null, asset_limit: null, car_asset_limit: null } : merged;
}

/** 순위별 자격 글의 가장 넓은 소득 기준 */
function widestIncome(ranks: string): { pct: number; basis: IncomeBasis } | null {
  const lines = ranks.split('\n').filter((l) => !/장애인/.test(l));
  const all = lines.flatMap((l) => incomeCandidates(l.replace(/\s+/g, ' ')));
  return all.length ? all.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
}

/** 맞벌이·출생 자녀 가산. 소득 기준을 읽은 줄에만 붙인다 */
function setFamilyPlus(row: Required<EligibilityRule>, law: LawEntry | null, group: TargetGroup): void {
  if (row.income_limit_pct === null) return;
  row.income_dual_plus = law?.dualPlus?.[group]?.[row.income_limit_pct] ?? null;
  row.income_birth_plus = law?.birthPlus ?? null;
}

function chooseGroups(title: string, facts: TextFacts | null, law: LawEntry | null): TargetGroup[] {
  const fromTitle = detectGroups(title);
  const lawGroups = law ? (law.fallback ?? (Object.keys(law.groups) as TargetGroup[])) : [];
  const base = fromTitle.length ? fromTitle : facts?.groups.length ? facts.groups : lawGroups;
  const groups = base.filter((g) => !facts?.excluded.includes(g));
  return groups.length ? groups : ['general'];
}

function fromRanks(input: ExtractInput, law: LawEntry | null, ranks: string): EligibilityPayload[] {
  const income = widestIncome(ranks);
  const flat = ranks.replace(/\s+/g, ' ');
  const facts = readText(ranks);
  return chooseGroups(input.title, null, law).map((group) => {
    const row: Required<EligibilityRule> = { ...EMPTY, ...lawRuleFor(law, group, input) };
    // 공급 유형("매입임대")만 보고 고른 기준인데 글에 소득 얘기가 없으면 따로 정한 사업이다 (장애인 자립특화형 등)
    if (!income && !/소득/.test(ranks) && !lawFor(input.houseType, input.title)) row.income_limit_pct = row.income_basis = row.asset_limit = row.car_asset_limit = null;
    // 글에는 3인 이상 기준(50%)만 적고 1인 가산은 공고문 표에 두는 공고가 많아, 법정 기준이 더 넓으면 그대로 둔다
    if (income && (row.income_limit_pct == null || row.income_basis !== income.basis || income.pct > row.income_limit_pct)) {
      row.income_limit_pct = income.pct;
      row.income_basis = income.basis;
    }
    if (smallPlusFor(law, group, row.income_limit_pct)) row.income_small_plus = true;
    setFamilyPlus(row, law, group);
    if (facts.homeless) row.homeless_required = true;
    if (group === 'youth' && facts.age) [row.age_min, row.age_max] = facts.age;
    if ((group === 'youth' || group === 'student') && /미혼/.test(flat)) row.unmarried_required = true;
    if (group === 'newlywed' && facts.marriageYears !== null) row.marriage_years_max = facts.marriageYears;
    if (group === 'newlywed') row.marriage_years_max ??= 7;
    return {
      target_group: group,
      ...row,
      source: 'text' as const,
      source_ref: [law?.ref, input.sourceRef].filter(Boolean).join(' · ') || null,
      parse_confidence: income ? 0.9 : 0.7,
    };
  });
}

export function extractEligibility(input: ExtractInput): EligibilityPayload[] {
  const law = lawFor(input.houseType, input.title, input.supplyType);
  if (input.ranks?.trim()) return fromRanks(input, law, input.ranks);
  const facts = input.text ? readText(input.text) : null;
  const groups = chooseGroups(input.title, facts, law);
  const source: EligibilitySource = facts ? (input.source ?? 'text') : 'law';
  const ref = [law?.ref, input.sourceRef].filter(Boolean).join(' · ') || null;

  return groups.map((group) => {
    const lawRule = lawRuleFor(law, group, input);
    const row: Required<EligibilityRule> = { ...EMPTY, ...lawRule };
    let found = 0;
    let corroborated = false;
    if (facts) {
      if (group === 'youth' && facts.age) {
        [row.age_min, row.age_max] = facts.age;
        found += 1;
      }
      const income = pickIncome(facts.incomes, lawRule);
      if (income) {
        corroborated = lawRule?.income_limit_pct === income.pct;
        row.income_limit_pct = income.pct;
        row.income_basis = income.basis;
        found += 1;
      }
      // 계층마다 자산 한도가 다른 공고가 많아 계층이 하나일 때만 넣는다
      if (groups.length === 1 && facts.asset !== null) {
        row.asset_limit = facts.asset;
        row.car_asset_limit = facts.car ?? row.car_asset_limit;
        found += 1;
      }
      if (facts.homeless) {
        row.homeless_required = true;
        found += 1;
      }
      if (group === 'newlywed' && facts.marriageYears !== null) {
        row.marriage_years_max = facts.marriageYears;
        found += 1;
      }
      if (facts.residence) {
        row.residence_region_required = [facts.residence];
        found += 1;
      }
    }
    // 신혼 계층인데 유형 기준에도 글에도 혼인 기간이 없으면(미리내집·수요자맞춤형) 공공임대 공통 기준 7년
    if (group === 'newlywed') row.marriage_years_max ??= 7;
    // 법에 가산이 없는 유형도 공고문에 적혀 있으면 더한다. 1인 기준이 이미 들어간 70%(영구·매입 일반)는 빼고
    if (row.income_limit_pct !== null && (smallPlusFor(law, group, row.income_limit_pct) || (facts?.smallPlus && !(row.income_limit_pct === 70 && (lawRule?.income_limit_pct === 70 || law?.fiftyPlus?.includes(group)))))) {
      row.income_small_plus = true;
    }
    setFamilyPlus(row, law, group);
    const base = law ? 0.7 : 0.5;
    const confidence = Math.min(0.95, base + (found >= 2 ? 0.1 : 0) + (corroborated ? 0.1 : 0));
    return { target_group: group, ...row, source, source_ref: ref, parse_confidence: Math.round(confidence * 100) / 100 };
  });
}
