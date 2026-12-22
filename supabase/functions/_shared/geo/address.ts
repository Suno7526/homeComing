// 공고 단지 주소 → 주소정보누리집 검색어. 공고 주소는 "…593-11번지 일원", "…로 7,대곡역두산위브 202동",
// "…(영암용앙2휴먼시아, 201동)", "[…공급촉진지구]"처럼 덧붙인 말이 많다. 건물 하나를 가리키는 부분만 남긴다.
// 건물번호(지번·건물번호)가 없으면 정확한 위치를 찾을 수 없으므로 null을 돌려준다 → 시군구 단위로만 보여 준다.

// 검색 API 보안 장비가 막는 특수문자·SQL 예약어 (주소정보누리집 "검색어필터링 적용 예시")
const BLOCKED_CHARS = /[%=><]/g;
const SQL_WORDS = /\b(OR|SELECT|INSERT|DELETE|UPDATE|CREATE|DROP|EXEC|UNION|FETCH|DECLARE|TRUNCATE)\b/gi;

/** 건물번호·지번 바로 앞에 오는 말: 도로명(로·길) 또는 법정동·리(동·가·리) */
const NAME = /[가-힣\d](로|길|동|가|리)$/;
const NUMBER = /^(산)?(\d+)(?:-(\d+))?$/;

export interface AddressTarget {
  /** 도로명 또는 동·리 이름 */
  name: string;
  isRoad: boolean;
  mountain: boolean;
  main: number;
  sub: number;
}

/** 정리한 검색어의 마지막 두 토큰 → 확인할 이름과 번호 */
export function addressTarget(query: string): AddressTarget | null {
  const tokens = query.split(' ');
  const m = NUMBER.exec(tokens.at(-1) ?? '');
  const name = tokens.at(-2);
  if (!m || !name || !NAME.test(name)) return null;
  return { name, isRoad: /(로|길)$/.test(name), mountain: m[1] === '산', main: Number(m[2]), sub: Number(m[3] ?? 0) };
}

/**
 * "…633번지 일원", "…173-1 외 1필지"는 사업지의 대표 지번이라 그 지번을 묻는다 (사업지 안의 한 점).
 * 번호 없이 지구·블록만 있으면("동탄2지구 A58BL") null.
 */
export function geocodeQuery(address: string | null | undefined): string | null {
  if (!address) return null;
  // 괄호 안(법정동, 단지명, "세교2지구 M1블록")은 참고 항목이라 판단에 쓰지 않는다. 닫는 괄호가 없으면 끝까지
  const s = address
    .normalize('NFC')
    .replace(/\([^)]*\)?/g, ' ')
    .replace(/\[[^\]]*\]?/g, ' ')
    .replace(/,.*$/, ' ') // ", 202동", ",대곡역두산위브"
    .replace(/(\d)\s*(번지|일원|일대)/g, '$1 ')
    .replace(BLOCKED_CHARS, ' ')
    .replace(SQL_WORDS, ' ')
    .replace(/([가-힣]동)\s+(\d가)(?=\s)/g, '$1$2') // "인현동 2가" → "인현동2가"
    .replace(/([가-힣]로)\s+(\d+길)(?=\s)/g, '$1$2') // "강서로 56길" → "강서로56길"
    .replace(/([가-힣](?:로|\d길|동|리|\d가))(산?\d+(?:-\d+)?)(?=\s|외|$)/g, '$1 $2') // "천천동81-1" → "천천동 81-1"
    .replace(/(\d)외(?=\s*\d)/g, '$1 ')
    .replace(/\s산\s+(?=\d)/g, ' 산')
    .replace(/\s+/g, ' ')
    .trim();

  // 이름 바로 뒤의 첫 번호까지만 쓴다. 뒤에 남은 말("202동", "30-14" 반복, "외 1필지")은 버린다
  const tokens = s.split(' ');
  const at = tokens.findIndex((t, i) => i >= 2 && NUMBER.test(t) && NAME.test(tokens[i - 1]!));
  return at < 0 ? null : tokens.slice(0, at + 1).join(' ');
}

/** 2026-07 인천 구 개편(중·동·서구 → 제물포·영종·서해·검단구) 전 이름이면 구를 뺀 검색어 */
export function withoutRenamedGu(query: string): string | null {
  const m = /^(인천(?:광역시|시)?) (?:중구|동구|서구|서해구) (.+)$/.exec(query);
  return m ? `${m[1]} ${m[2]}` : null;
}
