// 청약홈 분양정보 API (한국부동산원, data.go.kr 15098547, api.odcloud.kr ApplyhomeInfoDetailSvc) 어댑터.
// 임대만 받는다: 공공지원민간임대 전부 + 도시형·오피스텔 목록 중 "민간임대".
// zip9home ApplyHomeCollector를 옮기면서 보완: 전국 범위, 당첨자 발표·계약 일정, 문의처·입주 예정월을 함께 저장한다.
import { cleanText, inferSchedule, kstEnd, kstStart, minOf, parseDate, parseNumber, parseRegion } from './parse.ts';
import { err, ok, type HouseTypePayload, type NoticePayload, type Result, type RoundPayload, type UnitPayload } from './types.ts';

export type ApplyhomeOp = 'applyhome_public_support' | 'applyhome_urbty';

export interface ApplyhomeItem {
  HOUSE_MANAGE_NO: string;
  PBLANC_NO: string;
  HOUSE_NM: string;
  BSNS_MBY_NM?: string | null;
  HOUSE_DETAIL_SECD_NM?: string | null;
  HOUSE_DTL_SECD_NM?: string | null;
  HSSPLY_ADRES?: string | null;
  MDHS_TELNO?: string | null;
  HMPG_ADRES?: string | null;
  MVN_PREARNGE_YM?: string | null;
  PBLANC_URL?: string | null;
  RCRIT_PBLANC_DE?: string | null;
  SUBSCRPT_RCEPT_BGNDE?: string | null;
  SUBSCRPT_RCEPT_ENDDE?: string | null;
  PRZWNER_PRESNATN_DE?: string | null;
  CNTRCT_CNCLS_BGNDE?: string | null;
  CNTRCT_CNCLS_ENDDE?: string | null;
  TOT_SUPLY_HSHLDCO?: number | string | null;
  [key: string]: unknown;
}

