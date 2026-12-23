// LH 분양임대공고 API 3종 어댑터: 목록(15058530), 상세(15057999), 공급정보(15056765).
// 응답은 [{dsSch:[..]}, {dsList:[..], resHeader:[..]}] 같은 블록 배열이다.
import { cleanText, inferSchedule, kstEnd, kstStart, minOf, parseAmount, parseDate, parseDateTimeRange, parseNumber, parseRegion, sumOf } from './parse.ts';
import {
  err,
  ok,
  type FileKind,
  type FilePayload,
  type HouseTypePayload,
  type NoticeCategory,
  type NoticePayload,
  type Provider,
  type Result,
  type RoundKind,
  type RoundPayload,
  type UnitPayload,
} from './types.ts';

type Row = Record<string, unknown>;
export type LhBlocks = Record<string, Row[]>;

export interface LhListItem {
  PAN_ID: string;
  PAN_NM: string;
  UPP_AIS_TP_CD?: string;
  UPP_AIS_TP_NM?: string;
  AIS_TP_CD?: string;
  AIS_TP_CD_NM?: string;
  SPL_INF_TP_CD?: string;
  CCR_CNNT_SYS_DS_CD?: string;
  CNP_CD_NM?: string;
  PAN_SS?: string;
  PAN_NT_ST_DT?: string;
  PAN_DT?: string;
  CLSG_DT?: string;
  DTL_URL?: string;
  DTL_URL_MOB?: string;
  ALL_CNT?: string;
  [key: string]: unknown;
}

const isRecord = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseLhBlocks(json: unknown, source: string): Result<LhBlocks> {
  if (!Array.isArray(json)) return err({ code: 'parse', source, message: '블록 배열이 아님' });
  const blocks: LhBlocks = {};
  for (const block of json) {
    if (!isRecord(block)) continue;
    for (const [name, rows] of Object.entries(block)) {
      if (Array.isArray(rows)) blocks[name] = [...(blocks[name] ?? []), ...rows.filter(isRecord)];
    }
  }
  const header = blocks.resHeader?.[0];
  if (header && header.SS_CODE !== 'Y') {
    return err({ code: 'api', source, message: `SS_CODE ${String(header.SS_CODE)}` });
  }
  return ok(blocks);
}

export function parseLhList(json: unknown): Result<{ items: LhListItem[]; totalCount: number }> {
  const r = parseLhBlocks(json, 'lh_list');
  if (!r.ok) return r;
  const items = (r.value.dsList ?? []).filter((x): x is LhListItem => typeof x.PAN_ID === 'string' && x.PAN_ID !== '');
  return ok({ items, totalCount: Number(items[0]?.ALL_CNT ?? 0) || 0 });
}

export function lhCategory(item: LhListItem): NoticeCategory {
  if (item.UPP_AIS_TP_CD === '05') return 'sale';
  if (item.UPP_AIS_TP_CD === '39') return /임대|행복/.test(item.AIS_TP_CD_NM ?? '') ? 'rent' : 'sale';
  return 'rent';
}

export function lhDetailParams(item: LhListItem): Record<string, string> {
  return {
    PAN_ID: item.PAN_ID,
    SPL_INF_TP_CD: item.SPL_INF_TP_CD ?? '',
    CCR_CNNT_SYS_DS_CD: item.CCR_CNNT_SYS_DS_CD ?? '',
    UPP_AIS_TP_CD: item.UPP_AIS_TP_CD ?? '',
    AIS_TP_CD: item.AIS_TP_CD ?? '',
  };
}

/** 분양 일정 줄의 신청 대상 → 화면에 쓸 큰 갈래. "다자녀특별(85㎡이하)" → "특별공급" */
function targetGroup(name: string): string {
  if (/사전청약/.test(name)) return '사전청약 당첨자';
  if (/특별|기관추천|협의양도/.test(name)) return '특별공급';
  if (/^일반|신생아\s*우선/.test(name)) return '일반공급';
  return name;
}

