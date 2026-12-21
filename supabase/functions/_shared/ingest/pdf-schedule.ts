// 공고문 PDF 글자 → 당첨자 발표 일시. 목록·상세에 발표일이 없는 청년안심주택·GH·지방공사 공고를 채운다.
// 실측 (2026-12-22):
//   "■ 당첨자 발표 : 2026.12.24.(목) 17:00"            (대구·청년안심주택)
//   "[당첨자발표]" 다음 줄 "■ 2026.12.24.(목) 17시 이후에 …"  (청년안심주택)
// 다른 단계는 읽지 않는다: "서류제출대상자 발표일", "예비입주자 당첨자 발표", "순번 발표 2027. 3월 중"(날짜 없음).

const WINNER = /당\s*첨\s*자\s*(?:명\s*단\s*)?발\s*표/;
/** 이 말이 "당첨자 발표" 앞에 있으면 다른 단계다 */
const OTHER_STEP = /(예비|서류|대상자|순번|동\s*·?\s*호수)/;
/** 제목 다음 줄을 볼 때, 그 줄이 다른 단계 이야기면 쓰지 않는다 */
const OTHER_LINE = /(발\s*표|접\s*수|신\s*청|계\s*약|서\s*류|입\s*주)/;
const DATE =
  /(20\d{2})\s*[.년\-/]\s*(\d{1,2})\s*[.월\-/]\s*(\d{1,2})\s*일?\s*\.?\s*(?:\(\s*[월화수목금토일]\s*\))?\s*(?:(오전|오후)\s*)?(?:(\d{1,2})\s*(?::\s*(\d{2})|시(?:\s*(\d{1,2})\s*분)?))?/;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** 날짜 하나를 KST ISO로. 시각이 없으면 그날 0시 (다른 출처의 kstStart와 같다) */
function isoOf(m: RegExpExecArray): string | null {
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  let h = m[5] ? Number(m[5]) : 0;
  const mi = m[6] ? Number(m[6]) : m[7] ? Number(m[7]) : 0;
  if (m[4] === '오후' && h < 12) h += 12;
  if (h > 23 || mi > 59) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1) return null;
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:00+09:00`;
}

/**
 * 당첨자 발표 일시 (KST ISO) 또는 null. 같은 줄 "당첨자 발표" 뒤의 날짜, 없으면 제목 바로 다음 두 줄에서 찾는다.
 * minYear·maxYear 밖의 날짜(인용한 지난 공고, 오타)는 버린다.
 */
export function winnerFromNoticeText(text: string, opts: { minYear?: number; maxYear?: number } = {}): string | null {
  const lines = text.split(/\r?\n/);
  const inRange = (iso: string) => {
    const y = Number(iso.slice(0, 4));
    return y >= (opts.minYear ?? 2000) && y <= (opts.maxYear ?? 2100);
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const w = WINNER.exec(line);
    if (!w) continue;
    if (OTHER_STEP.test(line.slice(0, w.index))) continue;
    const after = line.slice(w.index + w[0].length);
    // "당첨자 발표 시 …", "당첨자 발표 후 …" 같은 설명 문장은 건너뛴다
    if (/^\s*(시|후|이후|전|일로부터|일\s*기준)/.test(after)) continue;
    const same = DATE.exec(after);
    if (same) {
      const iso = isoOf(same);
      if (iso && inRange(iso)) return iso;
      continue;
    }
    // 제목만 있는 줄 ("[당첨자발표]", "6. 당첨자 발표 및 계약 안내")
    for (const next of lines.slice(i + 1, i + 3)) {
      if (WINNER.test(next)) break; // 다음 줄이 스스로 "당첨자 발표 : 날짜"면 그 줄 차례에 읽는다
      if (OTHER_LINE.test(next)) break;
      const m = DATE.exec(next);
      if (m) {
        const iso = isoOf(m);
        if (iso && inRange(iso)) return iso;
        break;
      }
    }
  }
  return null;
}
