-- 상세·게시판에 없는 모집 세대수를 공고문에서 읽어 둔다 (ingest-pdf → pipeline.ts runAmountPdf, pdf-supply.ts).
-- 수집(upsert)이 notices.supply_count_total을 덮으므로 따로 둔다. 금액이 공고문에 없으면 주택목록 엑셀(list_url)에서도 읽는다.

create table if not exists public.notice_pdf_supply (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  supply_count integer not null check (supply_count > 0),
  read_at timestamptz not null default now()
);
alter table public.notice_pdf_supply enable row level security;
create policy "notice_pdf_supply are public" on public.notice_pdf_supply for select to anon, authenticated using (true);
comment on table public.notice_pdf_supply is '공고문 PDF에서 읽은 모집 세대(호·명) 수';

-- 돌려주는 열이 늘어 새로 만든다. 접수가 아직 안 끝난 공고부터. 매각·분양은 보증금표가 없어 뺀다
drop function if exists public.ingest_amount_pdf_candidates(integer);
create function public.ingest_amount_pdf_candidates(p_limit integer default 1)
returns table (source text, source_notice_id text, title text, house_type text, file_name text, file_url text, list_url text)
language sql
stable
set search_path = ''
as $$
  with v as (
    select n.*,
      exists (select 1 from public.notice_rounds r
              where r.notice_id = n.id and r.kind = 'subscription' and r.ends_at >= now()) as is_open
    from public.notices n
    where n.source in ('seoul_youth', 'gh', 'locorp')
      and n.title !~ '(매각|분양)'
      and (
        (n.price_deposit_min is null and n.price_rent_min is null
          and not exists (select 1 from public.notice_house_types t
                          where t.notice_id = n.id and (t.deposit is not null or t.monthly_rent is not null))
          and not exists (select 1 from public.notice_pdf_amounts a where a.notice_id = n.id))
        or (n.supply_count_total is null
          and not exists (select 1 from public.notice_pdf_supply s where s.notice_id = n.id))
      )
      and not exists (select 1 from public.notices c where c.previous_notice_id = n.id)
      and not exists (select 1 from public.ingest_amount_attempts a
                      where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '7 days'))
  )
  select v.source::text, v.source_notice_id, v.title, v.house_type, f.name, f.url,
    (select l.url from public.notice_files l
     where l.notice_id = v.id and l.name ~* '\.xlsx$' and l.name ~ '(주택|목록)' and l.url ~ '^https://(apply-cdn\.gh\.or\.kr|www\.umca\.co\.kr|www\.dcco\.kr|www\.ih\.co\.kr|soco\.seoul\.go\.kr|www\.dudc\.or\.kr)/'
     order by l.name limit 1)
  from v
  join lateral (
    (select f.name, f.url
     from public.notice_files f
     where f.notice_id = v.id and f.kind = 'pdf' and f.name ~ '공고'
       and f.name !~ '(평면|서식|양식|동의|위임|확인서|팸플릿|안내도|목록|포스터|배치도|조감도|연락처|접수 ?방법|붙임서류)'
     order by (f.name ~ '공고문') desc, f.name
     limit 1)
    union all
    select '공고문', 'https://soco.seoul.go.kr/coHouse/cmmn/file/fileDown.do?atchFileId=' || (v.raw->'soco'->>'atchFileId') || '&fileSn=1'
    where v.source = 'seoul_youth' and coalesce(v.raw->'soco'->>'atchFileId', '') ~ '^[0-9a-f]{32}$'
  ) f on true
  where v.is_open or coalesce(v.announce_date, v.first_seen_at::date) >= current_date - 60
  order by v.is_open desc, v.announce_date desc nulls last, v.source_notice_id
  limit greatest(0, least(coalesce(p_limit, 1), 10));
$$;

