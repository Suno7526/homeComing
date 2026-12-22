// 마이홈과 LH API 결과를 합친다. 같은 LH 공고(panId)는 LH 쪽을 기준으로 하고 빈 칸만 마이홈으로 채운다.
import { inferSchedule } from './parse.ts';
import type { NoticePayload, Provider, UnitPayload } from './types.ts';

const PROVIDER_ORDER: Provider[] = ['lh_list', 'lh_detail', 'lh_supply', 'myhome'];
const keyOf = (n: NoticePayload) => `${n.source}:${n.source_notice_id}`;

/** 최근 공고일이 앞서면 이긴다. 같으면 정정공고가 이긴다 */
function isNewer(a: NoticePayload, b: NoticePayload): boolean {
  const da = a.announce_date ?? '';
  const db = b.announce_date ?? '';
  if (da !== db) return da > db;
  return a.is_correction && !b.is_correction;
}

function dedupe(list: NoticePayload[], preferNewer: boolean): Map<string, NoticePayload> {
  const out = new Map<string, NoticePayload>();
  for (const n of list) {
    const prev = out.get(keyOf(n));
    if (!prev || (preferNewer && isNewer(n, prev))) out.set(keyOf(n), n);
  }
  return out;
}

const fill = <T>(a: T | null, b: T | null): T | null => (a ?? b);

function mergeUnits(lh: UnitPayload[], my: UnitPayload[]): UnitPayload[] {
  if (lh.length === 0) return my;
  return lh.map((u) => {
    const m = my.find((x) => x.complex_name !== null && x.complex_name === u.complex_name);
    if (!m) return u;
    return {
      ...u,
      pnu: fill(u.pnu, m.pnu),
      heating: fill(u.heating, m.heating),
      region_sido: fill(u.region_sido, m.region_sido),
      region_sigungu: fill(u.region_sigungu, m.region_sigungu),
      total_households: fill(u.total_households, m.total_households),
      supply_count: fill(u.supply_count, m.supply_count),
      min_deposit: fill(u.min_deposit, m.min_deposit),
      min_monthly_rent: fill(u.min_monthly_rent, m.min_monthly_rent),
      min_sale_price: fill(u.min_sale_price, m.min_sale_price),
    };
  });
}

function enrich(lh: NoticePayload, my: NoticePayload): NoticePayload {
  // LH 회차가 목록 마감일뿐이면(시작일 없음) 마이홈의 접수 기간이 더 자세하다
  const sub = (rs: NoticePayload['rounds']) => rs.filter((r) => r.kind === 'subscription');
  const hasSubscription = sub(lh.rounds).some((r) => r.starts_at) || (sub(lh.rounds).length > 0 && sub(my.rounds).length === 0);
  const rounds = hasSubscription ? lh.rounds : my.rounds;
  const schedule = hasSubscription
    ? { kind: lh.schedule_kind, earlyClose: lh.early_close_possible }
    : inferSchedule(lh.title, rounds.some((r) => r.kind === 'subscription'));
  const providers = PROVIDER_ORDER.filter((p) => lh.providers.includes(p) || my.providers.includes(p));

  return {
    ...lh,
    supply_type: fill(lh.supply_type, my.supply_type),
    house_type: fill(lh.house_type, my.house_type),
    is_correction: lh.is_correction || my.is_correction,
    previous_source_notice_id: fill(lh.previous_source_notice_id, my.previous_source_notice_id),
    announce_date: fill(lh.announce_date, my.announce_date),
    schedule_kind: schedule.kind,
    early_close_possible: schedule.earlyClose || my.early_close_possible,
    region_sido: fill(lh.region_sido, my.region_sido),
    region_sigungu: fill(lh.region_sigungu, my.region_sigungu),
    ...(!lh.region_areas && !lh.region_sigungu && my.region_areas ? { region_areas: my.region_areas } : {}),
    contact: fill(lh.contact, my.contact),
    price_deposit_min: fill(lh.price_deposit_min, my.price_deposit_min),
    price_rent_min: fill(lh.price_rent_min, my.price_rent_min),
    price_sale_min: fill(lh.price_sale_min, my.price_sale_min),
    supply_count_total: fill(lh.supply_count_total, my.supply_count_total),
    providers,
    raw: { ...lh.raw, myhome: my.raw.myhome },
    units: mergeUnits(lh.units, my.units),
    rounds,
  };
}

/** "[정정공고] 제목" → "제목" */
const baseTitle = (title: string) => title.replace(/^(\s*\[[^\]]*정정[^\]]*\]\s*)+/, '').replace(/\s+/g, ' ').trim();

/** 마이홈 pblancId 키(`myhome:rent:21662`) → 저장 키(`lh:PAN_ID` 또는 `myhome:rent:21662`) */
function myhomeKeyMap(myhomeNotices: NoticePayload[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const n of myhomeNotices) {
    const items = Array.isArray(n.raw.myhome) ? (n.raw.myhome as Array<{ pblancId?: unknown }>) : [];
    const id = items[0]?.pblancId;
    if (id !== undefined) map.set(`myhome:${n.category}:${String(id)}`, keyOf(n));
  }
  return map;
}

/** 정정공고에 원공고 키를 단다. 마이홈은 beforePblancId, LH는 [정정공고]를 뺀 제목으로 찾는다 */
function linkCorrections(notices: NoticePayload[], idMap: Map<string, string>): NoticePayload[] {
  const originals = new Map<string, NoticePayload>();
  for (const n of notices) {
    if (n.is_correction) continue;
    const k = `${n.agency_name}|${n.category}|${baseTitle(n.title)}`;
    const prev = originals.get(k);
    if (!prev || isNewer(n, prev)) originals.set(k, n);
  }
  return notices.map((n) => {
    if (!n.is_correction) return n;
    const mapped = n.previous_source_notice_id ? (idMap.get(n.previous_source_notice_id) ?? n.previous_source_notice_id) : null;
    const byTitle = originals.get(`${n.agency_name}|${n.category}|${baseTitle(n.title)}`);
    const previous = mapped ?? (byTitle && keyOf(byTitle) !== keyOf(n) ? keyOf(byTitle) : null);
    return previous === n.previous_source_notice_id ? n : { ...n, previous_source_notice_id: previous };
  });
}

export function mergeNotices(lhNotices: NoticePayload[], myhomeNotices: NoticePayload[]): NoticePayload[] {
  const lh = dedupe(lhNotices, false);
  const my = dedupe(myhomeNotices, true);
  const idMap = myhomeKeyMap(myhomeNotices);
  const out: NoticePayload[] = [];
  for (const [key, n] of lh) {
    const m = my.get(key);
    out.push(m ? enrich(n, m) : n);
    my.delete(key);
  }
  const linked = linkCorrections([...out, ...my.values()], idMap);
  // 원공고가 먼저 저장돼야 정정공고가 previous_notice_id로 이어진다
  return [...linked.filter((n) => !n.is_correction), ...linked.filter((n) => n.is_correction)];
}
