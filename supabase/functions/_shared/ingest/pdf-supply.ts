// 공고문 PDF 글자에서 이번에 모집하는 세대(호·명) 수를 읽는다. 상세·게시판에 세대수가 없는 공고(지방공사·청년안심주택·GH)에만 쓴다.
// 1) 문장: "공급대상 주택 : 총 389호", "모집호수 : 12세대"
// 2) 청년안심주택 [공급현황] 표의 "합 계 3"
// 3) 지방공사 공급 표: 머리에 "금회 모집"·"모집할 예비자 수"·"예비입주자 모집호수" 칸이 있으면 줄마다 마지막 정수 칸을 더한다.
//    "총계" 줄이 있으면 그 값과 합이 같을 때만 쓴다.

const num = (s: string) => Number(s.replace(/,/g, ''));
const sane = (n: number) => (Number.isInteger(n) && n > 0 && n < 20_000 ? n : null);

const SENTENCE = [
  /공급\s*대상\s*주택\s*[:：]\s*총\s*([\d,]+)\s*(?:호|세대)/,
  /모집\s*(?:세대수?|호수|인원)\s*[:：]\s*총?\s*([\d,]+)\s*(?:호|세대|명)/,
];

const RECRUIT_HEADER = /금회\s*모집|모집할\s*예비(?:입주)?자\s*수|예비입주자\s*모집호수/g;
/** 정수·"-" 칸이 3개 이상 이어지고, 줄 끝이거나 바로 뒤가 면적(소수)인 꼴 */
const INT_RUN = /(?:^|\s)((?:\d{1,4}|-)(?:\s+(?:\d{1,4}|-)){2,})(?=\s*$|\s+\d{1,3}\.\d{2,})/;

function fromSupplyTable(text: string): number | null {
  // 표가 쪽을 넘어가면 머리가 되풀이된다. 머리마다 읽어 더하고, 합이 같은 표가 또 나오면(요약 + 상세) 한 번만 센다.
  // "금회 모집 예비입주자는 …" 같은 안내문은 뒤에 표 줄이 없어 저절로 빠진다
  const sums: number[] = [];
  let end = 0;
  for (const head of text.matchAll(RECRUIT_HEADER)) {
    if (head.index < end) continue;
    const t = readTable(text.slice(head.index));
    if (!t) continue;
    if (t.sum === null) return null;
    if (!sums.includes(t.sum)) sums.push(t.sum);
    end = head.index + t.length;
  }
  return sane(sums.reduce((a, b) => a + b, 0));
}

/** 머리 바로 뒤의 표 하나. 표 줄이 없으면 null, 총계와 합이 다르면 sum: null */
function readTable(text: string): { sum: number | null; length: number } | null {
  let total: number | null = null;
  let sum = 0;
  let rows = 0;
  let misses = 0;
  let length = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    // 표가 끝나면(■ 다음 항목) 멈춘다
    if (rows > 0 && /^(■|※|•|\*|\d+\.\s*[가-힣])/.test(line)) break;
    length += raw.length + 1;
    const run = INT_RUN.exec(line)?.[1];
    if (!run) {
      if (rows === 0 && ++misses > 45) return null;
      continue;
    }
    const last = run.split(/\s+/).pop() ?? '-';
    const v = last === '-' ? 0 : Number(last);
    if (/^(총\s*계|합\s*계|소\s*계)/.test(line)) {
      total = v;
      continue;
    }
    sum += v;
    rows += 1;
  }
  if (rows === 0) return null;
  return { sum: total !== null && total !== sum ? null : sum, length };
}

function fromStatusTable(text: string): number | null {
  const at = text.indexOf('[공급현황]');
  if (at < 0) return null;
  const table = text.slice(at, at + 3_000).split(/\n\s*\[/)[0] ?? '';
  const m = /(?:^|\n)\s*합\s*계\s+([\d,]+)\s*(?:세대|호)?\s*(?:\n|$)/.exec(table);
  return m ? sane(num(m[1] ?? '')) : null;
}

export function supplyFromNoticeText(raw: string): number | null {
  // [공급현황] 표가 있으면(청년안심주택) 본문의 세대수는 단지 전체 수라 쓰지 않는다
  if (raw.includes('[공급현황]')) return fromStatusTable(raw);
  for (const re of SENTENCE) {
    const m = re.exec(raw);
    const n = m ? sane(num(m[1] ?? '')) : null;
    if (n !== null) return n;
  }
  return fromSupplyTable(raw);
}