interface DatedRound {
  kind: RoundKind;
  starts_at: string | null;
  ends_at: string | null;
  raw_text: string | null;
}

/**
 * 분양 공고는 신청 대상(다자녀특별·신혼부부특별·일반공급 …)마다 한 줄이고 날짜는 대부분 같다.
 * 종류와 날짜가 같은 줄을 하나로 합치고, 날짜가 갈리는 일정에만 "특별공급"처럼 대상 이름을 붙인다.
 */
function mergeTargets(rows: { target: string | null; rounds: DatedRound[] }[]): Omit<RoundPayload, 'sort_order'>[] {
  const merged = new Map<string, DatedRound & { targets: string[] }>();
  for (const { target, rounds } of rows) {
    for (const r of rounds) {
      const key = `${r.kind}|${r.starts_at}|${r.ends_at}`;
      const m = merged.get(key) ?? { ...r, targets: [] };
      if (target && !m.targets.includes(target)) m.targets.push(target);
      merged.set(key, m);
    }
  }
  const all = [...merged.values()];
  const groupsOf = (m: { targets: string[] }) => [...new Set(m.targets.map(targetGroup))].join('·');
  const used = new Set<string>();
  return all.map(({ targets, ...r }) => {
    const same = all.filter((x) => x.kind === r.kind);
    if (same.length === 1) return { ...r, label: null };
    const group = groupsOf({ targets });
    // 갈래 이름이 겹치면(1순위·2순위가 다른 날) 원래 이름을 쓴다
    const clash = same.filter((x) => groupsOf(x) === group).length > 1;
    let label = (clash ? targets.join('·') : group) || `${same.findIndex((x) => x.starts_at === r.starts_at && x.ends_at === r.ends_at) + 1}차`;
    for (let n = 2, first = label; used.has(`${r.kind}|${label}`); n += 1) label = `${first} (${n})`;
    used.add(`${r.kind}|${label}`);
    return { ...r, label };
  });
}

function rowRounds(row: Row): DatedRound[] {
  const out: DatedRound[] = [];
  const push = (kind: RoundKind, starts_at: string | null, ends_at: string | null, raw_text: string | null = null) => {
    if (starts_at || ends_at) out.push({ kind, starts_at, ends_at, raw_text });
  };
  const acp = parseDateTimeRange(row.ACP_DTTM);
  if (acp) {
    push('subscription', kstStart(acp.start.date, acp.start.time), kstEnd(acp.end.date, acp.end.time), cleanText(row.ACP_DTTM));
  } else {
    push('subscription', kstStart(parseDate(row.SBSC_ACP_ST_DT)), kstEnd(parseDate(row.SBSC_ACP_CLSG_DT)));
  }
  push('document_target_announce', kstStart(parseDate(row.PPR_SBM_OPE_ANC_DT)), null);
  // 임대는 서류접수기간, 분양은 당첨자서류제출기간
  push(
    'documents',
    kstStart(parseDate(row.PPR_ACP_ST_DT) ?? parseDate(row.PZWR_PPR_SBM_ST_DT)),
    kstEnd(parseDate(row.PPR_ACP_CLSG_DT) ?? parseDate(row.PZWR_PPR_SBM_ED_DT)),
  );
  push('winner', kstStart(parseDate(row.PZWR_ANC_DT)), null);
  push('contract', kstStart(parseDate(row.CTRT_ST_DT)), kstEnd(parseDate(row.CTRT_ED_DT)));
  return out;
}

function scheduleRounds(rows: Row[]): RoundPayload[] {
  const number = (list: Omit<RoundPayload, 'sort_order'>[]) => list.map((r, i) => ({ ...r, sort_order: i }));
  // 단지 이름이 있으면 단지별 일정 (화면이 이 이름으로 단지를 나눈다)
  if (!rows.some((r) => cleanText(r.SBD_LGO_NM)) || rows.length < 2) {
    return number(mergeTargets(rows.map((r) => ({ target: cleanText(r.HS_SBSC_ACP_TRG_CD_NM), rounds: rowRounds(r) }))));
  }
  const used = new Set<string>();
  return number(
    rows.flatMap((row, i) => {
      let label = cleanText(row.SBD_LGO_NM) ?? `${i + 1}차`;
      if (used.has(label)) label = `${label} (${i + 1})`;
      used.add(label);
      return rowRounds(row).map((r) => ({ ...r, label }));
    }),
  );
}

