// 롯데 엘리스 공고 이미지의 OCR 글자 → 주택형별 보증금·월세·세대수와 신청기간.
// OCR은 Edge Function 밖(scripts/elyes-ocr, GitHub Actions)에서 돈다. 이 파일은 글자만 받는 순수 함수라 Jest로 검사한다.
// 공고 이미지는 같은 틀이다: "임대조건" 표(타입·보증금·월 임대료·세대수) → "계약신청 안내" 표(신청기간·신청방법·당첨자 발표·계약체결).
// OCR 글자는 저장하지 않는다. 읽은 값만 저장한다.
import { kstEnd, kstStart } from './parse.ts';

export interface ElyesOcrUnit {
  /** 타입 이름 "59B", "16", "B". OCR이 알아볼 수 없게 읽으면 null */
  name: string | null;
  deposit: number;
  rentMin: number | null;
  rentMax: number | null;
  /** 표에 세대수 칸이 없으면 null */
  households: number | null;
}

export interface ElyesOcrResult {
  units: ElyesOcrUnit[];
  /** KST ISO. 못 읽으면 null */
  startsAt: string | null;
  endsAt: string | null;
}

/** 금액: "36,500,000", "1,000만", OCR이 쉼표를 점으로 읽은 "1.500만" */
const MONEY = /(\d{1,3}(?:[,.]\d{3})+|\d{1,4})(\s*만)?/g;
const toNum = (s: string) => Number(s.replace(/[,.]/g, ''));
const moneyOf = (m: RegExpMatchArray) => toNum(m[1]!) * (m[2] ? 10_000 : 1);
/** 금액으로 볼 만한 것: 자릿수 구분이 있거나 "만" 단위 */
const isMoney = (m: RegExpMatchArray) => /[,.]/.test(m[1]!) || !!m[2];
/** 타입 이름: "59B", "16", "B", "A1" */
const TYPE_NAME = /^(?:\d{2,3}[A-Z]?|[A-Z]{1,2}\d?)$/;

/** 타입 낱말 → 이름. 200 넘는 세 자리("438")는 B를 8로 읽은 것 → "43B", 그 밖은 알 수 없음(null) */
function typeName(word: string): string | null {
  if (!TYPE_NAME.test(word)) return null;
  if (/^\d{3}$/.test(word) && Number(word) > 200) return word.endsWith('8') ? `${word.slice(0, 2)}B` : null;
  return word;
}

/** 표 머리: OCR이 "보증금"을 "보중금·보풍금"으로 읽기도 한다 */
const UNIT_HEADER = /보.금/;
const RENT_HEADER = /임대료/;

interface Columns {
  /** 세대수 칸이 있는지, 보증금보다 앞인지 */
  households: 'none' | 'before' | 'after';
}

function parseUnitRow(line: string, cols: Columns): ElyesOcrUnit | null {
  const amounts = [...line.matchAll(MONEY)];
  const depositIdx = amounts.findIndex((m) => isMoney(m) && moneyOf(m) >= 1_000_000);
  if (depositIdx < 0) return null;
  const depositM = amounts[depositIdx]!;
  const deposit = moneyOf(depositM);
  const before = line.slice(0, depositM.index);
  // 타입: 줄 첫 낱말 (OCR 잡음 "-", "|"는 건너뛴다)
  const first = before.replace(/^[\s\-|:ㆍ·]+/, '').split(/[\s|:]+/)[0] ?? '';
  const name = typeName(first);
  // 월 임대료: 보증금 뒤 첫 금액, "576,000~623,000" 같은 범위
  const rentMs = amounts.slice(depositIdx + 1).filter(isMoney);
  const rentM = rentMs[0];
  const rentMin = rentM ? moneyOf(rentM) : null;
  const after = rentM ? line.slice(rentM.index! + rentM[0].length) : '';
  const range = /^\s*~\s*/.test(after) && rentMs[1] ? moneyOf(rentMs[1]) : null;
  const rentMax = range ?? rentMin;
  if (rentMin !== null && rentMin >= deposit) return null;
  if (rentMin === null && !name) return null;
  // 세대수: 보증금 앞 칸이면 보증금 바로 앞의 작은 정수, 뒤 칸이면 월세 다음 작은 정수
  let households: number | null = null;
  const small = /(?:^|[\s|:])(\d{1,3})(?=[\s|:]|$)/g;
  if (cols.households === 'before') {
    const hits = [...before.slice(first.length).matchAll(small)];
    households = hits.length ? Number(hits[hits.length - 1]![1]) : null;
  } else if (cols.households === 'after' && rentM) {
    const tail = range !== null ? line.slice(rentMs[1]!.index! + rentMs[1]![0].length) : after;
    const h = small.exec(tail);
    households = h ? Number(h[1]) : null;
  }
  return { name, deposit, rentMin, rentMax, households };
}

