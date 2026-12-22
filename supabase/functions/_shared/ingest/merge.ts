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

/** 단지 이름에서 유형 이름·괄호·띄어쓰기를 뗀다: "서울양원 S1BL 행복주택" → "서울양원s1bl" */
const complexCore = (name: string | null): string =>
  (name ?? '')
    .replace(/\([^)]*\)?/g, '')
    .replace(/(고령자용|고령자복지|신혼희망타운|행복|국민임대|영구임대|통합공공임대|공공임대|장기전세|창업지원)?주택|신혼희망타운|장기전세/g, '')
    .replace(/블록/g, 'bl')
    .replace(/[\s·,-]/g, '')
    .toLowerCase();

/** 두 글자씩 잘라 겹치는 수 ÷ 짧은 쪽 (0~1) */
function nameOverlap(a: string, b: string): number {
  const grams = (s: string) => new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)));
  const x = grams(a);
  const y = grams(b);
  const min = Math.min(x.size, y.size);
  return min === 0 ? 0 : [...x].filter((g) => y.has(g)).length / min;
}

/**
 * LH 단지 ↔ 마이홈 단지 짝 (LH 순서 → 마이홈 순서, 모르면 null). 같은 공고라도 두 곳이 이름을 다르게 적는다.
 * 가장 닮은 것부터 하나씩 짝짓고, 똑같이 닮은 후보가 둘이면 짝짓지 않는다. 단지 수가 같고 하나씩만 남으면 그 둘을 짝으로 본다.
 */
export function pairUnits(lh: readonly { complex_name: string | null }[], my: readonly { complex_name: string | null }[]): (number | null)[] {
  const out: (number | null)[] = lh.map(() => null);
  const used = new Set<number>();
  const scores = lh.flatMap((u, i) =>
    my.map((m, j) => ({
      i,
      j,
      s: u.complex_name !== null && u.complex_name === m.complex_name ? 2 : nameOverlap(complexCore(u.complex_name), complexCore(m.complex_name)),
    })),
  );
  for (;;) {
    const open = scores.filter((p) => out[p.i] === null && !used.has(p.j) && p.s >= 0.5);
    const best = open
      .filter((p) => !open.some((q) => q !== p && (q.i === p.i || q.j === p.j) && q.s >= p.s))
      .sort((a, b) => b.s - a.s)[0];
    if (!best) break;
    out[best.i] = best.j;
    used.add(best.j);
  }
  const left = lh.map((_, i) => i).filter((i) => out[i] === null);
  const rest = my.map((_, j) => j).filter((j) => !used.has(j));
  if (lh.length === my.length && left.length === 1) out[left[0]!] = rest[0]!;
  return out;
}

export function mergeUnits(lh: UnitPayload[], my: UnitPayload[]): UnitPayload[] {
  if (lh.length === 0) return my;
  const pairs = pairUnits(lh, my);
  return lh.map((u, i) => {
    const j = pairs[i];
    const m = j == null ? undefined : my[j];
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