function fileKind(name: string | null, label: string | null): FileKind {
  const s = `${name ?? ''} ${label ?? ''}`.toLowerCase();
  if (/\.pdf\b|\(pdf\)/.test(s)) return 'pdf';
  if (/\.hwpx?\b|\(hwp\)/.test(s)) return 'hwp';
  if (/\.(jpe?g|png|gif|webp)\b/.test(s)) return 'image';
  return 'other';
}

/** 첨부: 공고 공통(dsAhflInfo) + 단지별(dsSbdAhfl, 단지 이름 LCC_NT_NM). 단지가 하나뿐이면 단지 이름을 붙이지 않는다 */
function toFiles(blocks: LhBlocks): FilePayload[] {
  const rows = [...(blocks.dsAhflInfo ?? []), ...(blocks.dsSbdAhfl ?? [])];
  const complexes = new Set((blocks.dsSbdAhfl ?? []).map((r) => cleanText(r.LCC_NT_NM)).filter(Boolean));
  const seen = new Set<string>();
  const files: FilePayload[] = [];
  for (const row of rows) {
    const url = cleanText(row.AHFL_URL);
    if (!url || !/^https?:\/\//.test(url) || seen.has(url)) continue;
    seen.add(url);
    const name = cleanText(row.CMN_AHFL_NM);
    const group = complexes.size > 1 ? cleanText(row.LCC_NT_NM) : null;
    files.push({
      kind: fileKind(name, cleanText(row.SL_PAN_AHFL_DS_CD_NM) ?? cleanText(row.LS_SPL_INF_UPL_FL_DS_CD_NM)),
      name,
      url,
      ...(group ? { group_label: group } : {}),
    });
  }
  return files;
}

/** 공급정보 행 + 그 블록의 칸 이름 줄 (dsList01 → dsList01Nm: {SIL_AMT: "평균분양가격(원)", ...}) */
interface SupplyRow {
  row: Row;
  labels: Record<string, string>;
}

function supplyRows(blocks: LhBlocks | null): SupplyRow[] {
  if (!blocks) return [];
  return Object.entries(blocks)
    .filter(([name]) => name.startsWith('dsList') && !name.endsWith('Nm'))
    .flatMap(([name, rows]) => {
      const head = blocks[`${name}Nm`]?.[0] ?? {};
      const labels = Object.fromEntries(Object.entries(head).map(([k, v]) => [k, cleanText(v) ?? '']));
      return rows.map((row) => ({ row, labels }));
    });
}

/**
 * 칸 이름 줄로 값을 고른다. 같은 칸도 공고마다 뜻이 다르다
 * (LS_GMY: 임대 공고는 "임대보증금(원)", 일부 분양 공고는 "평균분양가격(원)").
 * 이름 줄이 없을 때만 알려진 칸 이름(fallback)을 쓴다.
 */
function byLabel(r: SupplyRow, label: RegExp, fallback: readonly string[]): unknown {
  const keys = Object.keys(r.labels);
  if (keys.length > 0) {
    const key = keys.find((k) => label.test(r.labels[k] ?? '') && r.row[k] !== undefined);
    return key ? r.row[key] : undefined;
  }
  const key = fallback.find((k) => r.row[k] !== undefined);
  return key ? r.row[key] : undefined;
}

/** 공공임대(리츠 등) 공급정보의 주택형 이름 "59.0000A" → "59A", "51.0000" → "51" */
export function lhTypeName(v: unknown): string | null {
  const s = cleanText(v);
  if (!s) return null;
  const m = /^(\d+)\.0+([A-Za-z가-힣]*)$/.exec(s);
  return m ? `${m[1]}${m[2]}` : s;
}

// 공급정보 행은 공고 유형마다 칸 이름이 다르다 (2026-12-20 로컬 저장 원본 실측).
// 행복·국민임대: HTY_NNA·DDO_AR·HSH_CNT·NOW_HSH_CNT·LS_GMY(임대보증금)·RFE·SBD_LGO_NM
// 공공임대(리츠)·공공분양: HTY_NM·RSDN_DDO_AR·TOT_HSH_CNT·SIL_HSH_CNT(금회공급)·MM_RFE·SIL_AMT(평균분양가격)·BZDT_NM
// 일부 분양: LS_GMY가 "평균분양가격(원)"이고 값은 "공고문 참조"
/** 이보다 싼 분양가는 단위가 잘못 들어간 값으로 본다 (실측: "평균분양가격(원)" 칸에 502000 = 천 원 단위) */
const MIN_PLAUSIBLE_SALE = 10_000_000;

function plausibleSale(a: { value: number | null; note: string | null }) {
  if (a.value === null || a.value >= MIN_PLAUSIBLE_SALE) return a;
  return { value: null, note: '분양가 단위 확인 필요' };
}

function toHouseTypes(rows: SupplyRow[], category: NoticeCategory): HouseTypePayload[] {
  return rows.map((r) => {
    const { row } = r;
    const deposit = parseAmount(byLabel(r, /임대보증금/, ['LS_GMY']));
    const rent = parseAmount(byLabel(r, /월임대료/, ['RFE', 'MM_RFE']));
    const sale = plausibleSale(parseAmount(byLabel(r, /분양가/, ['SIL_AMT'])));
    const used = category === 'sale' ? [sale] : [deposit, rent];
    const notes = [...new Set(used.map((a) => a.note).filter((n): n is string => n !== null))];
    return {
      unit_key: cleanText(row.SBD_LGO_NM) ?? cleanText(row.BZDT_NM),
      house_type_name: cleanText(row.HTY_NNA) ?? lhTypeName(row.HTY_NM) ?? '주택형 미상',
      exclusive_area: parseNumber(row.DDO_AR ?? row.RSDN_DDO_AR),
      supply_area: parseNumber(row.SPL_AR),
      households: parseNumber(row.HSH_CNT ?? row.TOT_HSH_CNT),
      supply_households: parseNumber(byLabel(r, /금회\s*공급/, ['NOW_HSH_CNT', 'SIL_HSH_CNT'])),
      deposit: category === 'rent' ? deposit.value : null,
      monthly_rent: category === 'rent' ? rent.value : null,
      sale_price: category === 'sale' ? sale.value : null,
      amount_note: notes.length ? notes.join(', ') : null,
    };
  });
}

function toUnits(blocks: LhBlocks, houseTypes: HouseTypePayload[]): UnitPayload[] {
  return (blocks.dsSbd ?? []).map((row, i) => {
    const key = cleanText(row.LCC_NT_NM) ?? cleanText(row.BZDT_NM) ?? `단지${i + 1}`;
    const address =
      [cleanText(row.LGDN_ADR ?? row.LCT_ARA_ADR), cleanText(row.LGDN_DTL_ADR ?? row.LCT_ARA_DTL_ADR)].filter(Boolean).join(' ') || null;
    const region = parseRegion(address);
    const mine = houseTypes.filter((h) => h.unit_key === key);
    return {
      source_unit_key: key,
      complex_name: cleanText(row.LCC_NT_NM) ?? cleanText(row.BZDT_NM),
      address,
      region_sido: region.sido,
      region_sigungu: region.sigungu,
      pnu: null,
      heating: cleanText(row.HTN_FMLA_DESC ?? row.HTN_FMLA_DS_CD_NM),
      total_households: parseNumber(row.HSH_CNT ?? row.SUM_TOT_HSH_CNT),
      supply_count: sumOf(mine.map((h) => h.supply_households)),
      supply_unit: '세대',
      move_in_expected: cleanText(row.MVIN_XPC_YM),
      min_deposit: minOf(mine.map((h) => h.deposit)),
      min_monthly_rent: minOf(mine.map((h) => h.monthly_rent)),
      min_sale_price: minOf(mine.map((h) => h.sale_price)),
    };
  });
}

// 매입임대·집주인임대 공급정보는 단지가 아니라 공급 지역 줄이다 (2026-12-21 로컬 저장 원본 실측).
// SGG_NM "경기도 고양시 덕양구" · DNG_HS_ADR "경남 창원시(마산)"·"동두천시 보산동" · ADR/SBD_LGO_ADR 전체 주소 ·
// SBD_LGO_NM "매입다가구(대구달서구)". 첨부 주택목록(lhFile.do)은 robots.txt 금지라 읽지 않는다.
const SIDO_HEAD =
  /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청북|충청남|전라북|전라남|경상북|경상남)(특별자치시|특별자치도|특별시|광역시|도)?\s*/;

