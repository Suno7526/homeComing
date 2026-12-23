// 공고 목록·상세 조회. 목록은 notice_cards 뷰(금액 범위·접수 기간, 정정된 원공고 제외), 상세는 원 테이블을 함께 읽는다.
import type { ChanceRow, NoticeEligibility, RecoNotice } from '@homecoming/reco';
import { agencyShort, areasLabel, homeTypeFilter, homeTypesOf, openNoticesFilter, regionLabel, sidoNames, typeBadge, webAmountFor, webRowsForUnit, withPdfWinner, type HomeType, type RoundKind, type WebAmount } from '@homecoming/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { NoticeCardData } from '@/ui';

import { toChanceRow, withChances } from './chance';
import { supabase, supabaseConfigured } from './supabase';

export const PAGE_SIZE = 30;

export type StatusFilter = 'open' | 'upcoming' | null;
export type CategoryFilter = 'rent' | 'sale' | null;
export type SortKey = 'deadline' | 'latest';

export interface NoticeQuery {
  status: StatusFilter;
  category: CategoryFilter;
  /** 짧은 시·도 이름 ("서울") */
  regions: readonly string[];
  /** 주택 유형 (행복주택·매입임대 …) */
  types: readonly HomeType[];
  /** 최저 보증금이 이 금액 이하 (원) */
  depositMax: number | null;
  /** 최저 월세가 이 금액 이하 (원) */
  rentMax: number | null;
  /** 공고 이름·시군구에서 찾을 말 */
  text: string;
  sort: SortKey;
}

export interface NoticeCardRow {
  id: string;
  source: string;
  agency_name: string;
  title: string;
  category: 'rent' | 'sale';
  supply_type: string | null;
  house_type: string | null;
  region_sido: string | null;
  region_sigungu: string | null;
  schedule_kind: string;
  detail_url: string | null;
  first_seen_at: string;
  announce_date?: string | null;
  deposit_min: number | null;
  deposit_max: number | null;
  rent_min: number | null;
  rent_max: number | null;
  sale_min: number | null;
  sale_max: number | null;
  subscription_starts_at: string | null;
  subscription_ends_at: string | null;
  supply_count_total: number | null;
  area_min: number | null;
  area_max: number | null;
  /** 여러 단지 공고의 단지 시군구들 (공고 시군구가 비어 있을 때 위치 표시·지역 비교에 쓴다) */
  region_areas?: string[] | null;
}

export interface ListItem extends NoticeCardData {
  id: string;
  /** 주택 유형 필터용 */
  types: readonly HomeType[];
  /** 추천 점수·자격 판정 재료 (자격 조건은 따로 읽는다) */
  reco: Omit<RecoNotice, 'eligibility'>;
  /** 당첨 가능성 계산 재료 (자료가 있는 공고만) */
  chance?: ChanceRow[];
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function toReco(r: NoticeCardRow): ListItem['reco'] {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    // 추천의 "희망 유형"은 공급 유형(행복주택·매입임대…)과 맞춘다
    house_type: r.supply_type ?? r.house_type,
    region_sido: r.region_sido,
    region_sigungu: r.region_sigungu,
    region_areas: r.region_areas ?? null,
    price_deposit_min: num(r.deposit_min),
    price_rent_min: num(r.rent_min),
    price_sale_min: num(r.sale_min),
    area_min: num(r.area_min),
    area_max: num(r.area_max),
    subscription_starts_at: r.subscription_starts_at,
    subscription_ends_at: r.subscription_ends_at,
    announce_date: r.announce_date ?? null,
  };
}

export function toCard(r: NoticeCardRow): ListItem {
  return {
    id: r.id,
    title: r.title,
    agency: agencyShort(r.source, r.agency_name),
    region: regionLabel(r.region_sido, r.region_sigungu ?? areasLabel(r.region_areas)),
    houseType: r.supply_type ?? r.house_type,
    typeLabel: typeBadge({ supplyType: r.supply_type, houseType: r.house_type, title: r.title }),
    types: homeTypesOf({ supplyType: r.supply_type, houseType: r.house_type, title: r.title }),
    reco: toReco(r),
    deposit: r.deposit_min,
    depositMax: r.deposit_max,
    rent: r.rent_min,
    rentMax: r.rent_max,
    sale: r.category === 'sale' ? r.sale_min : null,
    saleMax: r.sale_max,
    // numeric은 문자열로 올 수 있다
    area: r.area_min == null ? null : Number(r.area_min),
    areaMax: r.area_max == null ? null : Number(r.area_max),
    startsAt: r.subscription_starts_at,
    endsAt: r.subscription_ends_at,
  };
}

