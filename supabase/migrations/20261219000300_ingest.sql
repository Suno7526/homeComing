-- M2: 수집 파이프라인 저장 계층
-- Edge Function(ingest)이 공고마다 ingest_upsert_notice(jsonb)를 부른다. 한 공고의 본문·단지·주택형·회차·첨부를 한 트랜잭션에서 맞춘다.

-- ───────── 컬럼 추가 ─────────
alter table public.notices
  add column providers text[] not null default '{}',
  add column last_seen_at timestamptz not null default now(),
  add column price_deposit_min bigint check (price_deposit_min >= 0),
  add column price_rent_min bigint check (price_rent_min >= 0),
  add column price_sale_min bigint check (price_sale_min >= 0),
  add column supply_count_total integer check (supply_count_total >= 0);

alter table public.notice_units
  add column min_deposit bigint check (min_deposit >= 0),
  add column min_monthly_rent bigint check (min_monthly_rent >= 0),
  add column min_sale_price bigint check (min_sale_price >= 0);

-- 회차는 지우고 다시 넣지 않고 (종류, 라벨)로 맞춘다. 지우면 예약 푸시(round_id)가 함께 사라진다
alter table public.notice_rounds
  add constraint notice_rounds_key unique nulls not distinct (notice_id, kind, label);

-- ───────── 수집 실행 기록 (서버 전용) ─────────
create table public.ingest_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'partial', 'failed')),
  stats jsonb not null default '{}'::jsonb,
  error text
);
create index ingest_runs_started_idx on public.ingest_runs (started_at desc);
alter table public.ingest_runs enable row level security;

-- ───────── 상세까지 받은 LH 공고 ID (PostgREST 행 수 제한을 피하려고 배열 하나로) ─────────
create or replace function public.ingest_lh_detailed_ids()
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(source_notice_id), '{}')
  from public.notices
  where source = 'lh' and providers @> array['lh_detail'];
$$;