/** "임대조건" 표: 머리줄 다음부터 금액이 있는 줄 (표가 끝나면 멈춘다) */
export function parseElyesUnits(text: string): ElyesOcrUnit[] {
  const lines = text.split(/\r?\n/);
  const head = lines.findIndex((l) => UNIT_HEADER.test(l) && RENT_HEADER.test(l));
  if (head < 0) return [];
  const header = lines[head]!;
  const hh = /세대\s*수/.exec(header);
  const dep = UNIT_HEADER.exec(header)!;
  const cols: Columns = { households: !hh ? 'none' : hh.index < dep.index ? 'before' : 'after' };
  const out: ElyesOcrUnit[] = [];
  let misses = 0;
  for (const line of lines.slice(head + 1, head + 30)) {
    if (!line.trim()) continue;
    const row = parseUnitRow(line, cols);
    if (row) {
      out.push(row);
      continue;
    }
    // 표 다음 줄(※ 안내문)에서 멈춘다. 표 앞 잡음 줄은 두 줄까지 건너뛴다
    if (out.length > 0 || ++misses >= 3) break;
  }
  return out;
}

/** "2026.12.18", "26.12.18", "'26.12.18" */
const DATE = /[‘'’]?((?:20)?\d\d)\.\s*(\d{1,2})\.\s*(\d{1,2})/;
const pad = (n: string) => n.padStart(2, '0');
const year = (y: string) => (y.length === 2 ? `20${y}` : y);
const isoDate = (m: RegExpExecArray) => `${year(m[1]!)}-${pad(m[2]!)}-${pad(m[3]!)}`;

/** 날짜 바로 뒤의 시각 "(금) 18:00", "09시" */
function timeAfter(s: string): string | null {
  const m = /^\s*(?:\([^)]{0,3}\))?\s*(\d{1,2})(?::(\d{2})|시)/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  if (h > 24) return null;
  return `${pad(String(h))}:${m[2] ?? '00'}`;
}

/** "[10~15시]", "09시 ~ 18시까지", "09:00~18:00" (줄 맨 앞, 신청기간 칸) */
function timeRange(line: string): { from: string; to: string } | null {
  const m =
    /^\W*(\d{1,2})(?::(\d{2}))?\s*시?\s*~\s*(\d{1,2})(?::(\d{2}))?\s*시/.exec(line) ??
    /^\W*(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})/.exec(line);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[3])];
  if (a > 24 || b > 24 || b < a) return null;
  return { from: `${pad(String(a))}:${m[2] ?? '00'}`, to: `${pad(String(b))}:${m[4] ?? '00'}` };
}

const dayNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;

/**
 * "계약신청 안내" 표의 신청기간: 머리줄 아래에서 줄 맨 앞(첫 칸)에 오는 날짜가 시작.
 * 다음 줄이 "~ 2026.12.20(일) 18:00"이면 끝, "09시 ~ 18시"·"[10~15시]"면 하루짜리의 시각.
 * 옆 칸(당첨자 발표·계약체결) 날짜는 줄 맨 앞이 아니라서 쓰지 않는다. near(게시일)에서 60일 넘게 떨어지면 버린다.
 */
export function parseElyesPeriod(text: string, near: string | null = null): { startsAt: string; endsAt: string } | null {
  const lines = text.split(/\r?\n/);
  const head = lines.findIndex((l) => /^\W*(신청|접수)\s*기간/.test(l));
  if (head < 0) return null;
  for (let i = head + 1; i < Math.min(lines.length, head + 4); i++) {
    const line = lines[i]!;
    const m = DATE.exec(line);
    if (!m || m.index > 6) continue;
    const start = isoDate(m);
    let rest = line.slice(m.index + m[0].length);
    let startTime = timeAfter(rest);
    let end: string | null = null;
    let endTime: string | null = null;
    // 같은 줄 "~ 2026.12.20" 또는 "~ 12.20"
    const sameLine = /^\s*(?:\([^)]{0,3}\))?\s*(?:\d{1,2}(?::\d{2}|시)\s*)?~\s*((?:(?:20)?\d\d\.\s*)?\d{1,2}\.\s*\d{1,2})/.exec(rest);
    if (sameLine) {
      const parts = sameLine[1]!.split('.').map((s) => s.trim()).filter(Boolean);
      end = parts.length === 3 ? `${year(parts[0]!)}-${pad(parts[1]!)}-${pad(parts[2]!)}` : `${year(m[1]!)}-${pad(parts[0]!)}-${pad(parts[1]!)}`;
      rest = rest.slice(sameLine.index + sameLine[0].length);
      endTime = timeAfter(rest);
    }
    const next = lines[i + 1] ?? '';
    const nextEnd = /^\W{0,3}~\s*[‘'’]?((?:20)?\d\d)\.\s*(\d{1,2})\.\s*(\d{1,2})/.exec(next);
    if (!end && nextEnd) {
      end = isoDate(nextEnd);
      endTime = timeAfter(next.slice(nextEnd.index + nextEnd[0].length));
    }
    if (!end) {
      // 하루짜리: 다음 줄 첫 칸의 시각 범위
      end = start;
      const tr = timeRange(next);
      if (tr) {
        startTime = startTime ?? tr.from;
        endTime = tr.to;
      }
    }
    const span = dayNum(end) - dayNum(start);
    if (span < 0 || span > 60) return null;
    if (near && Math.abs(dayNum(start) - dayNum(near)) > 60) return null;
    return { startsAt: kstStart(start, startTime)!, endsAt: kstEnd(end, endTime)! };
  }
  return null;
}

export function parseElyesOcr(text: string, near: string | null = null): ElyesOcrResult {
  const period = parseElyesPeriod(text, near);
  return { units: parseElyesUnits(text), startsAt: period?.startsAt ?? null, endsAt: period?.endsAt ?? null };
}