async function fetchPage(q: NoticeQuery, page: number, now: Date) {
  const nowIso = now.toISOString();
  let req = supabase.from('notice_cards').select('*', { count: page === 0 ? 'exact' : undefined });
  // 마감된 공고와 게시 후 60일 지난 일정 미정 공고는 목록에서 뺀다
  req = req.or(openNoticesFilter(now));
  if (q.status === 'open') req = req.lte('subscription_starts_at', nowIso).gte('subscription_ends_at', nowIso);
  if (q.status === 'upcoming') req = req.gt('subscription_starts_at', nowIso);
  if (q.category) req = req.eq('category', q.category);
  const types = homeTypeFilter(q.types);
  if (types) req = req.or(types);
  if (q.depositMax !== null) req = req.lte('deposit_min', q.depositMax);
  if (q.rentMax !== null) req = req.lte('rent_min', q.rentMax);
  // 띄어 쓴 말은 모두 들어 있어야 한다. PostgREST 문법에 쓰이는 글자는 뺀다
  for (const word of q.text.replace(/[^\p{L}\p{N}\s·-]/gu, ' ').split(/\s+/).filter(Boolean)) {
    req = req.or(`title.ilike.*${word}*,region_sigungu.ilike.*${word}*,region_sido.ilike.*${word}*`);
  }
  if (q.regions.length) req = req.in('region_sido', q.regions.flatMap(sidoNames));
  req =
    q.sort === 'deadline'
      ? req.order('subscription_ends_at', { ascending: true, nullsFirst: false }).order('first_seen_at', { ascending: false })
      : req.order('first_seen_at', { ascending: false });
  const from = page * PAGE_SIZE;
  const { data, error, count } = await req.order('id').range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as NoticeCardRow[];
  return { cards: await withChances(rows.map(toCard)), count };
}

type Status = 'loading' | 'ready' | 'error';

