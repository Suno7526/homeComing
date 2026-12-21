-- 여러 단지를 한 번에 모집하는 공고(LH "부천시 행복주택" 등): 첨부 파일이 어느 단지 것인지 남긴다.
-- group_label은 회차 label·단지 complex_name과 같은 이름(LH LCC_NT_NM). 공통 공고문은 null.
alter table public.notice_files add column if not exists group_label text;

-- ingest_upsert_notice: 첨부 insert에 group_label만 더했다 (나머지는 20261219000300과 같다)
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

  insert into public.notice_files (notice_id, kind, name, url, group_label)
  select v_id, f.kind, f.name, f.url, nullif(btrim(f.group_label), '')
  from jsonb_to_recordset(coalesce(p->'files', '[]'::jsonb)) as f(kind public.file_kind, name text, url text, group_label text)
  where f.url is not null
  on conflict (notice_id, url) do nothing;

  return case when v_existing.id is null then 'inserted' else 'updated' end;
end;
$$;

revoke all on function public.ingest_upsert_notice(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_upsert_notice(jsonb) to service_role;

-- 이미 저장된 LH 공고는 원본(raw)의 단지별 첨부에서 한 번 채운다 (단지가 둘 이상인 공고만)
with sbd as (
  select n.id as notice_id, btrim(x->>'AHFL_URL') as url, nullif(btrim(x->>'LCC_NT_NM'), '') as name
  from public.notices n
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(n.raw->'lh'->'detail'->'dsSbdAhfl') = 'array' then n.raw->'lh'->'detail'->'dsSbdAhfl' else '[]'::jsonb end
  ) x
  where n.source = 'lh'
), multi as (
  select notice_id from sbd group by notice_id having count(distinct name) > 1
)
update public.notice_files f
set group_label = s.name
from sbd s
join multi m using (notice_id)
where f.notice_id = s.notice_id and f.url = s.url and f.group_label is null;
