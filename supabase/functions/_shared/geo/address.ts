// 공고 단지 주소 → 주소정보누리집 검색어. 공고 주소는 "…593-11번지 일원", "…로 7,대곡역두산위브 202동",
// "…(영암용앙2휴먼시아, 201동)", "[…공급촉진지구]"처럼 덧붙인 말이 많다. 건물 하나를 가리키는 부분만 남긴다.
// 건물번호(지번·건물번호)가 없으면 정확한 위치를 찾을 수 없으므로 null을 돌려준다 → 시군구 단위로만 보여 준다.

// 검색 API 보안 장비가 막는 특수문자·SQL 예약어 (주소정보누리집 "검색어필터링 적용 예시")
const BLOCKED_CHARS = /[%=><]/g;
const SQL_WORDS = /\b(OR|SELECT|INSERT|DELETE|UPDATE|CREATE|DROP|EXEC|UNION|FETCH|DECLARE|TRUNCATE)\b/gi;

/** 넓은 땅을 가리키는 말. 이 말이 있으면 한 건물이 아니라 지구·블록이다 */
const AREA_WORDS = /(일원|일대|일단|외\s*\d+\s*필지|\d+\s*필지|지구|블록|\bBL\b|\d+BL)/i;

export function geocodeQuery(address: string | null | undefined): string | null {
  if (!address) return null;
  // 괄호 안(법정동, 단지명, "세교2지구 M1블록")은 참고 항목이라 판단에 쓰지 않는다. 닫는 괄호가 없으면 끝까지
  let s = address
    .normalize('NFC')
    .replace(/\([^)]*\)?/g, ' ')
    .replace(/\[[^\]]*\]?/g, ' ')
    .replace(/,.*$/, ' '); // ", 202동", ",대곡역두산위브"
  if (AREA_WORDS.test(s)) return null;

  s = s
    .replace(/(\d)\s*번지/g, '$1')
    .replace(BLOCKED_CHARS, ' ')
    .replace(SQL_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 마지막 숫자 토큰(건물번호·지번) 뒤에 남은 말("202동", "30-14" 반복 등)은 버린다
  const tokens = s.split(' ');
  let last = -1;
  tokens.forEach((t, i) => {
    if (/^(산\s*)?\d+(-\d+)?$/.test(t)) last = i;
  });
  if (last < 2) return null; // 시도 + 시군구 + … + 번호 최소 3토큰
  return tokens.slice(0, last + 1).join(' ');
}