-- ───────── 공고 하나 저장 ─────────
-- 반환: inserted | updated | unchanged | skipped_less_complete
create or replace function public.ingest_upsert_notice(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_source public.notice_source := (p->>'source')::public.notice_source;
  v_key text := p->>'source_notice_id';
  v_providers text[] := array(select jsonb_array_elements_text(coalesce(p->'providers', '[]'::jsonb)));
  v_existing record;
  v_id uuid;
  v_prev uuid;
  v_before jsonb;
  v_after jsonb;
begin
  if v_key is null or p->>'title' is null or p->>'category' is null then
    raise exception 'source_notice_id, title, category는 필수' using errcode = '22023';
  end if;

  select id, content_hash, providers into v_existing
  from public.notices
  where source = v_source and source_notice_id = v_key
  for update;

  if found then
    if v_existing.content_hash is not distinct from p->>'content_hash' then
      update public.notices set last_seen_at = now() where id = v_existing.id;
      return 'unchanged';
    end if;
    -- 이번 회차 데이터가 저장된 것보다 덜 완전하면(예: 상세 API를 이번엔 못 받음) 덮어쓰지 않는다
    if not (v_existing.providers <@ v_providers) then
      update public.notices set last_seen_at = now() where id = v_existing.id;
      return 'skipped_less_complete';
    end if;
  end if;

  -- 정정 전 공고: 'source:source_notice_id' (예: 'lh:0000061220', 'myhome:rent:21662')
  if p->>'previous_source_notice_id' like '%:%' then
    select id into v_prev from public.notices
    where source::text = split_part(p->>'previous_source_notice_id', ':', 1)
      and source_notice_id = substr(p->>'previous_source_notice_id', strpos(p->>'previous_source_notice_id', ':') + 1)
      and not (source = v_source and source_notice_id = v_key);
  end if;

  insert into public.notices as n (
    source, source_notice_id, lh_pan_id, agency_name, title, category, supply_type, house_type,
    is_correction, previous_notice_id, announce_date, schedule_kind, early_close_possible,
    region_sido, region_sigungu, detail_url, mobile_url, contact,
    price_deposit_min, price_rent_min, price_sale_min, supply_count_total,
    providers, raw, content_hash, last_seen_at
  ) values (
    v_source, v_key, p->>'lh_pan_id', coalesce(p->>'agency_name', '미상'), p->>'title',
    (p->>'category')::public.notice_category, p->>'supply_type', p->>'house_type',
    coalesce((p->>'is_correction')::boolean, false), v_prev, (p->>'announce_date')::date,
    coalesce((p->>'schedule_kind')::public.schedule_kind, 'tbd'), coalesce((p->>'early_close_possible')::boolean, false),
    p->>'region_sido', p->>'region_sigungu', p->>'detail_url', p->>'mobile_url', p->>'contact',
    (p->>'price_deposit_min')::bigint, (p->>'price_rent_min')::bigint, (p->>'price_sale_min')::bigint,
    (p->>'supply_count_total')::integer,
    v_providers, coalesce(p->'raw', '{}'::jsonb), p->>'content_hash', now()
  )
  on conflict (source, source_notice_id) do update set
    lh_pan_id = excluded.lh_pan_id,
    agency_name = excluded.agency_name,
    title = excluded.title,
    category = excluded.category,
    supply_type = excluded.supply_type,
    house_type = excluded.house_type,
    is_correction = excluded.is_correction,
    previous_notice_id = coalesce(excluded.previous_notice_id, n.previous_notice_id),
    announce_date = excluded.announce_date,
    schedule_kind = excluded.schedule_kind,
    early_close_possible = excluded.early_close_possible,
    region_sido = excluded.region_sido,
    region_sigungu = excluded.region_sigungu,
    detail_url = excluded.detail_url,
    mobile_url = excluded.mobile_url,
    contact = excluded.contact,
    price_deposit_min = excluded.price_deposit_min,
    price_rent_min = excluded.price_rent_min,
    price_sale_min = excluded.price_sale_min,
    supply_count_total = excluded.supply_count_total,
    providers = excluded.providers,
    raw = excluded.raw,
    content_hash = excluded.content_hash,
    last_seen_at = excluded.last_seen_at
  returning id into v_id;

  -- 회차: 변경 전 접수 일정 스냅샷 → 맞추기 → 변경 후 스냅샷 (푸시 시점은 접수 일정만 본다)
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'starts_at', starts_at, 'ends_at', ends_at)
                            order by kind, label nulls first), '[]'::jsonb)
    into v_before from public.notice_rounds where notice_id = v_id and kind = 'subscription';

  create temporary table if not exists pg_temp.ingest_rounds (
    kind public.round_kind, label text, starts_at timestamptz, ends_at timestamptz, raw_text text, sort_order smallint
  ) on commit drop;
  truncate pg_temp.ingest_rounds;
  insert into pg_temp.ingest_rounds
  select r.kind, r.label, r.starts_at, r.ends_at, r.raw_text, coalesce(r.sort_order, 0)
  from jsonb_to_recordset(coalesce(p->'rounds', '[]'::jsonb))
    as r(kind public.round_kind, label text, starts_at timestamptz, ends_at timestamptz, raw_text text, sort_order smallint);

  delete from public.notice_rounds nr
  where nr.notice_id = v_id
    and not exists (select 1 from pg_temp.ingest_rounds t where t.kind = nr.kind and t.label is not distinct from nr.label);

  insert into public.notice_rounds as nr (notice_id, kind, label, starts_at, ends_at, raw_text, sort_order)
  select v_id, t.kind, t.label, t.starts_at, t.ends_at, t.raw_text, t.sort_order from pg_temp.ingest_rounds t
  on conflict (notice_id, kind, label) do update set
    starts_at = excluded.starts_at, ends_at = excluded.ends_at, raw_text = excluded.raw_text, sort_order = excluded.sort_order;

  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'starts_at', starts_at, 'ends_at', ends_at)
                            order by kind, label nulls first), '[]'::jsonb)
    into v_after from public.notice_rounds where notice_id = v_id and kind = 'subscription';

  -- 일정이 없다가 생긴 것(상세를 처음 받음)은 변경이 아니다. 있던 일정이 바뀐 것만 기록한다
  if v_existing.id is not null and v_before <> '[]'::jsonb and v_before is distinct from v_after then
    insert into public.notice_schedule_changes (notice_id, before, after) values (v_id, v_before, v_after);
  end if;

  -- 단지·주택형·첨부는 다른 테이블이 참조하지 않으므로 통째로 바꾼다
  delete from public.notice_house_types where notice_id = v_id;
  delete from public.notice_units where notice_id = v_id;
  delete from public.notice_files where notice_id = v_id;

  insert into public.notice_units (
    notice_id, source_unit_key, complex_name, address, region_sido, region_sigungu, pnu, heating,
    total_households, supply_count, supply_unit, move_in_expected, min_deposit, min_monthly_rent, min_sale_price
  )
  select distinct on (u.source_unit_key) v_id, u.source_unit_key, u.complex_name, u.address, u.region_sido, u.region_sigungu,
         u.pnu, u.heating, u.total_households, u.supply_count, u.supply_unit, u.move_in_expected,
         u.min_deposit, u.min_monthly_rent, u.min_sale_price
  from jsonb_to_recordset(coalesce(p->'units', '[]'::jsonb)) as u(
    source_unit_key text, complex_name text, address text, region_sido text, region_sigungu text, pnu text, heating text,
    total_households integer, supply_count integer, supply_unit text, move_in_expected text,
    min_deposit bigint, min_monthly_rent bigint, min_sale_price bigint)
  where u.source_unit_key is not null;

  insert into public.notice_house_types (
    notice_id, unit_id, house_type_name, exclusive_area, supply_area, households, supply_households,
    deposit, monthly_rent, sale_price, amount_note
  )
  select v_id, nu.id, h.house_type_name, nullif(h.exclusive_area, 0), nullif(h.supply_area, 0), h.households,
         h.supply_households, h.deposit, h.monthly_rent, h.sale_price, h.amount_note
  from jsonb_to_recordset(coalesce(p->'house_types', '[]'::jsonb)) as h(
    unit_key text, house_type_name text, exclusive_area numeric, supply_area numeric, households integer,
    supply_households integer, deposit bigint, monthly_rent bigint, sale_price bigint, amount_note text)
  left join public.notice_units nu on nu.notice_id = v_id and nu.source_unit_key = h.unit_key
  where h.house_type_name is not null;

  insert into public.notice_files (notice_id, kind, name, url)
  select v_id, f.kind, f.name, f.url
  from jsonb_to_recordset(coalesce(p->'files', '[]'::jsonb)) as f(kind public.file_kind, name text, url text)
  where f.url is not null
  on conflict (notice_id, url) do nothing;

  return case when v_existing.id is null then 'inserted' else 'updated' end;
end;
$$;

-- 서버(service_role)만 호출한다
revoke all on function public.ingest_upsert_notice(jsonb) from public, anon, authenticated;
revoke all on function public.ingest_lh_detailed_ids() from public, anon, authenticated;
grant execute on function public.ingest_upsert_notice(jsonb) to service_role;
grant execute on function public.ingest_lh_detailed_ids() to service_role;
