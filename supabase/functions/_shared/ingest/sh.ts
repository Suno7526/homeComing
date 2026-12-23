// 서울주택도시개발공사(SH) "공고 및 공지 > 모집공고" 게시판 어댑터 (www.i-sh.co.kr).
// robots.txt는 `User-agent: *`에 이 게시판 경로를 막지 않는다 (AI 학습 크롤러는 사이트 전체 차단 — 우리는 해당 없음, docs/board-review.md).
// 목록: POST list.do (page, isRecrnoti=Y), 서버 렌더링 HTML, 쪽당 10건. 상세: GET view.do?seq=N.
// zip9home ShCollector를 옮기면서 보완:
//  - 접수기간만이 아니라 본문 "■ 라벨 : 값"의 서류제출·서류심사대상자 발표·당첨자 발표·계약도 회차로, 시각("10 시", "17시 이후")까지 읽는다
//  - 당첨자 발표·서류심사대상자 발표·임대상가·일정 연기 안내 글은 거른다 (zip9home은 모두 공고로 넣었다)
//  - 자치구를 제목·본문에서 찾는다, 공급 호수·문의처·첨부 이름과 미리보기 링크를 저장한다
// 첨부 파일은 내려받지 않는다 (링크만).
import { extractEligibility } from '../eligibility/extract.ts';
import { cleanText, inferSchedule, parseDate, parseNumber } from './parse.ts';
import { fileKind, ghCategory, span, toRound } from './gh.ts';
import { bulletFields, htmlText, parseSocoRange, seoulGuIn, type SocoRange } from './soco.ts';
import type { FilePayload, NoticePayload, RoundKind, RoundPayload, UnitPayload } from './types.ts';

export const SH_ORIGIN = 'https://www.i-sh.co.kr';
export const SH_BOARD = `${SH_ORIGIN}/main/lay2/program/S1T294C297/www/brd/m_247/`;
/** list.do에 함께 보내는 값: 모집공고만, 분류 전체 */
export const SH_LIST_FORM = { isRecrnoti: 'Y', multi_itm_seq: '0', itm_seq_1: '0' } as const;

export interface ShListItem {
  seq: string;
  title: string;
  department: string | null;
  posted: string | null;
}

export interface ShListPage {
  items: ShListItem[];
  /** "[1/47페이지]"의 47. 못 읽으면 null */
  totalPages: number | null;
}

export const shDetailUrl = (seq: string) => `${SH_BOARD}view.do?seq=${encodeURIComponent(seq)}`;

/** 목록 한 쪽. 행: 번호 · 제목(a onclick getDetailView('seq')) · 담당부서 · 등록일 · 조회수 */
export function parseShList(html: string): ShListPage {
  const items: ShListItem[] = [];
  for (const m of html.matchAll(/getDetailView\('(\d+)'\)[^>]*>([\s\S]*?)<\/a>([\s\S]*?)<\/tr>/g)) {
    const title = cleanText(htmlText(m[2]).replace(/^NEW\s+/, ''));
    if (!title) continue;
    const rest = m[3] as string;
    const department = cleanText(htmlText(/<td>([\s\S]*?)<\/td>/.exec(rest)?.[1] ?? ''));
    const posted = parseDate(/<td class="num">\s*(\d{4}-\d{2}-\d{2})/.exec(rest)?.[1]);
    if (!items.some((i) => i.seq === m[1])) items.push({ seq: m[1] as string, title, department, posted });
  }
  const pages = /\[\s*\d+\s*\/\s*(\d+)\s*페이지\s*\]/.exec(html)?.[1];
  return { items, totalPages: pages ? Number(pages) : null };
}

/**
 * 모집공고 게시판에도 당첨자 발표·서류심사대상자 발표·접수 결과·상가 공고·일정 연기 안내가 섞여 있다.
 * 입주자를 모으는 글만 남긴다 ("1순위 청약접수 결과 및 2순위 청약접수 안내"처럼 새 접수를 알리는 글은 남긴다).
 */
export function isShRecruit(title: string): boolean {
  const t = title.replace(/\s+/g, '');
  if (/당첨자|예비자발표|대상자발표|합격자|임대상가|상가|연기안내|개찰|채용/.test(t)) return false;
  if (/청약접수안내/.test(t)) return true;
  if (/결과/.test(t)) return false;
  return /모집|공급공고|청약/.test(t);
}

