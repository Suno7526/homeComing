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

function scheduleRounds(rows: Row[]): RoundPayload[] {
  const out: Omit<RoundPayload, 'sort_order'>[] = [];
  const used = new Set<string>();
  rows.forEach((row, i) => {
    let label: string | null = null;
    if (rows.length > 1) {
      label = cleanText(row.SBD_LGO_NM) ?? `${i + 1}회차`;
      if (used.has(label)) label = `${label} (${i + 1})`;
      used.add(label);
    }
    const push = (kind: RoundKind, starts: string | null, ends: string | null, raw: string | null = null) => {
      if (starts || ends) out.push({ kind, label, starts_at: starts, ends_at: ends, raw_text: raw });
    };
    const acp = parseDateTimeRange(row.ACP_DTTM);
    if (acp) {
      push('subscription', kstStart(acp.start.date, acp.start.time), kstEnd(acp.end.date, acp.end.time), cleanText(row.ACP_DTTM));
    } else {
      push('subscription', kstStart(parseDate(row.SBSC_ACP_ST_DT)), kstEnd(parseDate(row.SBSC_ACP_CLSG_DT)));
    }
    push('document_target_announce', kstStart(parseDate(row.PPR_SBM_OPE_ANC_DT)), null);
    push('documents', kstStart(parseDate(row.PPR_ACP_ST_DT)), kstEnd(parseDate(row.PPR_ACP_CLSG_DT)));
    push('winner', kstStart(parseDate(row.PZWR_ANC_DT)), null);
    push('contract', kstStart(parseDate(row.CTRT_ST_DT)), kstEnd(parseDate(row.CTRT_ED_DT)));
  });
  return out.map((r, i) => ({ ...r, sort_order: i }));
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

function common(values: Array<string | null>): string | null {
  const set = new Set(values);
  return set.size === 1 ? (values[0] ?? null) : null;
}

export function normalizeLh(item: LhListItem, detail: LhBlocks | null, supply: LhBlocks | null): NoticePayload {
  const category = lhCategory(item);
  const houseTypes = toHouseTypes(supplyRows(supply), category);
  const units = detail ? toUnits(detail, houseTypes) : [];
  const rounds = detail ? scheduleRounds(detail.dsSplScdl ?? []) : [];
  const title = cleanText(item.PAN_NM) ?? '';
  const schedule = inferSchedule(title, rounds.some((r) => r.kind === 'subscription'));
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
    region_sido: (units.length ? common(units.map((u) => u.region_sido)) : null) ?? cleanText(item.CNP_CD_NM),
    region_sigungu: units.length ? common(units.map((u) => u.region_sigungu)) : null,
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