// 서울 본부는 "종로관철동(…)"처럼 구 이름을 줄여 쓴다
const SEOUL_GU = ['종로', '중', '용산', '성동', '광진', '동대문', '중랑', '성북', '강북', '도봉', '노원', '은평', '서대문', '마포', '양천', '강서', '구로', '금천', '영등포', '동작', '관악', '서초', '강남', '송파', '강동'];

/** "종로관철동" → "종로구" (서울 구 이름 + 동). 두 글자 이상 구 이름만, 긴 이름부터 */
function seoulGu(s: string): string | null {
  const gu = SEOUL_GU.filter((g) => g.length >= 2)
    .sort((a, b) => b.length - a.length)
    .find((g) => s.startsWith(g) && /^[가-힣]+동/.test(s.slice(g.length)));
  return gu ? `${gu}구` : null;
}

/**
 * 지역 글 하나 → 시군구 ("경남창원시" → "창원시", "고양시 덕양구" → "고양시 덕양구"). 시군구가 없으면 null.
 * 괄호 밖에서 못 찾으면 괄호 안("청년매입임대(청주시 서원구)_공고", "매입다가구(대구달서구)")에서 찾는다.
 * seoul이면 "종로관철동"처럼 줄인 구 이름도 읽는다.
 */
export function areaSigungu(text: unknown, seoul = false): string | null {
  const s = cleanText(text);
  if (!s) return null;
  const outside = s.replace(/\([^)]*\)/g, ' ').trim();
  const insides = [...s.matchAll(/\(([^)]+)\)/g)].map((m) => m[1] ?? '');
  for (const part of [outside, ...insides]) {
    const hit = sigunguIn(part) ?? (seoul ? seoulGu(part) : null);
    if (hit) return hit;
  }
  return null;
}

