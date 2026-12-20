// 청약홈 분양 공고 중 공공 공급분 (공공분양·신혼희망타운·공공임대 분양전환, 공공 사업주체의 무순위·재공급·임의공급).
// LH API에 없는 공고를 채운다: GH·iH·지방공사 공공분양, LH 민간참여 단지(브랜드 이름), 공공 무순위·임의공급.
// 민간 사업주체의 일반 분양(민영)은 받지 않는다. 근거: docs/coverage-audit.md (2026-12-20 점검)
import { cleanText, inferSchedule, kstEnd, kstStart, minOf, parseDate, parseNumber, parseRegion, sumOf } from './parse.ts';
import type { ApplyhomeItem } from './applyhome.ts';
import { err, ok, type HouseTypePayload, type NoticeCategory, type NoticePayload, type Result, type RoundPayload, type UnitPayload } from './types.ts';

export type ApplyhomeSaleOp = 'applyhome_apt' | 'applyhome_remndr' | 'applyhome_opt';

/** 주택형별 공급 (getAPTLttotPblancMdl) */
export interface ApplyhomeModel {
  HOUSE_MANAGE_NO: string | number;
  PBLANC_NO: string | number;
  HOUSE_TY?: string | null;
  SUPLY_AR?: string | number | null;
  SUPLY_HSHLDCO?: number | string | null;
  SPSPLY_HSHLDCO?: number | string | null;
  /** 분양 최고가 (만 원) */
  LTTOT_TOP_AMOUNT?: string | number | null;
  [key: string]: unknown;
}

/** 주택형 응답: {totalCount, data:[…]} (공고 응답과 달리 HOUSE_NM이 없다) */
export function parseApplyhomeModels(json: unknown): Result<{ items: ApplyhomeModel[]; totalCount: number }> {
  const j = json as { data?: unknown; totalCount?: unknown; msg?: unknown } | null;
  if (!j || typeof j !== 'object' || !Array.isArray(j.data)) {
    return err({ code: 'api', source: 'applyhome_apt_mdl', message: cleanText(j?.msg) ?? '형식을 알 수 없는 응답' });
  }
  const items = j.data.filter((r): r is ApplyhomeModel => !!r && typeof r === 'object' && !!cleanText((r as ApplyhomeModel).HOUSE_MANAGE_NO));
  return ok({ items, totalCount: Number(j.totalCount ?? items.length) || items.length });
}

/** 공공 사업주체: LH, 시·도 주택도시공사·도시공사·개발공사 */
export const PUBLIC_SUPPLIER = /한국토지주택공사|주택도시공사|도시공사|개발공사|도시개발공사|도시관리공사/;

export function isPublicSupply(it: ApplyhomeItem, op: ApplyhomeSaleOp): boolean {
  const body = cleanText(it.BSNS_MBY_NM) ?? '';
  if (PUBLIC_SUPPLIER.test(body)) return true;
  // APT 국민주택(공공분양)은 민간 건설사가 사업주체여도 공공 공급이다 (예: 공공택지 민간참여)
  return op === 'applyhome_apt' && cleanText(it.HOUSE_DTL_SECD_NM) === '국민';
}

/** 사업주체 목록의 첫 기관: "한국토지주택공사 경기남부지역본부,현대건설(주),…" → "한국토지주택공사 경기남부지역본부" */
export function mainSupplier(it: ApplyhomeItem): string {
  return (cleanText(it.BSNS_MBY_NM) ?? '미상').split(',')[0]!.trim();
}

/** LH 단독 사업 (LH API에도 같은 공고가 있을 수 있다) */
export function isLhOnly(it: ApplyhomeItem): boolean {
  const body = cleanText(it.BSNS_MBY_NM) ?? '';
  return /한국토지주택공사/.test(body) && !body.includes(',');
}

/** "059.0000A" → "59A", "084.9900" → "84.99" */
export function modelName(v: unknown): string | null {
  const s = cleanText(v);
  if (!s) return null;
  const m = /^0*(\d+)(?:\.(\d+?))?0*([A-Za-z가-힣]*)$/.exec(s);
  if (!m) return s;
  const frac = (m[2] ?? '').replace(/0+$/, '');
  return `${m[1]}${frac ? `.${frac}` : ''}${m[3]}`;
}

