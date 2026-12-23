/**
 * 화면용 짧은 이름. 기관·지역은 카드 한 줄에 들어가도록 줄인다.
 */

/** 공고 출처별 기관 이름 (카드 오른쪽 위 알약) */
/** 공급 기관 이름 → 짧은 표시 (사업주체 목록이면 첫 기관) */
export function publicAgencyShort(agencyName: string | null): string | null {
  const name = (agencyName ?? '').split(',')[0]!.trim();
  if (/한국토지주택공사|^LH/.test(name)) return 'LH';
  if (/서울주택도시|^SH/.test(name)) return 'SH';
  if (/경기주택도시공사|^GH/.test(name)) return 'GH';
  if (/인천도시공사/.test(name)) return 'iH';
  // 이름이 길어 아래 규칙에 안 맞는 광역 지방공사
  if (/^대구도시개발공사/.test(name)) return '대구도개공';
  if (/^경상북도개발공사/.test(name)) return '경북개발공사';
  if (/^충청남도개발공사/.test(name)) return '충남개발공사';
  const local = /^(\S{1,4}?(?:도시|개발|도시개발|도시관리)?공사)/.exec(name.replace(/\s+/g, ''));
  return local && local[1]!.length <= 6 ? local[1]! : null;
}

export function agencyShort(source: string, agencyName: string | null): string {
  switch (source) {
    case 'lh':
      return 'LH';
    case 'sh':
      return 'SH';
    case 'gh':
      return 'GH';
    case 'seoul_youth':
      return '청년안심';
    case 'elyes':
      return '롯데';
    case 'applyhome':
      // 청약홈: 공공 사업주체(공공분양·무순위)는 기관 이름, 나머지는 공공지원민간임대
      return publicAgencyShort(agencyName) ?? '민간임대';
    default:
      return publicAgencyShort(agencyName) ?? (agencyName && agencyName.length <= 4 ? agencyName : '공공');
  }
}

const SIDO: Record<string, string> = {
  서울특별시: '서울',
  서울시: '서울',
  부산광역시: '부산',
  대구광역시: '대구',
  인천광역시: '인천',
  광주광역시: '광주',
  대전광역시: '대전',
  울산광역시: '울산',
  세종특별자치시: '세종',
  경기도: '경기',
  강원도: '강원',
  강원특별자치도: '강원',
  충청북도: '충북',
  충청남도: '충남',
  전라북도: '전북',
  전북특별자치도: '전북',
  전라남도: '전남',
  경상북도: '경북',
  경상남도: '경남',
  제주특별자치도: '제주',
  전남광주통합특별시: '광주·전남',
};

/** "서울특별시" → "서울". 모르는 이름은 그대로 */
export function sidoShort(sido: string | null): string | null {
  if (!sido) return null;
  return SIDO[sido] ?? sido;
}

/** 짧은 이름 → DB에 들어 있는 시·도 이름들 (필터 쿼리용) */
export function sidoNames(short: string): string[] {
  // "광주·전남": 통합 전 이름(광주광역시·전라남도)으로 올라온 공고도 함께
  const parts = short.includes('·') ? short.split('·').flatMap(sidoNames) : [];
  const names = Object.entries(SIDO)
    .filter(([, s]) => s === short)
    .map(([full]) => full);
  return names.length ? [...names, ...parts] : [short];
}

/** "서울 관악구" */
export function regionLabel(sido: string | null, sigungu: string | null): string | null {
  const s = sidoShort(sido);
  return [s, sigungu].filter(Boolean).join(' ') || null;
}

/**
 * 여러 단지 공고의 단지 시군구들 → 짧은 위치 이름.
 * 모두 같은 시("부천시 소사구"·"부천시 원미구") → "부천시", 둘이면 "광산구·영광군", 셋 이상이면 "구미시 외 2곳"
 */
export function areasLabel(areas: readonly string[] | null | undefined): string | null {
  const list = [...new Set((areas ?? []).map((a) => a.trim()).filter(Boolean))];
  if (list.length === 0) return null;
  if (list.length === 1) return list[0]!;
  const heads = new Set(list.map((a) => a.split(/\s+/)[0]));
  if (heads.size === 1 && list.every((a) => a.includes(' '))) return [...heads][0]!;
  if (list.length === 2) return list.join('·');
  return `${list[0]} 외 ${list.length - 1}곳`;
}

export type RoundKind = 'subscription' | 'document_target_announce' | 'documents' | 'winner' | 'contract' | 'other';

const ROUND_LABEL: Record<RoundKind, string> = {
  subscription: '청약 접수',
  document_target_announce: '서류 제출 대상자 발표',
  documents: '서류 제출',
  winner: '당첨자 발표',
  contract: '계약',
  other: '기타 일정',
};