function sigunguIn(text: string): string | null {
  let s = text.trim();
  const head = SIDO_HEAD.exec(s);
  // "광주시"(경기)처럼 시도 이름으로 시작하는 시군구는 자르지 않는다
  if (head && !/^[시군구]/.test(s.slice(head[0].length))) s = s.slice(head[0].length);
  const tokens = s.split(/\s+/).filter(Boolean);
  // "매입다가구"처럼 주택 종류 이름은 시군구가 아니다
  const i = tokens.findIndex((t) => !/(매입|다가구|임대)/.test(t) && (/..(시|군|구)$/.test(t) || /^.(군|구)$/.test(t)));
  if (i < 0) return null;
  const first = tokens[i]!;
  const next = tokens[i + 1];
  return first.endsWith('시') && next && /구$/.test(next) ? `${first} ${next}` : first;
}

/** 공급 지역 줄들의 시군구 (처음 나온 순서, 중복 없이). 단지 공급정보(주택형 줄)는 빈 배열 */
export function lhSupplyAreas(supply: LhBlocks | null): string[] {
  const seen = new Set<string>();
  for (const { row } of supplyRows(supply)) {
    if (row.HTY_NNA !== undefined || row.HTY_NM !== undefined) continue;
    const seoul = /^서울/.test(String(row.CNP_NM ?? row.SGG_NM ?? row.ADR ?? ''));
    const area = [row.SGG_NM, row.ADR, row.SBD_LGO_ADR, row.DNG_HS_ADR, row.SBD_LGO_NM].map((t) => areaSigungu(t, seoul)).find(Boolean);
    if (area) seen.add(area);
  }
  return [...seen];
}

