// 경기주택도시공사(GH) 청약·임대센터(apply.gh.or.kr, robots.txt `Allow: /*`) 청약공고 게시판 어댑터.
// 본사 사이트(gh.or.kr)는 robots.txt가 `Disallow: /`라 읽지 않는다.
// 게시판 둘: 임대주택(sr7150), 매입임대(sr7155). 목록은 서버 렌더링 HTML(POST pageIndex).
// zip9home GhCollector를 옮기면서 보완:
//  - 임대주택 상세의 "공급일정"(온라인·현장접수, 서류제출대상자 발표, 서류제출, 당첨자 발표)을 항목별로, 시각까지 읽는다
//    (zip9home은 접수기간 글에서 가장 이른 날·늦은 날만)
//  - 매입임대처럼 공급일정이 없으면 본문 "□ 접수기간 ○ 1순위 : … ○ 2, 3순위 : …"·"인터넷 청약접수 : …"에서 접수 범위를 읽는다
//  - 주택형 표(전용면적·금회공급 세대수·보증금·월임대료), 접수처 전화·소재지, 첨부 링크를 저장한다
// PDF·HWP 첨부는 내려받지 않는다 (링크만).
import { cleanText, inferSchedule, kstEnd, kstStart, minOf, parseAmount, parseDate, parseNumber, parseRegion, sumOf } from './parse.ts';
import { htmlText, parseSocoRange, type SocoRange } from './soco.ts';
import type { FileKind, FilePayload, HouseTypePayload, NoticePayload, RoundKind, RoundPayload, UnitPayload } from './types.ts';

export const GH_BASE = 'https://apply.gh.or.kr';
export type GhBoard = 'sr7150' | 'sr7155';
export const GH_BOARDS: Record<GhBoard, string> = { sr7150: '임대주택', sr7155: '매입임대' };

export interface GhListItem {
  board: GhBoard;
  pbancNo: string;
  kndCd: string | null;
  type: string | null;
  title: string;
  region: string | null;
  posted: string | null;
  deadline: string | null;
  status: string | null;
}

export const ghKey = (board: GhBoard, pbancNo: string) => `${board}-${pbancNo}`;

export function ghDetailUrl(item: Pick<GhListItem, 'board' | 'pbancNo' | 'kndCd'>): string {
  const knd = item.kndCd ? `&pbancKndCd=${encodeURIComponent(item.kndCd)}` : '';
  return `${GH_BASE}/sb/sr/${item.board}/selectPbancDetailView.do?pbancNo=${encodeURIComponent(item.pbancNo)}${knd}`;
}

const cell = (s: string | undefined) => cleanText(htmlText(s ?? '')) ?? null;

/**
 * 목록 한 쪽. 셀 순서: 번호 · 유형 · 공고명(a[data-pbancNo]) · 지역 · 첨부 · 게시일 · 마감일 · 상태 · 공고구분 · 조회수.
 * 닫는 </td>가 빠진 칸이 있어 "<td"로 나눈다. 표 모양이 바뀌어 한 줄도 못 읽으면 빈 배열.
 */
export function parseGhList(html: string, board: GhBoard): GhListItem[] {
  const out: GhListItem[] = [];
  for (const row of html.match(/<tr>(?:(?!<\/tr>)[\s\S])*?data-pbancNo[\s\S]*?<\/tr>/g) ?? []) {
    const no = /data-pbancNo="(\d+)"/.exec(row)?.[1];
    const anchor = /<a [^>]*data-pbancNo[^>]*>([\s\S]*?)<\/a>/.exec(row)?.[1];
    if (!no || anchor === undefined) continue;
    const cells = row.split(/<td[^>]*>/).slice(1).map((c) => c.replace(/<\/td>[\s\S]*$/, ''));
    if (cells.length < 8) continue;
    const title = cleanText(htmlText(anchor));
    if (!title) continue;
    const dash = (v: string | null) => (v === '-' ? null : v);
    out.push({
      board,
      pbancNo: no,
      kndCd: /data-pbancKndCd="(\w+)"/.exec(row)?.[1] ?? null,
      type: cell(cells[1]),
      title,
      region: dash(cell(cells[3])),
      posted: parseDate(cell(cells[5])),
      deadline: parseDate(cell(cells[6])),
      status: dash(cell(cells[7])),
    });
  }
  return out;
}

