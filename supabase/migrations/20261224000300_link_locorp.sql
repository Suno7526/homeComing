-- 지방공사 게시판(locorp)과 마이홈·청약홈으로 함께 들어온 같은 임대 공고를 하나로 잇는다.
-- 금액이 있는 마이홈·청약홈 공고를 남기고 게시판 공고는 가린다(previous_notice_id). 접수기간은 기관 원문을 우선한다.
-- 예: 안양도시공사 2026-11-30 공고 — 마이홈 종료일 2027-03-31, 원문 접수 2026-12-14 ~ 12-18.
create table public.notice_round_overrides (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  from_notice_id uuid references public.notices (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.notice_round_overrides enable row level security;
revoke all on public.notice_round_overrides from public, anon, authenticated;
grant select, insert, update, delete on public.notice_round_overrides to service_role;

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
    region_sido, region_sigungu, region_areas, detail_url, mobile_url, contact,
    price_deposit_min, price_rent_min, price_sale_min, supply_count_total,
    providers, raw, content_hash, last_seen_at
  ) values (
    v_source, v_key, p->>'lh_pan_id', coalesce(p->>'agency_name', '미상'), p->>'title',
    (p->>'category')::public.notice_category, p->>'supply_type', p->>'house_type',
    coalesce((p->>'is_correction')::boolean, false), v_prev, (p->>'announce_date')::date,
    coalesce((p->>'schedule_kind')::public.schedule_kind, 'tbd'), coalesce((p->>'early_close_possible')::boolean, false),
    p->>'region_sido', p->>'region_sigungu',
    case when jsonb_typeof(p->'region_areas') = 'array' then array(select jsonb_array_elements_text(p->'region_areas')) end,
    p->>'detail_url', p->>'mobile_url', p->>'contact',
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
    region_areas = excluded.region_areas,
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

  -- 기관 원문에서 확인한 접수기간이 있으면 그것을 쓴다 (마이홈은 종료일이 틀릴 때가 있다)
  update pg_temp.ingest_rounds t set starts_at = o.starts_at, ends_at = o.ends_at
  from public.notice_round_overrides o
  where o.notice_id = v_id and t.kind = 'subscription'
    and (select count(*) from pg_temp.ingest_rounds x where x.kind = 'subscription') = 1;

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

  insert into public.notice_files (notice_id, kind, name, url, group_label)
  select v_id, f.kind, f.name, f.url, nullif(btrim(f.group_label), '')
  from jsonb_to_recordset(coalesce(p->'files', '[]'::jsonb)) as f(kind public.file_kind, name text, url text, group_label text)
  where f.url is not null
  on conflict (notice_id, url) do nothing;

  return case when v_existing.id is null then 'inserted' else 'updated' end;
end;
$$;

create function public.ingest_link_locorp()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  create temporary table if not exists pg_temp.locorp_pairs (keep_id uuid, board_id uuid) on commit drop;
  truncate pg_temp.locorp_pairs;
  -- 같은 기관, 게시일 3일 안, 같은 시·군. 어느 쪽이든 짝이 둘 이상이면 잇지 않는다
  insert into pg_temp.locorp_pairs
  select keep_id, board_id from (
    select k.id as keep_id, l.id as board_id,
           count(*) over (partition by k.id) as nk, count(*) over (partition by l.id) as nl
    from public.notices l
    join public.notices k
      on k.source in ('myhome', 'applyhome') and k.category = 'rent'
     and replace(k.agency_name, ' ', '') = replace(l.agency_name, ' ', '')
     and k.announce_date between l.announce_date - 3 and l.announce_date + 3
     and (k.region_sigungu is null or l.region_sigungu is null
          or split_part(k.region_sigungu, ' ', 1) = split_part(l.region_sigungu, ' ', 1))
    where l.source = 'locorp' and l.category = 'rent'
  ) p
  where nk = 1 and nl = 1;

  update public.notices n set previous_notice_id = p.board_id
  from pg_temp.locorp_pairs p
  where n.id = p.keep_id and n.previous_notice_id is null;

  -- 기관 원문의 접수기간 (접수 회차가 하나뿐일 때)
  insert into public.notice_round_overrides as o (notice_id, starts_at, ends_at, from_notice_id)
  select p.keep_id, min(r.starts_at), min(r.ends_at), p.board_id
  from pg_temp.locorp_pairs p
  join public.notice_rounds r on r.notice_id = p.board_id and r.kind = 'subscription'
  group by p.keep_id, p.board_id
  having count(*) = 1 and min(r.starts_at) is not null and min(r.ends_at) is not null
  on conflict (notice_id) do update set
    starts_at = excluded.starts_at, ends_at = excluded.ends_at, from_notice_id = excluded.from_notice_id, updated_at = now()
  where (o.starts_at, o.ends_at) is distinct from (excluded.starts_at, excluded.ends_at);

  update public.notice_rounds r set starts_at = o.starts_at, ends_at = o.ends_at
  from public.notice_round_overrides o
  where r.notice_id = o.notice_id and r.kind = 'subscription'
    and (r.starts_at, r.ends_at) is distinct from (o.starts_at, o.ends_at)
    and (select count(*) from public.notice_rounds x where x.notice_id = o.notice_id and x.kind = 'subscription') = 1;

  select count(*) into v_count from pg_temp.locorp_pairs;
  return v_count;
end;
$$;
revoke all on function public.ingest_link_locorp() from public, anon, authenticated;
grant execute on function public.ingest_link_locorp() to service_role;
