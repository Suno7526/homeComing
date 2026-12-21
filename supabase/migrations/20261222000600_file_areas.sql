-- 위치(시군구)가 없는 공고(지방공사·GH 등)의 주택목록 엑셀·공고문 PDF에서 읽은 단지 시군구 (ingest-pdf → pipeline.ts runAreaFile, pdf-areas.ts).
-- 수집(upsert)이 notices.region_*를 덮으므로 따로 둔다. 파일과 글자는 저장하지 않는다(시군구 이름만).
-- notice_cards.region_areas = 단지 시군구들 → 공급 지역(notices.region_areas) → 이 값.

create table if not exists public.notice_file_areas (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  areas text[] not null default '{}',
  read_at timestamptz not null default now()
);
alter table public.notice_file_areas enable row level security;
create policy "notice_file_areas are public" on public.notice_file_areas for select to anon, authenticated using (true);
comment on table public.notice_file_areas is '공고문 PDF·주택목록 엑셀에서 읽은 단지 시군구 (많이 나온 순)';

-- 받은 기록. 실패는 7일 동안 다시 받지 않는다
create table if not exists public.ingest_area_attempts (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  file_url text not null,
  ok boolean not null default false,
  attempted_at timestamptz not null default now()
);
alter table public.ingest_area_attempts enable row level security;
revoke all on public.ingest_area_attempts from anon, authenticated;

-- 대상: 앱에 보이는 공고 중 시군구·공급 지역이 비어 있고, 허용 호스트(client.ts BYTE_HOSTS)의 주택목록 엑셀이나 공고문 PDF가 있는 것.
-- 공고 하나에 파일 최대 2줄(엑셀·PDF). p_limit은 공고 수
create or replace function public.ingest_area_file_candidates(p_limit integer default 1)
returns table (source text, source_notice_id text, region_sido text, file_kind text, file_name text, file_url text)
language sql
stable
set search_path = ''
as $$
  with v as (
    select n.id, n.source, n.source_notice_id, n.region_sido, n.announce_date
    from public.notice_cards c
    join public.notices n on n.id = c.id
    where c.region_sigungu is null and c.region_areas is null
      and not exists (select 1 from public.ingest_area_attempts a
                      where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '7 days'))
      and (c.subscription_ends_at >= now() or coalesce(n.announce_date, n.first_seen_at::date) >= current_date - 60)
      and exists (select 1 from public.notice_files f where f.notice_id = n.id
                  and f.url ~ '^https://(apply-cdn\.gh\.or\.kr|www\.umca\.co\.kr|www\.dcco\.kr|www\.ih\.co\.kr|soco\.seoul\.go\.kr|www\.dudc\.or\.kr)/')
    order by n.announce_date desc nulls last, n.source_notice_id
    limit greatest(0, least(coalesce(p_limit, 1), 10))
  )
  select v.source::text, v.source_notice_id, v.region_sido, f.kind, f.name, f.url
  from v
  join lateral (
    (select 'xlsx'::text as kind, f.name, f.url
     from public.notice_files f
     where f.notice_id = v.id and f.name ~* '\.xlsx$' and f.name ~ '(주택|목록)'
       and f.url ~ '^https://(apply-cdn\.gh\.or\.kr|www\.umca\.co\.kr|www\.dcco\.kr|www\.ih\.co\.kr|soco\.seoul\.go\.kr|www\.dudc\.or\.kr)/'
     order by f.name limit 1)
    union all
    (select 'pdf'::text, f.name, f.url
     from public.notice_files f
     where f.notice_id = v.id and f.kind = 'pdf' and f.name ~ '공고'
       and f.name !~ '(평면|서식|양식|동의|위임|확인서|팸플릿|포스터|조감도|연락처|접수 ?방법|붙임서류)'
       and f.url ~ '^https://(apply-cdn\.gh\.or\.kr|www\.umca\.co\.kr|www\.dcco\.kr|www\.ih\.co\.kr|soco\.seoul\.go\.kr|www\.dudc\.or\.kr)/'
     order by (f.name ~ '공고문') desc, f.name limit 1)
  ) f on true;
$$;

-- p: { source, source_notice_id, file_url, ok, areas?: text[] }. ok=false면 시도만 적는다. 반환: set | marked | missing
create or replace function public.ingest_set_file_areas(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
  v_areas text[] := case when jsonb_typeof(p->'areas') = 'array'
                         then array(select btrim(x) from jsonb_array_elements_text(p->'areas') x where btrim(x) <> '' limit 30)
                         else '{}' end;
begin
  select id into v_id from public.notices
  where source = (p->>'source')::public.notice_source and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;
  insert into public.ingest_area_attempts (notice_id, file_url, ok, attempted_at)
  values (v_id, coalesce(p->>'file_url', ''), v_ok, now())
  on conflict (notice_id) do update set file_url = excluded.file_url, ok = excluded.ok, attempted_at = excluded.attempted_at;
  if not v_ok or cardinality(v_areas) = 0 then
    return 'marked';
  end if;
  insert into public.notice_file_areas (notice_id, areas, read_at) values (v_id, v_areas, now())
  on conflict (notice_id) do update set areas = excluded.areas, read_at = excluded.read_at;
  return 'set';
end;
$$;

revoke all on function public.ingest_area_file_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_file_areas(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_area_file_candidates(integer) to service_role;
grant execute on function public.ingest_set_file_areas(jsonb) to service_role;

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
   n.supply_count_total,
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

-- 대구도시개발공사 첨부(/dudc/boardDownload)를 2026-12-21부터 읽는다. 그 전에 상세를 읽은 최근 공고(첨부 없음)는 상세를 다시 읽게 뺀다
create or replace function public.ingest_locorp_detailed_ids()
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(n.source_notice_id), '{}')
  from public.notices n
  where n.source = 'locorp' and n.providers @> array['locorp_detail']
    and not (n.source_notice_id like 'daegu-%'
             and coalesce(n.announce_date, n.first_seen_at::date) >= current_date - 60
             and not exists (select 1 from public.notice_files f where f.notice_id = n.id));
$$;