/** 제목의 주택 유형. 목록 순서가 우선 (구체적인 이름을 앞에) */
const KINDS = ['청년안심주택', '장기안심주택', '장기전세주택2', '장기전세', '행복주택', '국민임대', '영구임대', '재개발임대', '희망하우징', '공공기숙사',
  '기숙사형 청년주택', '미리내집', '공공한옥', '두레주택', '협동조합주택', '사회주택', '의료안심주택', '도시형생활주택', '전세임대', '든든주택',
  '청년 매입임대', '다자녀 매입임대', '신혼·신생아 매입임대', '매입임대', '수요자맞춤형', '토지임대부 분양주택', '분양주택', '지원주택'];

export function shHouseType(title: string): string | null {
  const t = title.replace(/\s+/g, '');
  return KINDS.find((k) => t.includes(k.replace(/\s+/g, ''))) ?? null;
}

export interface ShDetail {
  rounds: RoundPayload[];
  supplyCount: number | null;
  sigungu: string | null;
  contact: string | null;
  files: FilePayload[];
  /** 글 본문 글자 (자격 조건 추출용, 저장하지 않는다) */
  text: string;
}

/** "2026.12.14.( 월 ) 10 시", "오후 2시 30분", "2026.12.24.(목) 까지" → parseSocoRange가 읽는 꼴 */
export function shDateText(value: string): string {
  let v = value
    .replace(/\(\s*([월화수목금토일])\s*\)/g, '($1)')
    .replace(/(\d{4}|\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\./g, '$1.$2.$3.')
    .replace(/오후\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/g, (_, h: string, mi?: string) => `${Number(h) < 12 ? Number(h) + 12 : h}:${(mi ?? '00').padStart(2, '0')}`)
    .replace(/오전\s*(?=\d)/g, '')
    .replace(/(\d{1,2})\s*시\s*(\d{1,2})\s*분/g, (_, h: string, mi: string) => `${h}:${mi.padStart(2, '0')}`)
    .replace(/(\d{1,2})\s*시(?![간작])/g, '$1:00');
  // 끝만 있는 "2026.12.24.(목) 까지"
  if (!/~/.test(v) && /까지/.test(v.slice(0, 40))) v = `~ ${v}`;
  return v.trim();
}

const DATE_AT = /[‘'’]?\s*(?:\d{4}|\d{2})\.\s*\d{1,2}\.\s*\d{1,2}/;

/** 값 맨 앞이 날짜가 아니면 ("○ 인터넷 : 2026.…", "(1순위) 2026.…") 날짜가 나오는 조각마다 범위를 읽어 합친다 */
function rangeIn(value: string): SocoRange | null {
  const v = shDateText(value);
  const direct = parseSocoRange(v);
  if (direct) return direct;
  const ranges: SocoRange[] = [];
  for (const part of v.split(/[○◦•]|\s-\s/)) {
    const at = part.search(DATE_AT);
    if (at < 0) continue;
    const head = part.slice(0, at);
    const r = parseSocoRange((/~\s*$/.test(head) ? '~ ' : '') + part.slice(at));
    if (r) ranges.push(r);
  }
  return span(ranges);
}

function fieldKind(label: string): RoundKind | null {
  if (/발표/.test(label)) {
    if (/서류(심사|제출)?대상자/.test(label)) return 'document_target_announce';
    if (/당첨|입주대상자|예비입주자|선정/.test(label)) return 'winner';
    return null;
  }
  if (/계약/.test(label)) return 'contract';
  if (/서류/.test(label) && /제출|접수/.test(label)) return 'documents';
  if (/문의|자격|방법|장소|처$|대상|결과/.test(label)) return null;
  if (/접수|청약|신청(기간|일)/.test(label)) return 'subscription';
  return null;
}

/** ■ 표시가 없는 글: 본문에서 "접수기간"·"청약접수" 뒤 200자 안의 첫 날짜부터 읽는다 */
function looseSubscription(text: string): Omit<RoundPayload, 'sort_order'> | null {
  const m = /(인터넷\s*청약\s*접수|청약\s*접수|접수\s*기간|신청\s*기간|접수\s*일정?)\s*[:：]?/.exec(text);
  if (!m) return null;
  const after = text.slice(m.index + m[0].length, m.index + m[0].length + 200);
  const range = rangeIn(after.replace(/(서류|당첨자|계약|발표)[\s\S]*$/, ''));
  return range ? toRound('subscription', null, range, after) : null;
}

/**
 * 본문 항목. 글마다 표시가 달라 두 겹으로 읽는다:
 * 큰 항목("■ 접수기간 : ○ 1순위 : … ○ 2순위 : …"처럼 값 안에 ○ 줄이 있는 꼴)을 먼저, 그다음 ○ 줄 하나하나("□ 공급일정 ○ 인터넷 청약신청 : …").
 */
function shFields(raw: string): Array<{ label: string; value: string }> {
  // "■ 청약신청 일정 (인터넷 및 방문) ○ [1순위] 2027. 1. 14. …"처럼 쌍점 없이 바로 ○ 줄이 오는 제목
  const text = raw.replace(/■\s*((?:인터넷\s*)?(?:청약|신청|접수)[^■○:：]{0,20}(?:일정|기간)[^■○:：]{0,20}?)\s*○/g, '■ $1 : ○');
  const big = bulletFields(text.replace(/□/g, '■'));
  const small = bulletFields(text.replace(/[□○◦]/g, '■'));
  return [...big, ...small.filter((s) => !big.some((b) => b.label === s.label && b.value === s.value))];
}

/** 상세 쪽 본문(첨부 표 ~ 이전글/다음글)과 꼬리의 담당부서·전화번호 */
export function parseShDetail(html: string): ShDetail {
  const startAt = html.indexOf('detailTable');
  const endAt = html.indexOf('이전글/다음글');
  const body = html.slice(Math.max(0, startAt), endAt > startAt ? endAt : undefined);
  // 글 본문은 제목·등록일·첨부 줄 뒤부터 (제목의 "(2026.9.9.공고)"를 접수일로 읽지 않게)
  const lastFile = body.lastIndexOf('gs0401tr');
  const contentAt = lastFile >= 0 ? body.indexOf('</tr>', lastFile) : body.indexOf('조회수');
  const text = htmlText(body.slice(Math.max(0, contentAt)));
  const fields = shFields(text);

  const rounds: Omit<RoundPayload, 'sort_order'>[] = [];
  const usedLabels = new Set<string>();
  for (const f of fields) {
    const kind = fieldKind(f.label);
    // 큰 항목과 ○ 줄 항목이 같은 내용이면 한 번만
    if (!kind || usedLabels.has(f.label)) continue;
    const label = rounds.some((r) => r.kind === kind) ? f.label : null;
    if (rounds.some((r) => r.kind === kind && r.label === label)) continue;
    const range = rangeIn(f.value.replace(/\s[※\-]\s[\s\S]*$/, ''));
    if (!range) continue;
    const round = toRound(kind, label, range, f.value);
    usedLabels.add(f.label);
    // "청약접수 : ○ 인터넷접수 : …"처럼 큰 항목과 날짜가 같은 하위 줄은 이름만 다른 같은 회차다
    if (rounds.some((r) => r.kind === kind && r.starts_at === round.starts_at && r.ends_at === round.ends_at)) continue;
    rounds.push(round);
  }
  if (!rounds.some((r) => r.kind === 'subscription')) {
    const sub = looseSubscription(text);
    if (sub) rounds.unshift(sub);
  }
  const order: RoundKind[] = ['subscription', 'document_target_announce', 'documents', 'winner', 'contract', 'other'];
  rounds.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.label === null ? -1 : b.label === null ? 1 : 0));

  const supplyField = fields.find((f) => /^(공급|모집)(호수|세대|세대수|규모|물량)/.test(f.label));
  const supplyMatch = supplyField ? /([\d,]+)\s*(?:세대|호)(?![수가-힣])/.exec(supplyField.value) : null;

  const inquiry = fields.find((f) => /문의/.test(f.label))?.value;
  const tail = endAt < 0 ? '' : html.slice(endAt);
  const li = (label: string) => cleanText(htmlText(new RegExp(`<span>${label}</span>\\s*:\\s*([^<]*)<`).exec(tail)?.[1] ?? ''));
  const footer = [li('담당부서'), li('전화번호')].filter(Boolean).join(' ');
  const contact = cleanText(inquiry?.replace(/\s※[\s\S]*$/, '').replace(/\s*(?:&Omicron;|Ο)\s*/g, ' · ').replace(/^·\s*/, '').slice(0, 200)) ?? (footer || null);

  const files: FilePayload[] = [];
  for (const row of body.split(/class="gs0401tr"/).slice(1)) {
    const name = cleanText(htmlText(/existFile\('\d+'\)[^>]*>([\s\S]*?)<\/a>/.exec(row)?.[1] ?? ''));
    const href = /href="(\/main\/com\/util\/htmlConverter\.do[^"]*)"/.exec(row)?.[1];
    if (!name || !href) continue;
    const url = SH_ORIGIN + href.replace(/&amp;/g, '&');
    if (!files.some((f) => f.url === url)) files.push({ kind: fileKind(name), name, url });
  }

  return {
    rounds: rounds.map((r, i) => ({ ...r, sort_order: i })),
    supplyCount: supplyMatch ? parseNumber(supplyMatch[1]) : null,
    sigungu: singleGu(fields.find((f) => /단지|위치|소재지|주소/.test(f.label))?.value ?? ''),
    contact,
    files,
    text,
  };
}