// 시도 정식 이름 (DB에 들어 있는 이름과 같게). 2026 통합 "전남광주"는 "광주"·"전남"보다 먼저 본다
const SIDO_FULL: Array<[RegExp, string]> = [
  [/^(전남광주|광주전남)/, '전남광주통합특별시'],
  [/^서울/, '서울특별시'],
  [/^부산/, '부산광역시'],
  [/^대구/, '대구광역시'],
  [/^인천/, '인천광역시'],
  [/^광주광역/, '광주광역시'],
  [/^대전/, '대전광역시'],
  [/^울산/, '울산광역시'],
  [/^세종/, '세종특별자치시'],
  [/^경기/, '경기도'],
  [/^강원/, '강원특별자치도'],
  [/^(충북|충청북)/, '충청북도'],
  [/^(충남|충청남)/, '충청남도'],
  [/^(전북|전라북)/, '전북특별자치도'],
  [/^(전남|전라남)/, '전라남도'],
  [/^(경북|경상북)/, '경상북도'],
  [/^(경남|경상남)/, '경상남도'],
  [/^제주/, '제주특별자치도'],
];

/** "경남"·"경상남도"·"광주전남" → DB에 들어 있는 시도 정식 이름 */
export function sidoFull(text: unknown): string | null {
  const s = cleanText(text);
  return s ? (SIDO_FULL.find(([re]) => re.test(s))?.[1] ?? null) : null;
}

/**
 * LH 목록의 시도(CNP_CD_NM)가 "전국"·"대전광역시 외"면 지역 필터에 안 걸린다 (2026-12-21 실측 12건).
 * 공급 지역 줄의 시도 → 제목 머리 본부 이름("[서울지역본부]", "[대전충남]") → 제목 괄호 속 시도("(경기도 김포시)") →
 * "외"를 뗀 첫 시도 순으로 고친다. 여러 시도에 걸친 공고는 첫 시도로 둔다.
 */
export function lhSido(listSido: unknown, title: string, supply: LhBlocks | null): string | null {
  const given = cleanText(listSido);
  if (given && given !== '전국' && !/\s외$/.test(given)) return given;
  const fromSupply = supplyRows(supply)
    .map(({ row }) => sidoFull(row.CNP_NM) ?? sidoFull(row.SGG_NM) ?? sidoFull(row.ADR) ?? sidoFull(row.SBD_LGO_ADR))
    .find(Boolean);
  const head = /^\s*(?:\[정정공고\]\s*)?\[([^\]]+)\]/.exec(title)?.[1];
  const paren = [...title.matchAll(/\(([^)]+)\)/g)].map((m) => sidoFull(m[1])).find(Boolean);
  return fromSupply ?? (head ? sidoFull(head) : null) ?? titleRegion(title).sido ?? paren ?? (given ? (sidoFull(given.replace(/\s외$/, '')) ?? given) : null);
}

/** 제목이 시도로 시작하면("경남 의령군 화정면 …", "부산수영구 …") 그 시도·시군구 */
export function titleRegion(title: string): { sido: string | null; sigungu: string | null } {
  const t = title.trim();
  if (!SIDO_HEAD.test(t)) return { sido: null, sigungu: null };
  return { sido: sidoFull(t), sigungu: sigunguIn(t.split(/\s+/).slice(0, 3).join(' ')) };
}

function common(values: Array<string | null>): string | null {
  const set = new Set(values);
  return set.size === 1 ? (values[0] ?? null) : null;
}

/**
 * 당첨자 발표일 칸(PZWR_ANC_DT)이 빈 공고의 안내 문구 → 앱에 보일 짧은 말. 날짜를 지어내지 않고 걸리는 기간만 옮긴다.
 *   "당첨여부발표 : 접수일로부터 2개월 이내 개별 통보" / "예비자 발표일은 자격검증 등 소요일수(4개월 이상)에 따라 변동…"
 *   "자격검증 및 예비자 순번발표일까지 약3개월 가량 소요"
 */