export interface GhDetail {
  rounds: RoundPayload[];
  houseTypes: HouseTypePayload[];
  files: FilePayload[];
  /** 단지 정보 표의 지구명·소재지 (임대주택 상세에만 있다) */
  complexName: string | null;
  complexAddress: string | null;
  /** 접수처 정보 표 */
  phone: string | null;
  officeAddress: string | null;
}

const SCHEDULE_KIND: Array<[RegExp, RoundKind, string | null]> = [
  [/^온라인접수기간$|^인터넷접수기간$|^접수기간$/, 'subscription', null],
  [/^현장접수기간$/, 'subscription', '현장접수'],
  [/서류제출대상자발표/, 'document_target_announce', null],
  [/^서류제출기간$/, 'documents', null],
  [/당첨자발표/, 'winner', null],
  [/계약/, 'contract', null],
];

export function toRound(kind: RoundKind, label: string | null, range: SocoRange, raw: string): Omit<RoundPayload, 'sort_order'> {
  const s = range.start;
  const e = range.end;
  return {
    kind,
    label,
    starts_at: s ? kstStart(s.date, s.time) : null,
    ends_at: e ? kstEnd(e.date, e.time) : kind === 'subscription' && s ? kstEnd(s.date) : null,
    raw_text: raw.slice(0, 120),
  };
}

/** 임대주택 상세의 공급일정 목록: <li><span><b>온라인접수기간 : </b>2026.12.21 10:00 ~ 2026.12.24 16:00</span></li> */
function scheduleRounds(html: string): Omit<RoundPayload, 'sort_order'>[] {
  const start = html.indexOf('공급일정</h5>');
  if (start < 0) return [];
  const end = html.indexOf('</ul>', start);
  const block = html.slice(start, end < 0 ? start + 3000 : end);
  const rounds: Omit<RoundPayload, 'sort_order'>[] = [];
  for (const m of block.matchAll(/<b>([\s\S]*?)<\/b>([\s\S]*?)<\/(?:span|li)>/g)) {
    const label = htmlText(m[1]).replace(/[:：]/g, '').replace(/\s+/g, '');
    const value = htmlText(m[2]);
    const rule = SCHEDULE_KIND.find(([re]) => re.test(label));
    const range = rule ? parseSocoRange(value) : null;
    if (!rule || !range || rounds.some((r) => r.kind === rule[1] && r.label === rule[2])) continue;
    rounds.push(toRound(rule[1], rule[2], range, value));
  }
  return rounds;
}

type Point = { date: string; time: string | null };

/** 여러 범위를 가장 이른 시작 ~ 가장 늦은 끝으로 합친다 */
export function span(ranges: SocoRange[]): SocoRange | null {
  const starts = ranges.map((r) => r.start).filter((p): p is Point => p !== null);
  const ends = ranges.map((r) => r.end ?? r.start).filter((p): p is Point => p !== null);
  const first = starts[0];
  const last = ends[0];
  if (!first || !last) return null;
  const startKey = (p: Point) => `${p.date}T${p.time ?? '00:00'}`;
  const endKey = (p: Point) => `${p.date}T${p.time ?? '23:59'}`;
  return {
    start: starts.reduce((a, b) => (startKey(b) < startKey(a) ? b : a), first),
    end: ends.reduce((a, b) => (endKey(b) > endKey(a) ? b : a), last),
  };
}