-- p: { source, source_notice_id, file_url, ok, rows?, supply_count? }. 금액이나 세대수 하나라도 저장하면 set.
-- rows가 비면 전에 저장한 금액은 그대로 둔다
create or replace function public.ingest_set_pdf_amounts(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
  v_supply integer := case when jsonb_typeof(p->'supply_count') = 'number' then (p->>'supply_count')::integer end;
  v_has_rows boolean := jsonb_typeof(p->'rows') = 'array' and jsonb_array_length(p->'rows') > 0;
begin
  select id into v_id from public.notices
  where source = (p->>'source')::public.notice_source and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;
  insert into public.ingest_amount_attempts (notice_id, file_url, ok, attempted_at)
  values (v_id, coalesce(p->>'file_url', ''), v_ok, now())
  on conflict (notice_id) do update set file_url = excluded.file_url, ok = excluded.ok, attempted_at = excluded.attempted_at;
  if not v_ok or (not v_has_rows and coalesce(v_supply, 0) <= 0) then
    return 'marked';
  end if;
  if v_supply > 0 then
    insert into public.notice_pdf_supply (notice_id, supply_count, read_at) values (v_id, v_supply, now())
    on conflict (notice_id) do update set supply_count = excluded.supply_count, read_at = excluded.read_at;
  end if;
  if v_has_rows then
    delete from public.notice_pdf_amounts where notice_id = v_id;
    insert into public.notice_pdf_amounts (notice_id, house_type_name, exclusive_area, deposit, monthly_rent, households, sort_order)
    select v_id, nullif(btrim(r.name), ''), r.area, r.deposit, r.rent, r.households, (o.i - 1)::integer
    from jsonb_array_elements(p->'rows') with ordinality as o(e, i)
    cross join lateral jsonb_to_record(o.e) as r(name text, area numeric, deposit bigint, rent bigint, households integer)
    where r.deposit > 0;
  end if;
  return 'set';
end;
$$;

revoke all on function public.ingest_amount_pdf_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_pdf_amounts(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_amount_pdf_candidates(integer) to service_role;
grant execute on function public.ingest_set_pdf_amounts(jsonb) to service_role;

create or replace view public.notice_cards with (security_invoker = true) as
SELECT n.id,
   n.source,
   n.agency_name,
   n.title,
   n.category,
   n.supply_type,
   n.house_type,
   n.region_sido,
   n.region_sigungu,
   n.schedule_kind,
   n.early_close_possible,
   n.announce_date,
   COALESCE(n.supply_count_total, ( SELECT ps.supply_count
           FROM notice_pdf_supply ps
          WHERE ps.notice_id = n.id)) AS supply_count_total,
   n.is_correction,
   n.detail_url,
   n.first_seen_at,
   COALESCE(LEAST(n.price_deposit_min, h.deposit_min), pa.deposit_min) AS deposit_min,
   COALESCE(h.deposit_max, pa.deposit_max) AS deposit_max,
   COALESCE(LEAST(n.price_rent_min, h.rent_min), pa.rent_min) AS rent_min,
   COALESCE(h.rent_max, pa.rent_max) AS rent_max,
   LEAST(n.price_sale_min, h.sale_min) AS sale_min,
   h.sale_max,
   r.starts_at AS subscription_starts_at,
   r.ends_at AS subscription_ends_at,
   COALESCE(h.area_min, pa.area_min) AS area_min,
   COALESCE(h.area_max, pa.area_max) AS area_max,
   COALESCE(u.areas, n.region_areas, ( SELECT fa.areas
           FROM notice_file_areas fa
          WHERE fa.notice_id = n.id AND cardinality(fa.areas) > 0)) AS region_areas
  FROM notices n
    LEFT JOIN LATERAL ( SELECT min(t.deposit) AS deposit_min,
           max(t.deposit) AS deposit_max,
           min(t.monthly_rent) AS rent_min,
           max(t.monthly_rent) AS rent_max,
           min(t.sale_price) AS sale_min,
           max(t.sale_price) AS sale_max,
           min(t.exclusive_area) AS area_min,
           max(t.exclusive_area) AS area_max
          FROM notice_house_types t
         WHERE t.notice_id = n.id) h ON true
    LEFT JOIN LATERAL ( SELECT min(a.deposit) AS deposit_min,
           max(a.deposit) AS deposit_max,
           min(a.monthly_rent) AS rent_min,
           max(a.monthly_rent) AS rent_max,
           min(a.exclusive_area) AS area_min,
           max(a.exclusive_area) AS area_max
          FROM notice_pdf_amounts a
         WHERE a.notice_id = n.id) pa ON true
    LEFT JOIN LATERAL ( SELECT min(x.starts_at) AS starts_at,
           max(x.ends_at) AS ends_at
          FROM notice_rounds x
         WHERE x.notice_id = n.id AND x.kind = 'subscription'::round_kind) r ON true
    LEFT JOIN LATERAL ( SELECT array_agg(DISTINCT x.region_sigungu ORDER BY x.region_sigungu) AS areas
          FROM notice_units x
         WHERE x.notice_id = n.id AND x.region_sigungu IS NOT NULL AND NULLIF(btrim(x.complex_name), ''::text) IS NOT NULL) u ON true
 WHERE NOT (EXISTS ( SELECT 1
          FROM notices c
         WHERE c.previous_notice_id = n.id));

-- 읽는 법이 바뀌어 한 번만 다시 읽는다. 지방공사 금액은 기본 조건 없이 전환 조건만 남은 것이 있어 지운다
delete from public.ingest_amount_attempts;
delete from public.notice_pdf_amounts a using public.notices n where n.id = a.notice_id and n.source = 'locorp';