/** 목록. 필터가 바뀌면 처음부터, loadMore로 다음 쪽 */
export function useNoticeList(q: NoticeQuery, now: Date) {
  const [items, setItems] = useState<ListItem[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const page = useRef(0);
  const done = useRef(false);
  const busy = useRef(false);
  const gen = useRef(0);
  const key = JSON.stringify(q);

  const load = useCallback(
    async (reset: boolean) => {
      if (!supabaseConfigured) return;
      if (!reset && (busy.current || done.current)) return;
      const my = reset ? ++gen.current : gen.current;
      busy.current = true;
      if (reset) {
        page.current = 0;
        done.current = false;
      }
      try {
        const { cards, count } = await fetchPage(JSON.parse(key) as NoticeQuery, page.current, now);
        if (my !== gen.current) return;
        setItems((prev) => (reset ? cards : [...prev, ...cards]));
        if (count != null) setTotal(count);
        page.current += 1;
        done.current = cards.length < PAGE_SIZE;
        setStatus('ready');
        setError(null);
      } catch (e) {
        if (my !== gen.current) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus((s) => (reset || s === 'loading' ? 'error' : s));
      } finally {
        if (my === gen.current) busy.current = false;
      }
    },
    [key, now],
  );

  // 필터가 바뀌면 새 결과가 올 때까지 이전 목록을 그대로 둔다 (빈 화면 깜빡임 없음)
  useEffect(() => {
    load(true);
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }, [load]);

  const loadMore = useCallback(() => load(false), [load]);
  const retry = useCallback(() => {
    setStatus('loading');
    load(true);
  }, [load]);

  if (!supabaseConfigured) {
    return { items, total, status: 'error' as const, error: 'Supabase 주소가 설정되지 않았어요 (.env.local)', refreshing, refresh, loadMore, retry };
  }
  return { items, total, status, error, refreshing, refresh, loadMore, retry };
}

export interface HouseTypeRow {
  id: string;
  /** 여러 단지 공고에서 이 주택형의 단지 */
  unit_id: string | null;
  house_type_name: string;
  exclusive_area: number | null;
  supply_households: number | null;
  deposit: number | null;
  monthly_rent: number | null;
  sale_price: number | null;
  amount_note: string | null;
}

export interface RoundRow {
  id: string;
  kind: RoundKind;
  label: string | null;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  raw_text?: string | null;
}

export interface FileRow {
  id: string;
  kind: string;
  name: string | null;
  url: string;
  /** 여러 단지 공고에서 이 파일의 단지 이름. 공통 파일은 null */
  group_label: string | null;
}

export interface UnitRow {
  id: string;
  source_unit_key: string;
  complex_name: string | null;
  region_sigungu: string | null;
  supply_count: number | null;
  /** 이 단지의 최저 금액 (주택형 금액이 없을 때 쓴다) */
  min_deposit: number | null;
  min_monthly_rent: number | null;
  min_sale_price: number | null;
}

export interface NoticeDetail {
  card: NoticeCardRow;
  announceDate: string | null;
  contact: string | null;
  mobileUrl: string | null;
  earlyClosePossible: boolean;
  supplyCount: number | null;
  rounds: RoundRow[];
  houseTypes: HouseTypeRow[];
  files: FileRow[];
  /** 단지 (여러 단지 공고면 둘 이상) */
  units: UnitRow[];
  /** 계층별 자격 조건 (없으면 빈 배열) */
  eligibility: NoticeEligibility[];
  /** 공고문 PDF 금액표에서 읽은 금액 (주택형 금액이 없을 때 쓴다) */
  pdfAmounts: PdfAmountRow[];
  /** 주택형 금액을 마이홈포털에서 채웠는지 (출처를 적는다) */
  webAmounts: boolean;
  /** 당첨 가능성 계산 재료 (notice_chance: 이 공고의 실제 경쟁률 또는 같은 지역 비슷한 지난 공고). 자료가 없으면 빈 배열 */
  chance: ChanceRow[];
}

export interface PdfAmountRow {
  house_type_name: string | null;
  exclusive_area: number | null;
  deposit: number;
  monthly_rent: number | null;
  sort_order: number;
}


function fillWebAmounts(types: readonly HouseTypeRow[], units: readonly UnitRow[], web: readonly (WebAmount & { id: number })[]): readonly HouseTypeRow[] {
  if (web.length === 0) return types;
  if (types.length === 0) {
    // 단지가 둘 이상이면 주택형 이름이 겹친다("59타입" 둘) → 단지 이름을 붙인다
    const many = new Set(web.map((w) => w.house_sn)).size > 1;
    return web.map((w) => ({
      id: `web-${w.id}`,
      unit_id: units.find((u) => u.source_unit_key === String(w.house_sn))?.id ?? null,
      house_type_name: [many && w.complex_name, w.house_type_name].filter(Boolean).join(' ') || '주택형 미상',
      exclusive_area: w.exclusive_area,
      supply_households: w.households,
      deposit: w.deposit,
      monthly_rent: w.monthly_rent,
      sale_price: w.sale_price,
      amount_note: null,
    }));
  }
  const rowsOf = new Map([null, ...units].map((u) => [u?.id ?? null, webRowsForUnit(u?.complex_name ?? null, types.filter((t) => t.unit_id === (u?.id ?? null)), web)]));
  return types.map((h) => {
    if (h.deposit !== null || h.monthly_rent !== null || h.sale_price !== null) return h;
    const w = webAmountFor(h, rowsOf.get(h.unit_id) ?? []);
    return w ? { ...h, deposit: w.deposit, monthly_rent: w.monthly_rent, sale_price: w.sale_price, amount_note: null } : h;
  });
}

async function fetchDetail(id: string): Promise<NoticeDetail | null> {
  const [card, full, chance] = await Promise.all([
    supabase.from('notice_cards').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('notices')
      .select(
        'announce_date, contact, mobile_url, early_close_possible, notice_rounds(id, kind, label, starts_at, ends_at, sort_order, raw_text), notice_house_types(id, unit_id, house_type_name, exclusive_area, supply_households, deposit, monthly_rent, sale_price, amount_note), notice_files(id, kind, name, url, group_label), notice_units(id, source_unit_key, complex_name, region_sigungu, supply_count, min_deposit, min_monthly_rent, min_sale_price), notice_eligibility(target_group, age_min, age_max, income_limit_pct, income_basis, income_small_plus, unmarried_required, asset_limit, car_asset_limit, homeless_required, subscription_account_required, subscription_months_min, residence_region_required, marriage_years_max, children_min, parse_confidence), notice_pdf_amounts(house_type_name, exclusive_area, deposit, monthly_rent, sort_order), notice_web_amounts(id, house_sn, complex_name, house_type_name, exclusive_area, households, deposit, monthly_rent, sale_price, sort_order), notice_pdf_schedule(winner_at)',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase.rpc('notice_chance', { p_notice_id: id }),
  ]);
  if (card.error) throw new Error(card.error.message);
  if (full.error) throw new Error(full.error.message);
  if (!card.data || !full.data) return null;
  const f = full.data as unknown as {
    announce_date: string | null;
    contact: string | null;
    mobile_url: string | null;
    early_close_possible: boolean;
    notice_rounds: RoundRow[];
    notice_house_types: HouseTypeRow[];
    notice_files: FileRow[];
    notice_units: UnitRow[] | null;
    notice_eligibility: NoticeEligibility[] | null;
    notice_pdf_amounts: PdfAmountRow[] | null;
    notice_web_amounts: (WebAmount & { id: number; sort_order: number })[] | null;
    /** 기본키가 notice_id라 PostgREST가 객체 하나(또는 null)로 준다 */
    notice_pdf_schedule: { winner_at: string } | { winner_at: string }[] | null;
  };
  const pdfSchedule = Array.isArray(f.notice_pdf_schedule) ? f.notice_pdf_schedule[0] : f.notice_pdf_schedule;
  // 주택형 금액이 비어 있으면 마이홈포털에서 읽은 금액을 넣는다. 주택형을 아예 모르는 공고는 그 목록을 주택형으로 쓴다
  const web = [...(f.notice_web_amounts ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((r) => ({ ...r, deposit: num(r.deposit), monthly_rent: num(r.monthly_rent), sale_price: num(r.sale_price), exclusive_area: num(r.exclusive_area) }));
  const houseTypes = fillWebAmounts(f.notice_house_types, f.notice_units ?? [], web);
  return {
    card: card.data as NoticeCardRow,
    announceDate: f.announce_date,
    contact: f.contact,
    mobileUrl: f.mobile_url,
    earlyClosePossible: f.early_close_possible,
    // 카드 뷰는 공고문 PDF에서 읽은 세대수까지 합친 값
    supplyCount: (card.data as NoticeCardRow).supply_count_total,
    // 당첨자 발표가 없으면 공고문 PDF에서 읽은 일시를 붙인다
    rounds: withPdfWinner(f.notice_rounds, pdfSchedule?.winner_at),
    houseTypes: [...houseTypes].sort(
      (a, b) => (a.exclusive_area ?? 0) - (b.exclusive_area ?? 0) || a.house_type_name.localeCompare(b.house_type_name),
    ),
    files: f.notice_files,
    webAmounts: web.length > 0 && houseTypes.some((h, i) => h !== f.notice_house_types[i]),
    units: f.notice_units ?? [],
    eligibility: (f.notice_eligibility ?? []).map((e) => ({
      ...e,
      asset_limit: e.asset_limit === null ? null : Number(e.asset_limit),
      car_asset_limit: e.car_asset_limit === null ? null : Number(e.car_asset_limit),
      parse_confidence: e.parse_confidence === null ? null : Number(e.parse_confidence),
    })),
    // bigint·numeric은 문자열로 올 수 있다
    // 경쟁률은 덤: 실패해도 상세는 보인다. numeric은 문자열로 올 수 있다
    chance: chance.error
      ? []
      : ((chance.data ?? []) as ChanceRow[]).map(toChanceRow),
    pdfAmounts: [...(f.notice_pdf_amounts ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((r) => ({
        ...r,
        deposit: Number(r.deposit),
        monthly_rent: r.monthly_rent === null ? null : Number(r.monthly_rent),
        exclusive_area: r.exclusive_area === null ? null : Number(r.exclusive_area),
      })),
  };
}

export function useNoticeDetail(id: string | undefined) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data: NoticeDetail | null; error: string | null } | null>(null);
  const key = `${id}:${attempt}`;

  useEffect(() => {
    if (!id) return;
    let alive = true;
    fetchDetail(id)
      .then((data) => alive && setResult({ key, data, error: null }))
      .catch((e: unknown) => alive && setResult({ key, data: null, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
  }, [id, key]);

  // 지금 요청한 공고의 결과가 아직 없으면 불러오는 중
  const current = result?.key === key ? result : null;
  const status: Status | 'missing' = !current ? 'loading' : current.error ? 'error' : current.data ? 'ready' : 'missing';
  return { data: current?.data ?? null, status, error: current?.error ?? null, retry: () => setAttempt((n) => n + 1) };
}
