// 공고 원문 제목을 화면용 짧은 집 이름으로. 원문은 상세에서 그대로 보여 준다.
// "[정정공고][경남지역본부]26년 4차 신혼·신생아매입임대Ⅰ 예비입주자 모집공고" → "26년 4차 신혼·신생아매입임대Ⅰ"

/** 집 이름이 아니라 공고의 성격·올린 곳을 적은 대괄호 */
const NOISE = /^민간임대$|정정|공고|본부|지사|안내|긴급|재게시|마감/;
/** 꼬리 괄호 중 날짜·기간·자격 완화처럼 이름이 아닌 것 */
const NOISE_TAIL = /\d{2,4}\s*[.\/]\s*\d{1,2}|공고|기간|완화|차\)?$|건설형|매입형/;

export function noticeName(title: string): string {
  let t = title.trim();
  for (let m = /^\[([^\]]+)\]\s*/.exec(t); m; m = /^\[([^\]]+)\]\s*/.exec(t)) {
    const rest = t.slice(m[0].length);
    if (NOISE.test(m[1] ?? '')) t = rest;
    else {
      t = `${m[1]} ${rest}`;
      break;
    }
  }
  // "모집공고" 뒤의 괄호에 단지 이름이 있으면 살린다: "행복주택 예비입주자 모집 공고(구월7단지)"
  const tail = /모집\s*(?:재)?공고문?\s*\(([^()]+)\)\s*$/.exec(t)?.[1]?.trim() ?? null;
  t = t
    .replace(/\s*(?:입주자\s*(?:및|·)\s*)?(?:\(예비\)|예비)?\s*입주(?:자|대기자)\s*(?:추가)?\s*모집.*$/, '')
    .replace(/\s*(?:추가|재|1차|2차)?\s*모집\s*(?:재)?공고.*$/, '')
    .replace(/^20\d{6}[_\s]+/, '')
    .replace(/^20\d{2}(?:년|\s)\s*(?:상반기|하반기)?\s*(?:\d{1,2}월\s*)?/, '')
    .replace(/\s+최초$/, '')
    .replace(/\s*\([^()]*$/, '')
    .trim();
  if (tail && !NOISE_TAIL.test(tail) && !t.includes(tail)) t = `${tail} ${t}`.trim();
  return t.length >= 2 ? t : title.trim();
}