/** 임대 주택형 (getPblPvtRentLttotPblancMdl · getUrbtyOfctlLttotPblancMdl) */
export interface ApplyhomeRentModel {
  HOUSE_MANAGE_NO: string | number;
  PBLANC_NO: string | number;
  TP?: string | null;
  EXCLUSE_AR?: string | number | null;
  SUPLY_AR?: string | number | null;
  SUPLY_HSHLDCO?: string | number | null;
  /** 임대보증금 (만 원). 층마다 다르면 가장 높은 금액이다 (2026-12-22 회룡역파크뷰·부경경마공원역으로 확인) */
  SUPLY_AMOUNT?: string | number | null;
  [key: string]: unknown;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 정상: {totalCount, data:[…]}. 오류: {code, msg} */
export function parseApplyhomeResponse(json: unknown, source: string): Result<{ items: ApplyhomeItem[]; totalCount: number }> {
  if (!isRecord(json)) return err({ code: 'parse', source, message: '응답이 객체가 아님' });
  if (!Array.isArray(json.data)) {
    const msg = cleanText(json.msg);
    return err({ code: 'api', source, message: msg ? `청약홈 오류: ${msg}` : '형식을 알 수 없는 응답' });
  }
  const items = json.data.filter(
    (r): r is ApplyhomeItem => isRecord(r) && !!cleanText(r.HOUSE_MANAGE_NO) && !!cleanText(r.HOUSE_NM),
  );
  return ok({ items, totalCount: Number(json.totalCount ?? items.length) || items.length });
}

/** 도시형·오피스텔 목록에서는 민간임대만 임대다 */
export function isApplyhomeRental(item: ApplyhomeItem, op: ApplyhomeOp): boolean {
  return op === 'applyhome_public_support' || cleanText(item.HOUSE_DTL_SECD_NM) === '민간임대';
}

/** "202712" → "2027-12" */
function yearMonth(v: unknown): string | null {
  const m = /^(\d{4})(\d{2})$/.exec(cleanText(v) ?? '');
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${m[2]}` : null;
}

function toRounds(it: ApplyhomeItem): RoundPayload[] {
  const rounds: Omit<RoundPayload, 'sort_order'>[] = [];
  const subStart = parseDate(it.SUBSCRPT_RCEPT_BGNDE);
  const subEnd = parseDate(it.SUBSCRPT_RCEPT_ENDDE) ?? subStart;
  if (subStart) rounds.push({ kind: 'subscription', label: null, starts_at: kstStart(subStart), ends_at: kstEnd(subEnd), raw_text: null });
  const winner = parseDate(it.PRZWNER_PRESNATN_DE);
  if (winner) rounds.push({ kind: 'winner', label: null, starts_at: kstStart(winner), ends_at: null, raw_text: null });
  const cStart = parseDate(it.CNTRCT_CNCLS_BGNDE);
  const cEnd = parseDate(it.CNTRCT_CNCLS_ENDDE) ?? cStart;
  if (cStart) rounds.push({ kind: 'contract', label: null, starts_at: kstStart(cStart), ends_at: kstEnd(cEnd), raw_text: null });
  return rounds.map((r, i) => ({ ...r, sort_order: i }));
}

export function normalizeApplyhome(items: ApplyhomeItem[], op: ApplyhomeOp, models: readonly ApplyhomeRentModel[] = []): NoticePayload[] {
  const byNotice = new Map<string, ApplyhomeRentModel[]>();
  for (const m of models) {
    const key = `${String(m.HOUSE_MANAGE_NO).trim()}/${String(m.PBLANC_NO).trim()}`;
    byNotice.set(key, [...(byNotice.get(key) ?? []), m]);
  }
  const out = new Map<string, NoticePayload>();
  for (const it of items) {
    if (!isApplyhomeRental(it, op)) continue;
    const id = `${String(it.HOUSE_MANAGE_NO).trim()}/${cleanText(it.PBLANC_NO) ?? ''}`;
    const title = cleanText(it.HOUSE_NM) ?? '';
    const address = cleanText(it.HSSPLY_ADRES);
    const region = parseRegion(address);
    const supply = parseNumber(it.TOT_SUPLY_HSHLDCO);
    const rounds = toRounds(it);
    const house_types: HouseTypePayload[] = (byNotice.get(id) ?? []).map((m) => {
      const amount = parseNumber(m.SUPLY_AMOUNT);
      const area = parseNumber(m.EXCLUSE_AR) || null;
      // 40㎡ 이상인데 1㎡당 25만 원이 안 되면 보증금이 아니라 계약금을 적은 것으로 보고 비운다 (세종 리슈빌 디어반 59㎡ 500만 원)
      const downPayment = area !== null && area >= 40 && amount !== null && amount / area < 25;
      const deposit = amount !== null && amount > 0 && !downPayment ? Math.round(amount * 10_000) : null;
      return {
        unit_key: id,
        house_type_name: cleanText(m.TP) ?? '주택형 미상',
        exclusive_area: area,
        supply_area: parseNumber(m.SUPLY_AR) || null,
        households: null,
        supply_households: parseNumber(m.SUPLY_HSHLDCO),
        deposit,
        monthly_rent: null,
        sale_price: null,
        amount_note: deposit === null ? null : '보증금은 최고 금액 기준이에요. 층마다 더 낮을 수 있고, 월세가 있는지는 공고문에서 확인해 주세요',
      };
    });
    const schedule = inferSchedule(title, rounds.some((r) => r.kind === 'subscription'));
    const houseType = cleanText(op === 'applyhome_urbty' ? it.HOUSE_DTL_SECD_NM : it.HOUSE_DETAIL_SECD_NM);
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
      min_deposit: minOf(house_types.map((h) => h.deposit)),
      min_monthly_rent: null,
      min_sale_price: null,
    };
    const phone = cleanText(it.MDHS_TELNO);
    out.set(id, {
      source: 'applyhome',
      source_notice_id: id,
      lh_pan_id: null,
      agency_name: cleanText(it.BSNS_MBY_NM) ?? '미상',
      title,
      category: 'rent',
      supply_type: houseType,
      house_type: houseType,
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
      price_deposit_min: unit.min_deposit,
      price_rent_min: null,
      price_sale_min: null,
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
