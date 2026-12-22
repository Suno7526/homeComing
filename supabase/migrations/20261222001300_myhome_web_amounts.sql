-- 마이홈포털 공고 상세 화면에서 읽은 주택형별 금액 (ingest-pdf → pipeline.ts runMyhomeAmounts, myhome-web.ts).
-- LH API가 주택형 금액을 "공고문 참조"로만 줄 때 채운다. 수집(upsert)이 notice_house_types를 다시 쓰므로 따로 둔다.
-- 화면은 저장하지 않는다(단지 순번·이름, 주택형, 숫자만). 끄려면 body myhome_limit=0, 지우려면 이 표를 비운다.

create table if not exists public.notice_web_amounts (
  id bigint generated always as identity primary key,
  notice_id uuid not null references public.notices (id) on delete cascade,
  house_sn integer not null default 0,
  complex_name text,
  house_type_name text,
  exclusive_area numeric,
  households integer,
  deposit bigint check (deposit > 0),
  monthly_rent bigint check (monthly_rent > 0),
  sale_price bigint check (sale_price > 0),
  sort_order integer not null default 0
);
create index if not exists notice_web_amounts_notice_idx on public.notice_web_amounts (notice_id);
alter table public.notice_web_amounts enable row level security;
create policy "notice_web_amounts are public" on public.notice_web_amounts for select to anon, authenticated using (true);
comment on table public.notice_web_amounts is '마이홈포털 상세 화면에서 읽은 주택형별 보증금·월세·분양가 (원)';

create table if not exists public.ingest_myhome_attempts (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  ok boolean not null default false,
  content_hash text,
  attempted_at timestamptz not null default now()
);
alter table public.ingest_myhome_attempts enable row level security;
revoke all on public.ingest_myhome_attempts from anon, authenticated;

-- 대상: 접수가 끝나지 않았고 주택형 금액이 빈(또는 주택형이 없는) 마이홈 공고.
-- 한 번 읽으면 공고 내용이 바뀔 때만 다시 읽고, 실패는 하루 뒤에 다시 한다. houseSn 0(매입임대 모집)은 금액이 없어 뺀다
create or replace function public.ingest_myhome_amount_candidates(p_limit integer default 3)
returns table (source text, source_notice_id text, pblanc_id text, house_sn text, kind text)
language sql
stable
set search_path = ''
as $$
  select n.source::text, n.source_notice_id, x.pblanc_id, x.house_sn,
         case when x.pc_url like '%selectLttotHouseDetailView%' then 'sale' else 'rent' end
  from public.notice_cards c
  join public.notices n on n.id = c.id
  cross join lateral (
    select e->>'pblancId' as pblanc_id, e->>'houseSn' as house_sn, e->>'pcUrl' as pc_url
    from jsonb_array_elements(case when jsonb_typeof(n.raw->'myhome') = 'array' then n.raw->'myhome' else '[]'::jsonb end) e
    where e->>'pblancId' ~ '^[0-9]+$' and e->>'houseSn' ~ '^[1-9][0-9]*$'
    order by (e->>'houseSn')::integer
    limit 1
  ) x
  where c.subscription_ends_at >= now()
    and not exists (select 1 from public.notice_pdf_amounts a where a.notice_id = n.id)
    and (not exists (select 1 from public.notice_house_types h where h.notice_id = n.id)
         or exists (select 1 from public.notice_house_types h where h.notice_id = n.id and h.deposit is null and h.sale_price is null))
    and not exists (select 1 from public.ingest_myhome_attempts t
                    where t.notice_id = n.id
                      and ((t.ok and t.content_hash is not distinct from n.content_hash) or (not t.ok and t.attempted_at > now() - interval '1 day')))
  order by c.subscription_ends_at, n.source_notice_id
  limit greatest(0, least(coalesce(p_limit, 3), 10));
$$;

-- p: { source, source_notice_id, ok, rows?: [{house_sn,name,area,deposit,rent,sale,households}] }. 반환: set | marked | missing
create or replace function public.ingest_set_myhome_amounts(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_hash text;
  v_raw jsonb;
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
begin
  select id, content_hash, case when jsonb_typeof(raw->'myhome') = 'array' then raw->'myhome' else '[]'::jsonb end
  into v_id, v_hash, v_raw from public.notices
  where source = (p->>'source')::public.notice_source and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;
  insert into public.ingest_myhome_attempts (notice_id, ok, content_hash, attempted_at) values (v_id, v_ok, v_hash, now())
  on conflict (notice_id) do update set ok = excluded.ok, content_hash = excluded.content_hash, attempted_at = excluded.attempted_at;
  if not v_ok or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') = 0 then
    return 'marked';
  end if;
  delete from public.notice_web_amounts where notice_id = v_id;
  insert into public.notice_web_amounts (notice_id, house_sn, complex_name, house_type_name, exclusive_area, households, deposit, monthly_rent, sale_price, sort_order)
  select v_id, r.house_sn,
         (select nullif(btrim(m.unit->>'hsmpNm'), '') from jsonb_array_elements(v_raw) as m(unit) where m.unit->>'houseSn' = r.house_sn::text limit 1),
         nullif(btrim(r.name), ''), r.area, r.households, r.deposit, r.rent, r.sale, (o.i - 1)::integer
  from jsonb_array_elements(p->'rows') with ordinality as o(e, i)
  cross join lateral jsonb_to_record(o.e) as r(house_sn integer, name text, area numeric, deposit bigint, rent bigint, sale bigint, households integer);
  return 'set';
end;
$$;

revoke all on function public.ingest_myhome_amount_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_myhome_amounts(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_myhome_amount_candidates(integer) to service_role;
grant execute on function public.ingest_set_myhome_amounts(jsonb) to service_role;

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
   COALESCE(LEAST(n.price_deposit_min, h.deposit_min), pa.deposit_min, w.deposit_min) AS deposit_min,
   COALESCE(h.deposit_max, pa.deposit_max, w.deposit_max) AS deposit_max,
   COALESCE(LEAST(n.price_rent_min, h.rent_min), pa.rent_min, w.rent_min) AS rent_min,
   COALESCE(h.rent_max, pa.rent_max, w.rent_max) AS rent_max,
   COALESCE(LEAST(n.price_sale_min, h.sale_min), w.sale_min) AS sale_min,
   COALESCE(h.sale_max, w.sale_max) AS sale_max,
   r.starts_at AS subscription_starts_at,
   r.ends_at AS subscription_ends_at,
   COALESCE(h.area_min, pa.area_min, w.area_min) AS area_min,
   COALESCE(h.area_max, pa.area_max, w.area_max) AS area_max,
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
    LEFT JOIN LATERAL ( SELECT min(m.deposit) AS deposit_min,
           max(m.deposit) AS deposit_max,
           min(m.monthly_rent) AS rent_min,
           max(m.monthly_rent) AS rent_max,
           min(m.sale_price) AS sale_min,
           max(m.sale_price) AS sale_max,
           min(m.exclusive_area) AS area_min,
           max(m.exclusive_area) AS area_max
          FROM notice_web_amounts m
         WHERE m.notice_id = n.id) w ON true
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
