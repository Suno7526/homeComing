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
  /** 당첨자 발표. 시각을 못 읽으면 그날 0시, 날짜를 못 읽으면 null */
  winnerAt: string | null;
}

/**
 * 상세 HTML의 본문 이미지 경로(/getFile/…). 하나도 없으면 오류를 낸다.
 * 사이트 점검 안내 화면도 200으로 와서, 빈 목록을 "읽었음"으로 적으면 그 공고를 다시 읽지 않는다 (2026-12-24~28 점검 때 15건).
 */
export function elyesImagePaths(html: string): string[] {
  const paths = [...html.matchAll(/<img[^>]*src="(\/getFile\/[^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));
  if (paths.length === 0) throw new Error('본문 이미지가 없다');
  return paths;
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

/** Tesseract TSV의 낱말 하나 (이미지 좌표) */
export interface OcrWord {
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
}

/** Tesseract `tsv` 출력 → 낱말 (level 5만) */
export function parseOcrTsv(tsv: string): OcrWord[] {
  return tsv
    .split(/\r?\n/)
    .map((l) => l.split('\t'))
    .filter((c) => c[0] === '5' && !!c[11]?.trim())
    .map((c) => ({ x: Number(c[6]), y: Number(c[7]), w: Number(c[8]), h: Number(c[9]), text: c[11]!.trim() }));
}

/** 칸 안의 낱말을 줄로 묶어 붙인 글자 ("26.12.07(월)14시") */
function cellLines(words: OcrWord[], tolerance: number): string[] {
  const rows: { y: number; words: OcrWord[] }[] = [];
  for (const w of [...words].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))) {
    const mid = w.y + w.h / 2;
    const row = rows.find((r) => Math.abs(r.y - mid) <= tolerance);
    if (row) row.words.push(w);
    else rows.push({ y: mid, words: [w] });
  }
  return rows.map((r) => r.words.sort((a, b) => a.x - b.x).map((w) => w.text).join(''));
}

/**
 * "계약신청 안내" 표를 낱말 좌표로 칸별로 나눈다. 발표 칸이 두 줄 사이 가운데에 있으면 줄 단위 OCR은 날짜 줄을 통째로 놓친다.
 * 머리줄(신청기간·신청방법·당첨자 발표·계약체결)이 없으면 null.
 */
export function elyesScheduleCells(words: OcrWord[]): { period: string[]; winner: string[] } | null {
  for (const pub of words.filter((w) => /발표$/.test(w.text))) {
    const row = words.filter((w) => Math.abs(w.y - pub.y) <= pub.h).sort((a, b) => a.x - b.x);
    const winnerHead = row.filter((w) => w.x <= pub.x && w.x > pub.x - pub.w * 3 && /당첨/.test(w.text)).at(-1);
    const periodEnd = row.find((w) => /간$/.test(w.text) && w.x < pub.x);
    const contract = row.find((w) => w.x > pub.x + pub.w * 1.5 && /[계약체결]/.test(w.text));
    if (!winnerHead || !periodEnd || !contract) continue;
    const unit = pub.w; // "발표" 두 글자 너비 = 이 표의 글자 크기
    const body = words.filter((w) => w.y > pub.y + unit * 0.55 && w.y < pub.y + unit * 2.6);
    const headLeft = row[0]!.x;
    const headRight = periodEnd.x + periodEnd.w;
    const left = winnerHead.x - (pub.x + pub.w - winnerHead.x) * 0.35;
    const right = pub.x + pub.w + (contract.x - pub.x - pub.w) * 0.4;
    return {
      period: cellLines(body.filter((w) => w.x < headRight + (headRight - headLeft) * 0.4), unit * 0.2),
      winner: cellLines(body.filter((w) => w.x + w.w / 2 >= left && w.x + w.w / 2 < right), unit * 0.2),
    };
  }
  return null;
}

/** 발표 칸: "26.12.07(월)14시", "2026.12.22(화)" + 다음 줄 "오전10시"·"[16시_개별통보]" */
export function parseElyesWinner(cell: string[], periodEnd: string | null): string | null {
  const i = cell.findIndex((l) => DATE.test(l));
  if (i < 0) return null;
  const m = DATE.exec(cell[i]!)!;
  const day = isoDate(m);
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  // 신청 마감보다 앞이거나 한 달 넘게 뒤면 잘못 읽은 것
  if (!periodEnd) return null;
  const gap = dayNum(day) - dayNum(periodEnd.slice(0, 10));
  if (gap < 0 || gap > 31) return null;
  const rest = [cell[i]!.slice(m.index + m[0].length).replace(/^\s*\([^)]*\)/, ''), cell[i + 1] ?? ''];
  for (const s of rest) {
    const t = /(오전|오후)?\s*(\d{1,2})(?::(\d{2})|\s*시)/.exec(s);
    if (!t) continue;
    const h = Number(t[2]) + (t[1] === '오후' && Number(t[2]) < 12 ? 12 : 0);
    if (h < 24) return kstStart(day, `${pad(String(h))}:${t[3] ?? '00'}`);
  }
  return kstStart(day);
}

/** text: 줄 단위 OCR(주택형 표), words: 낱말 좌표 OCR(신청기간·발표 칸). words가 없으면 기간은 줄에서 읽고 발표일은 비운다 */
export function parseElyesOcr(text: string, near: string | null = null, words: OcrWord[] = []): ElyesOcrResult {
  const cells = elyesScheduleCells(words);
  // 둘째 줄도 날짜로 시작하면 마감일이다 (OCR이 작은 "~"를 자주 놓친다)
  const lines = cells?.period.map((l, i) => (i > 0 && DATE.exec(l)?.index === 0 ? `~${l}` : l)) ?? [];
  const byCell = parseElyesPeriod(['신청기간', ...lines].join('\n'), near);
  const byLine = parseElyesPeriod(text, near);
  // 날짜는 칸별 값이 정확하다. 마감 시각만 놓쳤고 줄에서 읽은 날짜가 같으면 줄의 시각을 쓴다
  const sameDays = byCell && byLine && byCell.startsAt.slice(0, 10) === byLine.startsAt.slice(0, 10) && byCell.endsAt.slice(0, 10) === byLine.endsAt.slice(0, 10);
  const period = sameDays && byCell.endsAt.includes('T23:59:59') ? { ...byCell, endsAt: byLine.endsAt } : (byCell ?? byLine);
  return {
    units: parseElyesUnits(text),
    startsAt: period?.startsAt ?? null,
    endsAt: period?.endsAt ?? null,
    winnerAt: cells ? parseElyesWinner(cells.winner, period?.endsAt ?? null) : null,
  };
}