/** 공급일정이 없는 글(매입임대 등): "□ 접수기간 ○ 1순위 : … ○ 2, 3순위 : …", "인터넷 청약접수 : …" */
function bodySubscription(text: string): Omit<RoundPayload, 'sort_order'> | null {
  const segs: string[] = [];
  const label = /□\s*(?:온라인\s*)?접수\s*기간\s*[:：]?([^□]{0,300})/.exec(text);
  if (label?.[1]) {
    const parts = label[1].includes('○') ? label[1].split('○') : [label[1]];
    segs.push(...parts.map((s) => s.replace(/^[^:：~]*[:：]/, '').trim()).filter(Boolean));
  }
  const internet = /인터넷\s*청약\s*접수\s*[:：]([^*※□■]{0,100})/.exec(text);
  if (internet?.[1]) segs.push(internet[1].trim());
  const ranges = segs.map((s) => parseSocoRange(s.replace(/[’']/g, '‘'))).filter((r): r is SocoRange => r !== null);
  const merged = span(ranges);
  return merged ? toRound('subscription', null, merged, segs.join(' / ')) : null;
}

export function fileKind(name: string): FileKind {
  if (/\.pdf\b/i.test(name)) return 'pdf';
  if (/\.hwpx?\b/i.test(name)) return 'hwp';
  if (/\.(png|jpe?g|gif)\b/i.test(name)) return 'image';
  return 'other';
}

export function parseGhDetail(html: string): GhDetail {
  const text = htmlText(html).replace(/&#0?39;/g, "'");
  const rounds = scheduleRounds(html);
  if (!rounds.some((r) => r.kind === 'subscription')) {
    const sub = bodySubscription(text);
    if (sub) rounds.unshift(sub);
  }
  const order: RoundKind[] = ['subscription', 'document_target_announce', 'documents', 'winner', 'contract', 'other'];
  rounds.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.label ?? '').localeCompare(b.label ?? ''));

  // 주택형 표는 공고마다 칸이 다르다 (예: "예비입주자 세대수" 칸이 끼는 공고). 칸 위치가 아니라 머리 이름으로 찾는다
  const houseTypes: HouseTypePayload[] = [];
  const head = [...(/<tbody class="tb_house">([\s\S]*?)<\/tr>/.exec(html)?.[1] ?? '').matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map(
    (m) => cleanText(htmlText(m[1])) ?? '',
  );
  const col = (re: RegExp, fallback: number) => {
    const i = head.findIndex((h) => re.test(h));
    return i >= 0 ? i : head.length ? -1 : fallback;
  };
  const cArea = col(/전용면적/, 1);
  const cSupply = col(/금회\s*공급|공급\s*세대/, 2);
  const cDeposit = col(/보증금/, 3);
  const cRent = col(/월\s*임대료|월세/, 4);
  for (const row of html.match(/<tr class="tb_house_con">[\s\S]*?<\/tr>/g) ?? []) {
    const tds = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => cleanText(htmlText(m[1])));
    const name = tds[0];
    if (!name) continue;
    const at = (i: number) => (i >= 0 ? tds[i] : undefined);
    const deposit = parseAmount(at(cDeposit));
    const rent = parseAmount(at(cRent));
    houseTypes.push({
      unit_key: null,
      house_type_name: name,
      exclusive_area: parseNumber(at(cArea)),
      supply_area: null,
      households: null,
      supply_households: parseNumber(at(cSupply)),
      deposit: deposit.value,
      monthly_rent: rent.value,
      sale_price: null,
      amount_note: deposit.note ?? rent.note,
    });
  }

  const files: FilePayload[] = [];
  for (const m of html.matchAll(/<a[^>]*href="(https:\/\/apply-cdn\.gh\.or\.kr\/[^"]*selectFileDown\.do[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = (m[1] as string).replace(/&amp;/g, '&');
    const name = cleanText(htmlText(m[2]).replace(/\(\d+\s*Byte\)\s*$/i, ''));
    if (!name || files.some((f) => f.url === url)) continue;
    files.push({ kind: fileKind(name), name, url });
  }

  const th = (scope: string, label: string) =>
    cleanText(htmlText(new RegExp(`<th[^>]*>\\s*${label}\\s*</th>\\s*<td[^>]*>([\\s\\S]*?)</td>`).exec(scope)?.[1] ?? ''));
  const officeAt = html.indexOf('접수처 정보</h5>');
  const before = officeAt < 0 ? html : html.slice(0, officeAt);
  const office = officeAt < 0 ? '' : html.slice(officeAt);
  return {
    rounds: rounds.map((r, i) => ({ ...r, sort_order: i })),
    houseTypes,
    files,
    complexName: th(before, '지구명'),
    complexAddress: th(before, '소재지'),
    phone: th(office, '전화번호'),
    officeAddress: th(office, '소재지'),
  };
}

/** 지역 칸: "안산시"면 경기도 안산시, "경기도"면 경기도만 */
function region(v: string | null): { sido: string; sigungu: string | null } {
  if (!v || /도$/.test(v)) return { sido: v ?? '경기도', sigungu: null };
  return { sido: '경기도', sigungu: v };
}

export function normalizeGh(item: GhListItem, detail: GhDetail | null): NoticePayload {
  const id = ghKey(item.board, item.pbancNo);
  const listRegion = region(item.region);
  const fromAddress = parseRegion(detail?.complexAddress);
  // 단지 주소가 있으면 "안산시 단원구"처럼 더 자세하다
  const r = fromAddress.sido && fromAddress.sigungu ? { sido: fromAddress.sido, sigungu: fromAddress.sigungu } : listRegion;
  const rounds = detail?.rounds ?? [];
  const schedule = inferSchedule(item.title, rounds.some((x) => x.kind === 'subscription' && x.starts_at !== null));
  const houseTypes = detail?.houseTypes ?? [];
  const supply = sumOf(houseTypes.map((h) => h.supply_households));
  const unit: UnitPayload = {
    source_unit_key: id,
    complex_name: detail?.complexName ?? null,
    address: detail?.complexAddress ?? null,
    region_sido: r.sido,
    region_sigungu: r.sigungu,
    pnu: null,
    heating: null,
    total_households: null,
    supply_count: supply,
    supply_unit: '세대',
    move_in_expected: null,
    min_deposit: minOf(houseTypes.map((h) => h.deposit)),
    min_monthly_rent: minOf(houseTypes.map((h) => h.monthly_rent)),
    min_sale_price: null,
  };
  const contact = detail ? [detail.phone, detail.officeAddress].filter(Boolean).join(' · ') || null : null;
  return {
    source: 'gh',
    source_notice_id: id,
    lh_pan_id: null,
    agency_name: '경기주택도시공사',
    title: item.title,
    category: ghCategory(item.title),
    supply_type: GH_BOARDS[item.board],
    house_type: item.type,
    is_correction: /^\s*\[?정정/.test(item.title),
    previous_source_notice_id: null,
    announce_date: item.posted,
    schedule_kind: schedule.kind,
    early_close_possible: schedule.earlyClose,
    region_sido: r.sido,
    region_sigungu: r.sigungu,
    detail_url: ghDetailUrl(item),
    mobile_url: null,
    contact,
    price_deposit_min: unit.min_deposit,
    price_rent_min: unit.min_monthly_rent,
    price_sale_min: null,
    supply_count_total: supply,
    providers: detail ? ['gh_list', 'gh_detail'] : ['gh_list'],
    raw: { gh: item },
    units: [unit],
    house_types: houseTypes.map((h) => ({ ...h, unit_key: id })),
    rounds,
    files: detail?.files ?? [],
  };
}

/** 임대센터 게시판에도 "잔여세대 일반매각"·"분양" 공고가 섞여 있다 (분양전환은 임대 쪽, 토지임대부 분양주택은 분양 쪽) */
export function ghCategory(title: string): 'rent' | 'sale' {
  return /매각|분양(?!\s*전환)/.test(title) && !/임대/.test(title.replace(/분양\s*전환|토지\s*임대부/g, '')) ? 'sale' : 'rent';
}

/** 상세를 받을 공고: 상세가 아직 없는 공고 → 접수 마감 전 공고, 각각 최근 게시 순 */
export function pickGhForDetail(items: GhListItem[], detailed: Set<string>, max: number): GhListItem[] {
  const recent = (a: GhListItem, b: GhListItem) => (b.posted ?? '').localeCompare(a.posted ?? '');
  const missing = items.filter((i) => !detailed.has(ghKey(i.board, i.pbancNo))).sort(recent);
  const open = items.filter((i) => detailed.has(ghKey(i.board, i.pbancNo)) && i.status !== '접수마감').sort(recent);
  return [...missing, ...open].slice(0, Math.max(0, max));
}
