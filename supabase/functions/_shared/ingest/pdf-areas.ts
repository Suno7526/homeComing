// 공고문 PDF·주택목록 엑셀에서 공급 위치(시군구)를 읽는다. 지방공사·GH처럼 목록·상세에 주소가 없는 공고용 (pipeline.ts runAreaFile).
// 실측 (2026-12-21): 울산 "1. 단지개요 : 울산광역시 북구 율동로 68", 대전 청년매입임대 주택목록.xlsx "서구 유등로465번길 61(…, 탄방동, 청년임대)".
// 공고문에는 접수처·공사 주소("우편접수: 대전광역시 중구 중앙로 118 대전도시공사")도 있어서, 단지·소재지 줄만 보고 접수·공사 줄은 뺀다.
// 글자·파일은 저장하지 않는다 (시군구 이름만).
import { areaSigungu, sidoFull } from './lh.ts';

const SIDO_WORD =
  '(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청북도|충청남도|전라북도|전라남도|경상북도|경상남도)[가-힣]*';
const ROAD = '[가-힣0-9]{1,15}(?:로|길|동|읍|면|리)';
/** "울산광역시 북구 율동로 68", "경기도 고양시 덕양구 원흥동" */
const FULL_ADDRESS = new RegExp(`${SIDO_WORD}\\s+[가-힣]{1,5}(?:시|군|구)(?:\\s+[가-힣]{1,4}구)?\\s+${ROAD}`, 'g');
/** 주택목록 칸: 시도 없이 "서구 유등로465번길 61(…)" 로 시작해도 된다 */
const LIST_CELL = new RegExp(`^(?:${SIDO_WORD}\\s+)?[가-힣]{1,5}(?:시|군|구)(?:\\s+[가-힣]{1,4}구)?\\s+${ROAD}`);

/** 단지 위치를 말하는 줄 */
const SITE_LINE = /(단지|소\s*재\s*지|위치|아파트|주택|세대|현장|\d+\s*개동|번지)/;
/** 표 머리 줄 ("단지명 단지 위치 건설호수 …"). 아래 줄들은 키워드 없이 주소만 있어도 단지 주소로 본다 */
const SITE_HEADER = /(단지\s*위치|소\s*재\s*지|공급\s*위치|주택\s*위치|건설\s*위치|단지\s*개요)/;
const TABLE_ROWS = 15;
/** 접수처·공사 사무실 주소 줄 */
const OFFICE_LINE = /(접수|도시공사|개발공사|주택공사|공사\s*\d|본사|청사|사무소|센터|허가증|주\s*소\s*[:：]?\s*$|오시는)/;

/** 많이 나온 순(같으면 먼저 나온 순) */
function ranked(list: string[]): string[] {
  const count = new Map<string, number>();
  for (const a of list) count.set(a, (count.get(a) ?? 0) + 1);
  return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!);
}

function sameSido(address: string, sido: string | null): boolean {
  const s = sidoFull(address);
  return !sido || !s || s === sido || (sido === '전남광주통합특별시' && /^(광주|전남|전라남)/.test(address));
}

/** 공고문 글자 → 단지 시군구들. sido를 주면 다른 시도 주소는 뺀다 */
export function areasFromNoticeText(text: string, sido: string | null): string[] {
  const found: string[] = [];
  const lines = text.split(/\n/);
  // 접수처·공사 줄에 나온 주소는 다른 줄(표 안 괄호 등)에 다시 나와도 뺀다
  const key = (a: string) => a.replace(/\s+/g, '');
  const offices = new Set(lines.filter((l) => OFFICE_LINE.test(l)).flatMap((l) => [...l.matchAll(FULL_ADDRESS)].map((m) => key(m[0]))));
  let table = 0;
  for (const line of lines) {
    if (SITE_HEADER.test(line)) table = TABLE_ROWS;
    else if (table > 0) table -= 1;
    if ((!SITE_LINE.test(line) && table === 0) || OFFICE_LINE.test(line)) continue;
    for (const m of line.matchAll(FULL_ADDRESS)) {
      if (!sameSido(m[0], sido) || offices.has(key(m[0]))) continue;
      const area = areaSigungu(m[0]);
      if (area) found.push(area);
    }
  }
  return ranked(found);
}

/** 주택목록 칸들 → 시군구들 (많이 나온 순) */
export function areasFromListCells(cells: readonly string[], sido: string | null): string[] {
  const found: string[] = [];
  for (const raw of cells) {
    const cell = raw.trim();
    const m = LIST_CELL.exec(cell);
    if (!m || !sameSido(m[0], sido)) continue;
    const area = areaSigungu(m[0]);
    if (area) found.push(area);
  }
  return ranked(found);
}

const XML_ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function xmlText(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (XML_ENTITY[e] ?? ''),
  );
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** zip 안의 파일들 (이름 → 내용). 중앙 디렉터리만 믿는다. 깨졌으면 빈 Map */
async function unzip(bytes: Uint8Array, want: (name: string) => boolean): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return out;
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let i = 0; i < count && p + 46 <= bytes.length; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name) || local + 30 > bytes.length) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) out.set(name, data);
    else if (method === 8) out.set(name, await inflateRaw(data));
  }
  return out;
}

/** xlsx → 글자 칸들 (공유 문자열 + 시트 안 inline 문자열). 숫자 칸은 뺀다 */
export async function xlsxCells(bytes: Uint8Array): Promise<string[]> {
  const files = await unzip(bytes, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const dec = new TextDecoder();
  const cells: string[] = [];
  for (const [name, data] of files) {
    const xml = dec.decode(data);
    const items = name.endsWith('sharedStrings.xml') ? xml.match(/<si>[\s\S]*?<\/si>/g) : xml.match(/<is>[\s\S]*?<\/is>/g);
    for (const item of items ?? []) {
      const text = [...item.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => xmlText(m[1] ?? '')).join('');
      if (text.trim()) cells.push(text);
    }
  }
  return cells;
}

/** xlsx → 시트의 줄마다 칸 값(글자·숫자 모두 글자로). 빈 칸은 '' */
export async function xlsxRows(bytes: Uint8Array): Promise<string[][]> {
  const files = await unzip(bytes, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const dec = new TextDecoder();
  const textOf = (xml: string) => [...xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => xmlText(m[1] ?? '')).join('');
  const shared = (dec.decode(files.get('xl/sharedStrings.xml') ?? new Uint8Array()).match(/<si>[\s\S]*?<\/si>/g) ?? []).map(textOf);
  const rows: string[][] = [];
  for (const [name, data] of files) {
    if (name.endsWith('sharedStrings.xml')) continue;
    for (const row of dec.decode(data).match(/<row[ >][\s\S]*?<\/row>/g) ?? []) {
      const cells: string[] = [];
      for (const c of row.matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const col = /r="([A-Z]+)\d+"/.exec(c[1] ?? '')?.[1];
        if (!col) continue;
        const at = [...col].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        if (at > 200) continue;
        const v = /<v>([^<]*)<\/v>/.exec(c[2] ?? '')?.[1];
        while (cells.length < at) cells.push('');
        cells[at] = /t="s"/.test(c[1] ?? '') ? (shared[Number(v)] ?? '') : /<is>/.test(c[2] ?? '') ? textOf(c[2] ?? '') : xmlText(v ?? '');
      }
      rows.push(cells);
    }
  }
  return rows;
}