export function lhWinnerNote(detail: LhBlocks): string | null {
  const text = [...(detail.dsCtrtPlc ?? []), ...(detail.dsEtcInfo ?? []), ...(detail.dsEtcList ?? [])]
    .flatMap((r) => Object.values(r))
    .filter((v): v is string => typeof v === 'string')
    .join('\n');
  const within = /발표\s*[:：]?\s*접수일로부터\s*(\d{1,2})\s*개월\s*이내/.exec(text);
  if (within) return `접수하고 ${within[1]}개월 안에 따로 알려줘요`;
  const check = /발표일은?\s*자격\s*검증[^\n(]{0,15}소요일수\s*\(\s*(\d{1,2})\s*개월\s*(이상)?\s*\)/.exec(text);
  if (check) return `자격 확인에 ${check[2] ? '' : '약 '}${check[1]}개월${check[2] ? ' 이상' : ''} 걸리고, 선정되면 따로 알려줘요`;
  const until = /자격\s*검증[^\n]{0,15}발표일?까지\s*약\s*(\d{1,2})\s*개월/.exec(text);
  if (until) return `자격 확인에 약 ${until[1]}개월 걸려요`;
  return null;
}

/**
 * 정정공고 → 정정 전 공고(PAN_ID). 마이홈에 없는 공고(분양 추가 모집 등)는 이전 공고 번호가 없어 둘 다 보인다.
 * 상태가 '정정공고중'인 공고와 제목이 같고([정정…] 표시 제외) 더 늦게 게시된 정정공고만 잇는다.
 */
export function lhCorrections(items: readonly LhListItem[]): Map<string, string> {
  const key = (i: LhListItem) => `${i.AIS_TP_CD ?? ''}|${(i.PAN_NM ?? '').replace(/\[[^\]]*정정[^\]]*\]/g, '').replace(/\s/g, '')}`;
  const date = (i: LhListItem) => parseDate(i.PAN_NT_ST_DT) ?? '';
  const out = new Map<string, string>();
  for (const old of items) {
    if (old.PAN_SS !== '정정공고중') continue;
    const next = items
      .filter((i) => i.PAN_ID !== old.PAN_ID && /^\s*\[정정/.test(i.PAN_NM ?? '') && key(i) === key(old) && date(i) > date(old))
      .sort((a, b) => date(a).localeCompare(date(b)))[0];
    if (next) out.set(next.PAN_ID, old.PAN_ID);
  }
  return out;
}

/**
 * 상세에 접수 일정이 없으면(선착순·추가 모집) 목록의 마감일(CLSG_DT)을 접수 마감으로 쓴다.
 * 일정이 있는 공고 252건에서 두 날짜가 모두 같았다 (2026-12-22). 시작일은 모르니 비운다.
 * 마감일보다 먼저 '접수마감'이 된 공고는 응답을 받은 날(RS_DTTM)에 끝난 것으로 본다.
 */
function closingRound(item: LhListItem, detail: LhBlocks): Omit<RoundPayload, 'sort_order'> | null {
  let end = parseDate(item.CLSG_DT);
  if (!end) return null;
  const seen = /^(\d{4})(\d{2})(\d{2})/.exec(cleanText(detail.resHeader?.[0]?.RS_DTTM) ?? '');
  const seenDate = seen ? `${seen[1]}-${seen[2]}-${seen[3]}` : null;
  const early = item.PAN_SS === '접수마감' && seenDate !== null && seenDate <= end;
  if (early) end = seenDate;
  return { kind: 'subscription', label: null, starts_at: null, ends_at: early ? kstStart(end) : kstEnd(end), raw_text: '목록의 공고 마감일' };
}

/** 상세의 회차 + 빈 칸 보완 (접수 마감일, 발표 안내 문구) */
function lhRounds(item: LhListItem, detail: LhBlocks): RoundPayload[] {
  const rounds: Omit<RoundPayload, 'sort_order'>[] = scheduleRounds(detail.dsSplScdl ?? []);
  const closing = rounds.some((r) => r.kind === 'subscription') ? null : closingRound(item, detail);
  if (closing) rounds.unshift(closing);
  const note = rounds.some((r) => r.kind === 'winner') ? null : lhWinnerNote(detail);
  if (note) rounds.push({ kind: 'winner', label: null, starts_at: null, ends_at: null, raw_text: note });
  return rounds.map((r, i) => ({ ...r, sort_order: i }));
}

export function normalizeLh(item: LhListItem, detail: LhBlocks | null, supply: LhBlocks | null): NoticePayload {
  const category = lhCategory(item);
  const houseTypes = toHouseTypes(supplyRows(supply), category);
  const units = detail ? toUnits(detail, houseTypes) : [];
  const rounds = detail ? lhRounds(item, detail) : [];
  const title = cleanText(item.PAN_NM) ?? '';
  const schedule = inferSchedule(title, rounds.some((r) => r.kind === 'subscription'));
  const unitSigungu = units.length ? common(units.map((u) => u.region_sigungu)) : null;
  // 매입임대 단지 줄은 이름 없는 본부 주소 한 줄이라 시군구가 대개 비어 있다 → 공급 지역 줄로 채운다
  const areas = unitSigungu ? [] : lhSupplyAreas(supply);
  const providers: Provider[] = ['lh_list'];
  if (detail) providers.push('lh_detail');
  if (supply) providers.push('lh_supply');

  return {
    source: 'lh',
    source_notice_id: item.PAN_ID,
    lh_pan_id: item.PAN_ID,
    agency_name: 'LH',
    title,
    category,
    supply_type: cleanText(item.AIS_TP_CD_NM),
    house_type: null,
    // PAN_SS '정정공고중'은 정정된 원공고에도 붙는다. 정정공고 자체는 제목이 [정정공고]로 시작한다
    is_correction: /^\s*\[정정/.test(title),
    previous_source_notice_id: null,
    announce_date: parseDate(item.PAN_NT_ST_DT) ?? parseDate(item.PAN_DT),
    schedule_kind: schedule.kind,
    early_close_possible: schedule.earlyClose,
    region_sido: (units.length ? common(units.map((u) => u.region_sido)) : null) ?? lhSido(item.CNP_CD_NM, title, supply),
    region_sigungu: unitSigungu ?? (areas.length === 1 ? areas[0]! : null) ?? (areas.length === 0 ? titleRegion(title).sigungu : null),
    ...(areas.length > 1 ? { region_areas: areas } : {}),
    detail_url: cleanText(item.DTL_URL),
    mobile_url: cleanText(item.DTL_URL_MOB),
    contact: cleanText(detail?.dsCtrtPlc?.[0]?.SIL_OFC_TLNO),
    price_deposit_min: minOf(houseTypes.map((h) => h.deposit)),
    price_rent_min: minOf(houseTypes.map((h) => h.monthly_rent)),
    price_sale_min: minOf(houseTypes.map((h) => h.sale_price)),
    supply_count_total: sumOf(houseTypes.map((h) => h.supply_households)),
    providers,
    raw: { lh: { list: item, detail, supply } },
    units,
    house_types: houseTypes,
    rounds,
    files: detail ? toFiles(detail) : [],
  };
}

/** 상세 응답의 순위별 신청자격 글 (매입·전세임대 공고에 있다). normalize가 raw.lh.detail에 넣어 둔 것을 읽는다 */
export function lhRankText(raw: unknown): string | null {
  const detail = (raw as { lh?: { detail?: { dsEtcList?: unknown } | null } } | null)?.lh?.detail;
  const list = detail?.dsEtcList;
  if (!Array.isArray(list)) return null;
  const text = list
    .map((x: { ETC_CTS?: unknown }) => (typeof x?.ETC_CTS === 'string' ? x.ETC_CTS : ''))
    .filter(Boolean)
    .join('\n');
  return text.trim() ? text : null;
}