/** 회차 이름: "청약 접수", 회차 라벨이 있으면 "청약 접수 · 1순위" */
export function roundLabel(kind: RoundKind, label?: string | null): string {
  const base = ROUND_LABEL[kind] ?? ROUND_LABEL.other;
  return label ? `${base} · ${label}` : base;
}

interface Scheduled {
  kind: RoundKind;
  label: string | null;
  starts_at: string | null;
  ends_at: string | null;
}

/**
 * 같은 종류·같은 날짜의 일정이 신청 대상이나 단지마다 되풀이되면 하나로 합친다 (한 공고 안에서만 쓴다).
 * 이름이 여럿이면 "A 외 2". 예전에 저장한 "3회차"는 LH가 준 이름이 아니라 줄 번호라서 버린다.
 */
export function mergeRounds<R extends Scheduled>(rounds: readonly R[], keyOf: (r: R) => string = (r) => `${r.starts_at}|${r.ends_at}`): R[] {
  const groups = new Map<string, { first: R; names: Set<string> }>();
  rounds.forEach((r, i) => {
    const key = r.starts_at || r.ends_at ? `${r.kind}|${keyOf(r)}` : `undated|${i}`;
    const g = groups.get(key) ?? { first: r, names: new Set<string>() };
    if (r.label && !/^\d+회차$/.test(r.label)) g.names.add(r.label);
    groups.set(key, g);
  });
  return [...groups.values()].map(({ first, names }) => {
    const [name] = names;
    return { ...first, label: name === undefined ? null : names.size > 1 ? `${name} 외 ${names.size - 1}` : name };
  });
}

/** 목록 필터의 지역 (짧은 이름) */
export const REGION_OPTIONS = ['서울', '경기', '인천', '부산', '대구', '광주·전남', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '경북', '경남', '제주'] as const;

/** 목록 필터의 주택 유형. words 중 하나가 공급 유형이나 주택 종류에 들어 있으면 그 유형으로 본다 (기관마다 적는 칸이 다르다) */
export const HOME_TYPES = [
  { key: 'happy', label: '행복주택', words: ['행복주택'] },
  { key: 'national', label: '국민임대', words: ['국민임대'] },
  { key: 'permanent', label: '영구임대', words: ['영구임대'] },
  { key: 'public', label: '공공·통합임대', words: ['공공임대'] },
  { key: 'purchase', label: '매입·전세임대', words: ['매입임대', '전세임대', '수요자맞춤형', '희망하우징'] },
  { key: 'jeonse', label: '장기전세·미리내집', words: ['장기전세', '미리내집'] },
  { key: 'private', label: '민간임대·청년안심', words: ['민간임대', '청년안심주택'] },
  { key: 'sale', label: '공공분양', words: ['공공분양', '분양주택', '신혼희망타운'] },
] as const;
export type HomeType = (typeof HOME_TYPES)[number]['key'];

/** 앱 안에서 거를 때(캘린더·지도) 쓰는 유형. 공급 유형·주택 종류로 알 수 없으면 제목에서 찾는다 */
export function homeTypesOf(n: { supplyType: string | null; houseType: string | null; title: string }): HomeType[] {
  const hit = (s: string) => HOME_TYPES.filter((t) => t.words.some((w) => s.includes(w))).map((t) => t.key);
  const own = hit(`${n.supplyType ?? ''} ${n.houseType ?? ''}`);
  return own.length ? own : hit(n.title);
}

/** 그림 위 배지에 쓰는 네 글자 안팎의 유형 이름. 위에서부터 먼저 맞는 것 */
const TYPE_BADGES: readonly [RegExp, string][] = [
  [/미리내집|장기전세주택2/, '미리내집'],
  [/장기전세/, '장기전세'],
  [/신혼희망/, '신혼희망'],
  [/행복주택/, '행복주택'],
  [/국민임대/, '국민임대'],
  [/영구임대/, '영구임대'],
  [/통합공공임대/, '통합임대'],
  [/전세임대/, '전세임대'],
  [/매입임대|수요자맞춤형|희망하우징/, '매입임대'],
  [/공공임대/, '공공임대'],
  [/청년안심/, '청년안심'],
  [/민간임대/, '민간임대'],
  [/분양/, '공공분양'],
];

export function typeBadge(n: { supplyType: string | null; houseType: string | null; title: string }): string | null {
  const find = (s: string) => TYPE_BADGES.find(([re]) => re.test(s))?.[1] ?? null;
  return find(`${n.supplyType ?? ''} ${n.houseType ?? ''}`) ?? find(n.title);
}

/** PostgREST or() 조건. 고른 유형이 없으면 null */
export function homeTypeFilter(keys: readonly HomeType[]): string | null {
  const words = HOME_TYPES.filter((t) => keys.includes(t.key)).flatMap((t) => t.words);
  return words.length ? words.flatMap((w) => [`supply_type.ilike.*${w}*`, `house_type.ilike.*${w}*`]).join(',') : null;
}