function range(starts: unknown[], ends: unknown[]): { start: string | null; end: string | null } {
  const s = starts.map(parseDate).filter((d): d is string => !!d).sort();
  const e = ends.map(parseDate).filter((d): d is string => !!d).sort();
  return { start: s[0] ?? e[0] ?? null, end: e[e.length - 1] ?? s[s.length - 1] ?? null };
}

function saleRounds(it: ApplyhomeItem, op: ApplyhomeSaleOp): RoundPayload[] {
  const rounds: Omit<RoundPayload, 'sort_order'>[] = [];
  const add = (label: string | null, r: { start: string | null; end: string | null }) => {
    if (r.start) rounds.push({ kind: 'subscription', label, starts_at: kstStart(r.start), ends_at: kstEnd(r.end ?? r.start), raw_text: null });
  };
  add('특별공급', range([it.SPSPLY_RCEPT_BGNDE], [it.SPSPLY_RCEPT_ENDDE]));
  if (op === 'applyhome_apt') {
    const k = (rank: 1 | 2, end: boolean) =>
      ['CRSPAREA', 'ETC_GG', 'ETC_AREA'].map((a) => it[`GNRL_RNK${rank}_${a}_${end ? 'ENDDE' : 'RCPTDE'}`]);
    add('1순위', range(k(1, false), k(1, true)));
    add('2순위', range(k(2, false), k(2, true)));
  } else {
    add('일반공급', range([it.GNRL_RCEPT_BGNDE], [it.GNRL_RCEPT_ENDDE]));
  }
  // 회차별 일정이 없으면 전체 접수 기간
  if (!rounds.length) add(null, range([it.RCEPT_BGNDE, it.SUBSCRPT_RCEPT_BGNDE], [it.RCEPT_ENDDE, it.SUBSCRPT_RCEPT_ENDDE]));
  const winner = parseDate(it.PRZWNER_PRESNATN_DE);
  if (winner) rounds.push({ kind: 'winner', label: null, starts_at: kstStart(winner), ends_at: null, raw_text: null });
  const c = range([it.CNTRCT_CNCLS_BGNDE], [it.CNTRCT_CNCLS_ENDDE]);
  if (c.start) rounds.push({ kind: 'contract', label: null, starts_at: kstStart(c.start), ends_at: kstEnd(c.end), raw_text: null });
  return rounds.map((r, i) => ({ ...r, sort_order: i }));
}

function supplyType(it: ApplyhomeItem, op: ApplyhomeSaleOp): string {
  if (op === 'applyhome_opt') return '임의공급';
  if (op === 'applyhome_remndr') return cleanText(it.HOUSE_SECD_NM) ?? '무순위';
  if (cleanText(it.HOUSE_SECD_NM) === '신혼희망타운') return '신혼희망타운';
  if (String(it.RENT_SECD ?? '0') !== '0') return cleanText(it.RENT_SECD_NM) ?? '공공임대';
  return cleanText(it.HOUSE_DTL_SECD_NM) === '국민' ? '공공분양' : '민영 분양';
}

function category(it: ApplyhomeItem, op: ApplyhomeSaleOp): NoticeCategory {
  // 분양전환 가능임대(10년 공공임대 등)는 임대다
  return op === 'applyhome_apt' && String(it.RENT_SECD ?? '0') !== '0' ? 'rent' : 'sale';
}

