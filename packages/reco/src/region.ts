// 지역 이름 비교. "서울"·"서울시"·"서울특별시"를 같은 시도로, "수원시"는 "수원시 장안구"를 포함하는 것으로 본다.

const SIDO: Array<[RegExp, string]> = [
  // 2026 통합 (DB에 이 이름으로 들어온다). "광주"·"전남"보다 먼저 본다
  [/^전남광주/, '전남광주통합특별시'],
  [/^서울/, '서울특별시'],
  [/^부산/, '부산광역시'],
  [/^대구/, '대구광역시'],
  [/^인천/, '인천광역시'],
  [/^광주/, '광주광역시'],
  [/^대전/, '대전광역시'],
  [/^울산/, '울산광역시'],
  [/^세종/, '세종특별자치시'],
  [/^경기/, '경기도'],
  [/^강원/, '강원특별자치도'],
  [/^(충북|충청북)/, '충청북도'],
  [/^(충남|충청남)/, '충청남도'],
  [/^(전북|전라북)/, '전북특별자치도'],
  [/^(전남|전라남)/, '전라남도'],
  [/^(경북|경상북)/, '경상북도'],
  [/^(경남|경상남)/, '경상남도'],
  [/^제주/, '제주특별자치도'],
];

export function normalizeSido(name: string | null | undefined): string | null {
  const s = name?.trim();
  if (!s) return null;
  return SIDO.find(([re]) => re.test(s))?.[1] ?? s;
}

const SHORT: Record<string, string> = {
  전남광주통합특별시: '광주·전남',
  충청북도: '충북',
  충청남도: '충남',
  전북특별자치도: '전북',
  전라남도: '전남',
  경상북도: '경북',
  경상남도: '경남',
};

/** 화면용 짧은 이름: "경기도" → "경기", "서울특별시" → "서울". 시도가 아니면 그대로 */
export function shortSido(name: string): string {
  const full = normalizeSido(name);
  if (!full || !SIDO.some(([, v]) => v === full)) return name;
  return SHORT[full] ?? full.replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, '');
}

export interface Region {
  sido: string;
  sigungu: string | null;
}

/** "서울특별시 강남구" → { 서울특별시, 강남구 }, "경기 수원시 장안구" → { 경기도, 수원시 장안구 } */
export function parseRegion(text: string): Region | null {
  const [first, ...rest] = text.trim().split(/\s+/);
  const sido = normalizeSido(first);
  if (!sido) return null;
  return { sido, sigungu: rest.length ? rest.join(' ') : null };
}

/** 시군구 a가 b를 포함하거나 같다 ("수원시" ⊇ "수원시 장안구") */
export function sigunguCovers(a: string, b: string): boolean {
  const x = a.replace(/\s+/g, '');
  const y = b.replace(/\s+/g, '');
  return y === x || y.startsWith(x);
}

export type RegionMatch = 'sigungu' | 'sido' | 'none' | 'unknown';

/**
 * 요구 지역(want)과 실제 지역(have)을 비교한다.
 * want가 시도만이면 시도가 같을 때 'sigungu'(완전 일치)로 본다. have의 시군구를 모르면 'unknown'.
 */
export function matchRegion(want: Region, have: { sido: string | null; sigungu: string | null }): RegionMatch {
  const sido = normalizeSido(have.sido);
  if (!sido) return 'unknown';
  if (sido !== want.sido) return 'none';
  if (!want.sigungu) return 'sigungu';
  if (!have.sigungu) return 'unknown';
  return sigunguCovers(want.sigungu, have.sigungu) ? 'sigungu' : 'sido';
}