/** 자치구가 하나만 나올 때만 ("6개 자치구 (강남구, 강동구, …)"는 한 구로 보지 않는다) */
export function singleGu(text: string): string | null {
  const first = seoulGuIn(text);
  if (!first) return null;
  const rest = text.replace(new RegExp(`(?<![가-힣])${first}(?![가-힣])`, 'g'), ' ');
  return seoulGuIn(rest) ? null : first;
}

export function normalizeSh(item: ShListItem, detail: ShDetail | null): NoticePayload {
  const sigungu = singleGu(item.title) ?? detail?.sigungu ?? null;
  const rounds = detail?.rounds ?? [];
  const schedule = inferSchedule(item.title, rounds.some((r) => r.kind === 'subscription' && r.starts_at !== null));
  const supply = detail?.supplyCount ?? null;
  const unit: UnitPayload = {
    source_unit_key: item.seq,
    complex_name: null,
    address: null,
    region_sido: '서울특별시',
    region_sigungu: sigungu,
    pnu: null,
    heating: null,
    total_households: null,
    supply_count: supply,
    supply_unit: supply === null ? null : '세대',
    move_in_expected: null,
    min_deposit: null,
    min_monthly_rent: null,
    min_sale_price: null,
  };
  return {
    source: 'sh',
    source_notice_id: item.seq,
    lh_pan_id: null,
    agency_name: '서울주택도시개발공사',
    title: item.title,
    category: ghCategory(item.title),
    supply_type: null,
    house_type: shHouseType(item.title),
    is_correction: /^\s*[[(]\s*(정정|수정|일정\s*변경)/.test(item.title),
    previous_source_notice_id: null,
    announce_date: item.posted,
    schedule_kind: schedule.kind,
    early_close_possible: schedule.earlyClose,
    region_sido: '서울특별시',
    region_sigungu: sigungu,
    detail_url: shDetailUrl(item.seq),
    mobile_url: null,
    contact: detail?.contact ?? item.department,
    price_deposit_min: null,
    price_rent_min: null,
    price_sale_min: null,
    supply_count_total: supply,
    providers: detail ? ['sh_list', 'sh_detail'] : ['sh_list'],
    raw: { sh: item },
    units: [unit],
    house_types: [],
    rounds,
    files: detail?.files ?? [],
    eligibility: extractEligibility({
      title: item.title,
      houseType: shHouseType(item.title),
      announceDate: item.posted,
      text: detail?.text ?? null,
      source: 'text',
      sourceRef: detail ? 'SH 상세 본문' : null,
    }),
  };
}

/** 상세를 받을 공고: 상세가 아직 없는 공고(최근 게시 순) → 최근 7일 안에 올라온 공고 다시 확인 */
export function pickShForDetail(items: ShListItem[], detailed: Set<string>, max: number, now: Date): ShListItem[] {
  const recent = (a: ShListItem, b: ShListItem) => (b.posted ?? '').localeCompare(a.posted ?? '');
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  const missing = items.filter((i) => !detailed.has(i.seq)).sort(recent);
  const fresh = items.filter((i) => detailed.has(i.seq) && (i.posted ?? '') >= weekAgo).sort(recent);
  return [...missing, ...fresh].slice(0, Math.max(0, max));
}