function yearMonth(v: unknown): string | null {
  const m = /^(\d{4})(\d{2})$/.exec(cleanText(v) ?? '');
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${m[2]}` : null;
}

const toWon = (manwon: unknown): number | null => {
  const n = parseNumber(manwon);
  return n !== null && n > 0 ? Math.round(n * 10_000) : null;
};

export function normalizeApplyhomeSale(items: ApplyhomeItem[], op: ApplyhomeSaleOp, models: ApplyhomeModel[] = []): NoticePayload[] {
  const byNotice = new Map<string, ApplyhomeModel[]>();
  for (const m of models) {
    const id = `${String(m.HOUSE_MANAGE_NO).trim()}/${String(m.PBLANC_NO).trim()}`;
    byNotice.set(id, [...(byNotice.get(id) ?? []), m]);
  }
  const out = new Map<string, NoticePayload>();
  for (const it of items) {
    if (!isPublicSupply(it, op)) continue;
    const id = `${String(it.HOUSE_MANAGE_NO).trim()}/${cleanText(it.PBLANC_NO) ?? ''}`;
    const title = cleanText(it.HOUSE_NM) ?? '';
    const address = cleanText(it.HSSPLY_ADRES);
    const region = parseRegion(address);
    const cat = category(it, op);
    const house_types: HouseTypePayload[] = (byNotice.get(id) ?? []).map((m) => {
      const name = modelName(m.HOUSE_TY) ?? '주택형 미상';
      return {
        unit_key: id,
        house_type_name: name,
        exclusive_area: parseNumber(m.HOUSE_TY),
        supply_area: parseNumber(m.SUPLY_AR),
        households: null,
        supply_households: sumOf([parseNumber(m.SUPLY_HSHLDCO), parseNumber(m.SPSPLY_HSHLDCO)]),
        deposit: null,
        monthly_rent: null,
        sale_price: cat === 'sale' ? toWon(m.LTTOT_TOP_AMOUNT) : null,
        amount_note: null,
      };
    });
    const supply = parseNumber(it.TOT_SUPLY_HSHLDCO);
    const rounds = saleRounds(it, op);
    const schedule = inferSchedule(title, rounds.some((r) => r.kind === 'subscription'));
    const kind = supplyType(it, op);
    const unit: UnitPayload = {
      source_unit_key: id,
      complex_name: title,
      address,
      region_sido: region.sido,
      region_sigungu: region.sigungu,
      pnu: null,
      heating: null,
      total_households: null,
      supply_count: supply && supply > 0 ? supply : null,
      supply_unit: '세대',
      move_in_expected: yearMonth(it.MVN_PREARNGE_YM),
      min_deposit: null,
      min_monthly_rent: null,
      min_sale_price: minOf(house_types.map((h) => h.sale_price)),
    };
    const phone = cleanText(it.MDHS_TELNO);
    out.set(id, {
      source: 'applyhome',
      source_notice_id: id,
      lh_pan_id: null,
      agency_name: mainSupplier(it),
      title,
      category: cat,
      supply_type: kind,
      house_type: cleanText(it.HOUSE_SECD_NM),
      is_correction: /^\s*\[?정정/.test(title),
      previous_source_notice_id: null,
      announce_date: parseDate(it.RCRIT_PBLANC_DE),
      schedule_kind: schedule.kind,
      early_close_possible: schedule.earlyClose,
      region_sido: region.sido,
      region_sigungu: region.sigungu,
      detail_url: cleanText(it.PBLANC_URL),
      mobile_url: null,
      contact: [phone, cleanText(it.HMPG_ADRES)].filter(Boolean).join(' · ') || null,
      price_deposit_min: null,
      price_rent_min: null,
      price_sale_min: unit.min_sale_price,
      supply_count_total: unit.supply_count,
      providers: ['applyhome'],
      raw: { applyhome: it },
      units: [unit],
      house_types,
      rounds,
      files: [],
    });
  }
  return [...out.values()];
}

/** 제목 비교 키: 정정 표시·괄호·공백·"지구/블록/BL"을 지운 앞 6글자 ("수원당수지구 B-3블록" ≡ "수원당수 B-3블록") */
export function titleKey(title: string): string {
  return title
    .replace(/\[[^\]]*\]|\([^)]*\)/g, '')
    .replace(/[\s·,.\-]/g, '')
    .toLowerCase()
    .replace(/^정정공고/, '')
    .replace(/지구|블록|bl/g, '')
    .slice(0, 6);
}

/**
 * LH 단독 사업은 LH API에도 올라온다 → 이번 회차 LH 공고와 제목 키가 같으면 뺀다.
 * LH 목록을 못 받은 회차(lhTitles null)에는 LH 단독 사업을 모두 뺀다 (중복 저장 방지).
 */
export function dropCoveredByLh(notices: NoticePayload[], lhTitles: readonly string[] | null): NoticePayload[] {
  const keys = lhTitles ? new Set(lhTitles.map(titleKey)) : null;
  return notices.filter((n) => {
    const it = (n.raw as { applyhome?: ApplyhomeItem }).applyhome;
    if (!it || !isLhOnly(it)) return true;
    if (!keys) return false;
    const k = titleKey(n.title);
    return k.length < 4 || ![...keys].some((lk) => lk === k || lk.startsWith(k) || k.startsWith(lk));
  });
}
