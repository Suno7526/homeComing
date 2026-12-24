// 마이홈포털 공공주택 모집공고 API (data.go.kr 15108420) 어댑터.
// 응답 한 줄 = 공고 × 단지(houseSn). pblancId로 묶어 공고 하나로 만든다.
import { cleanText, inferSchedule, kstEnd, kstStart, minOf, parseAmount, parseDate, parseNumber, parseRegion, queryParam, sumOf } from './parse.ts';
import { err, ok, type NoticeCategory, type NoticePayload, type Result, type RoundPayload, type UnitPayload } from './types.ts';

export interface MyhomeItem {
  pblancId: string;
  houseSn: number | string;
  sttusNm?: string;
  pblancNm: string;
  suplyInsttNm: string;
  houseTyNm?: string;
  suplyTyNm?: string;
  beforePblancId?: string;
  rcritPblancDe?: string;
  przwnerPresnatnDe?: string;
  refrnc?: string;
  url?: string;
  pcUrl?: string;
  mobileUrl?: string;
  hsmpNm?: string;
  brtcNm?: string;
  signguNm?: string;
  fullAdres?: string;
  pnu?: string;
  heatMthdNm?: string;
  totHshldCo?: string | number;
  sumSuplyCo?: string | number;
  rentGtn?: number | string;
  mtRntchrg?: number | string;
  enty?: number | string;
  prtpay?: number | string;
  surlus?: number | string;
  beginDe?: string;
  endDe?: string;
  [key: string]: unknown;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseMyhomeResponse(json: unknown): Result<{ items: MyhomeItem[]; totalCount: number }> {
  const response = isRecord(json) ? json.response : undefined;
  if (!isRecord(response) || !isRecord(response.header)) {
    return err({ code: 'parse', source: 'myhome', message: 'response.header 없음' });
  }
  const code = String(response.header.resultCode ?? '');
  if (code === '03') return ok({ items: [], totalCount: 0 });
  if (code !== '00') {
    return err({ code: 'api', source: 'myhome', message: `resultCode ${code}: ${String(response.header.resultMsg ?? '')}` });
  }
  const body = isRecord(response.body) ? response.body : {};
  const raw = body.item;
  const list = Array.isArray(raw) ? raw : isRecord(raw) ? [raw] : [];
  return ok({ items: list as MyhomeItem[], totalCount: Number(body.totalCount ?? list.length) || 0 });
}

/** 마이홈은 금액을 모를 때(매입임대, 장기전세의 월세 등) 0을 준다. "0원"으로 보이지 않게 빈 값으로 둔다 */
function knownAmount(v: unknown): number | null {
  const { value } = parseAmount(v);
  return value === 0 ? null : value;
}

function toUnit(item: MyhomeItem, category: NoticeCategory, key: string): UnitPayload {
  const sale = [item.enty, item.prtpay, item.surlus].map((v) => parseAmount(v).value);
  return {
    source_unit_key: key,
    complex_name: cleanText(item.hsmpNm),
    address: cleanText(item.fullAdres),
    region_sido: cleanText(item.brtcNm),
    region_sigungu: cleanText(item.signguNm),
    pnu: cleanText(item.pnu),
    heating: cleanText(item.heatMthdNm),
    total_households: parseNumber(item.totHshldCo),
    supply_count: parseNumber(item.sumSuplyCo) || null, // 수시모집은 0으로 온다. "0세대"로 보이지 않게 비운다
    supply_unit: '세대',
    move_in_expected: null,
    min_deposit: category === 'rent' ? knownAmount(item.rentGtn) : null,
    min_monthly_rent: category === 'rent' ? knownAmount(item.mtRntchrg) : null,
    // 최소 계약금+중도금+잔금. 주택형별 최소값의 합이라 실제 최저 분양가와 조금 다를 수 있다
    min_sale_price: category === 'sale' && sale.every((v) => v !== null) ? sumOf(sale) || null : null,
  };
}

/** 단지들이 모두 같은 값일 때만 공고 값으로 올린다 */
function common(values: Array<string | null>): string | null {
  const set = new Set(values);
  return set.size === 1 ? (values[0] ?? null) : null;
}

function toRounds(group: MyhomeItem[]): RoundPayload[] {
  const rounds: Omit<RoundPayload, 'sort_order'>[] = [];
  const combos = new Map<string, MyhomeItem>();
  for (const it of group) combos.set(`${it.beginDe ?? ''}~${it.endDe ?? ''}`, it);
  const labelled = combos.size > 1;
  for (const it of combos.values()) {
    const begin = parseDate(it.beginDe);
    const end = parseDate(it.endDe);
    if (begin || end) {
      rounds.push({
        kind: 'subscription',
        label: labelled ? cleanText(it.hsmpNm) : null,
        starts_at: kstStart(begin),
        ends_at: kstEnd(end),
        raw_text: null,
      });
    }
  }
  const winner = parseDate(group[0]?.przwnerPresnatnDe);
  if (winner) rounds.push({ kind: 'winner', label: null, starts_at: kstStart(winner), ends_at: null, raw_text: null });
  return rounds.map((r, i) => ({ ...r, sort_order: i }));
}

export function normalizeMyhome(items: MyhomeItem[], category: NoticeCategory): NoticePayload[] {
  const groups = new Map<string, MyhomeItem[]>();
  for (const it of items) {
    const id = String(it.pblancId);
    const g = groups.get(id);
    if (g) g.push(it);
    else groups.set(id, [it]);
  }

  return [...groups.entries()].map(([pblancId, group]) => {
    group.sort((a, b) => Number(a.houseSn) - Number(b.houseSn));
    const first = group[0] as MyhomeItem;
    // 매입임대는 모든 줄의 houseSn이 0이다. 시군구를 붙여 서로 덮어쓰지 않게 한다
    const sns = new Set(group.map((it) => String(it.houseSn)));
    const units = group.map((it, i) =>
      toUnit(it, category, sns.size === group.length ? String(it.houseSn) : `${it.houseSn}:${cleanText(it.signguNm) ?? ''}:${i}`),
    );
    const areas = [...new Set(units.map((u) => u.region_sigungu).filter((a): a is string => a !== null))];
    const rounds = toRounds(group);
    const panId = queryParam(first.url, 'panId');
    const title = cleanText(first.pblancNm) ?? '';
    const schedule = inferSchedule(title, rounds.some((r) => r.kind === 'subscription'));
    const unitRegion = units.map((u) => u.region_sido ?? parseRegion(u.address).sido);
    const previous = cleanText(first.beforePblancId);

    return {
      source: panId ? 'lh' : 'myhome',
      source_notice_id: panId ?? `${category}:${pblancId}`,
      lh_pan_id: panId,
      agency_name: cleanText(first.suplyInsttNm) ?? '미상',
      title,
      category,
      supply_type: cleanText(first.suplyTyNm),
      house_type: cleanText(first.houseTyNm),
      is_correction: first.sttusNm === '정정공고',
      // 이전 공고의 마이홈 키. merge 단계에서 저장 키(source:id)로 바꾼다
      previous_source_notice_id: previous ? `myhome:${category}:${previous}` : null,
      announce_date: parseDate(first.rcritPblancDe),
      schedule_kind: schedule.kind,
      early_close_possible: schedule.earlyClose,
      region_sido: common(unitRegion),
      region_sigungu: common(units.map((u) => u.region_sigungu)),
      ...(areas.length > 1 ? { region_areas: areas } : {}),
      detail_url: cleanText(first.url) ?? cleanText(first.pcUrl),
      mobile_url: cleanText(first.mobileUrl),
      contact: cleanText(first.refrnc),
      price_deposit_min: minOf(units.map((u) => u.min_deposit)),
      price_rent_min: minOf(units.map((u) => u.min_monthly_rent)),
      price_sale_min: minOf(units.map((u) => u.min_sale_price)),
      supply_count_total: sumOf(units.map((u) => u.supply_count)),
      providers: ['myhome'],
      raw: { myhome: group },
      units,
      house_types: [],
      rounds,
      files: [],
    } satisfies NoticePayload;
  });
}
