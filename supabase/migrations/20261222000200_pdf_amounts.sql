-- 공고문 PDF에서 읽은 공급 금액 (청년안심주택·GH·지방공사). ingest-pdf가 한 건씩 읽는다 (pipeline.ts runAmountPdf, pdf-amounts.ts).
-- 수집(upsert)은 notice_house_types를 지우고 다시 넣고 notices.price_*를 덮으므로, PDF 금액은 따로 둔다.
-- 목록(notice_cards)·상세는 API·상세 금액이 없을 때만 이 값을 쓴다. PDF 파일과 글자는 저장하지 않는다(숫자만).

create table if not exists public.notice_pdf_amounts (
  id bigint generated always as identity primary key,
  notice_id uuid not null references public.notices (id) on delete cascade,
  house_type_name text,
  exclusive_area numeric,
  deposit bigint not null check (deposit > 0),
  monthly_rent bigint check (monthly_rent is null or monthly_rent > 0),
  households integer,
  sort_order integer not null default 0
);
create index if not exists notice_pdf_amounts_notice_idx on public.notice_pdf_amounts (notice_id);
alter table public.notice_pdf_amounts enable row level security;
create policy "notice_pdf_amounts are public" on public.notice_pdf_amounts for select to anon, authenticated using (true);
comment on table public.notice_pdf_amounts is '공고문 PDF 금액표에서 읽은 보증금·월세 (원). 보증금 비율별 전환 조건은 줄마다 하나';

-- 금액을 읽으려고 PDF를 받은 기록. 실패는 7일 동안 다시 받지 않는다
create table if not exists public.ingest_amount_attempts (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  file_url text not null,
  ok boolean not null default false,
  attempted_at timestamptz not null default now()
);
alter table public.ingest_amount_attempts enable row level security;
revoke all on public.ingest_amount_attempts from anon, authenticated;

-- 대상: 앱에 보이는(접수 마감 전이거나 게시 60일 안) 청년안심주택·GH·지방공사 공고 중 금액이 하나도 없고, 공고문 PDF가 있고, 아직 못 읽은 것.
-- 청년안심주택은 첨부 목록이 저장돼 있지 않아 목록의 첨부 묶음 id로 첫 첨부(공고문)를 받는다.
create or replace function public.ingest_amount_pdf_candidates(p_limit integer default 1)
returns table (source text, source_notice_id text, title text, house_type text, file_name text, file_url text)
language sql
stable
set search_path = ''
as $$
  with v as (
    select n.*
    from public.notices n
    where n.source in ('seoul_youth', 'gh', 'locorp')
      and n.price_deposit_min is null and n.price_rent_min is null
      and not exists (select 1 from public.notices c where c.previous_notice_id = n.id)
      and not exists (select 1 from public.notice_house_types t
                      where t.notice_id = n.id and (t.deposit is not null or t.monthly_rent is not null))
      and not exists (select 1 from public.notice_pdf_amounts a where a.notice_id = n.id)
      and not exists (select 1 from public.ingest_amount_attempts a
                      where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '7 days'))
      and (exists (select 1 from public.notice_rounds r
                   where r.notice_id = n.id and r.kind = 'subscription' and r.ends_at >= now())
           or coalesce(n.announce_date, n.first_seen_at::date) >= current_date - 60)
  )
  select v.source::text, v.source_notice_id, v.title, v.house_type, f.name, f.url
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
  order by v.announce_date desc nulls last, v.source_notice_id
  limit greatest(0, least(coalesce(p_limit, 1), 10));
$$;

-- 읽은 금액 저장. p: { source, source_notice_id, file_url, ok, rows?: [{ name, area, deposit, rent, households }] }
-- ok=false면 시도만 적는다(받기 전·실패). 반환: set | marked | missing
create or replace function public.ingest_set_pdf_amounts(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
begin
  select id into v_id from public.notices
  where source = (p->>'source')::public.notice_source and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;
  insert into public.ingest_amount_attempts (notice_id, file_url, ok, attempted_at)
  values (v_id, coalesce(p->>'file_url', ''), v_ok, now())
  on conflict (notice_id) do update set file_url = excluded.file_url, ok = excluded.ok, attempted_at = excluded.attempted_at;
  if not v_ok or jsonb_array_length(coalesce(p->'rows', '[]'::jsonb)) = 0 then
    return 'marked';
  end if;
  delete from public.notice_pdf_amounts where notice_id = v_id;
  insert into public.notice_pdf_amounts (notice_id, house_type_name, exclusive_area, deposit, monthly_rent, households, sort_order)
  select v_id, nullif(btrim(r.name), ''), r.area, r.deposit, r.rent, r.households, (o.i - 1)::integer
  from jsonb_array_elements(p->'rows') with ordinality as o(e, i)
  cross join lateral jsonb_to_record(o.e) as r(name text, area numeric, deposit bigint, rent bigint, households integer)
  where r.deposit > 0;
  return 'set';
end;
$$;

revoke all on function public.ingest_amount_pdf_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_pdf_amounts(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_amount_pdf_candidates(integer) to service_role;
grant execute on function public.ingest_set_pdf_amounts(jsonb) to service_role;

-- 목록 금액: API·상세 금액이 우선, 없으면 공고문 PDF 금액. 나머지는 20261220000200과 같다
create or replace view public.notice_cards
with (security_invoker = true) as
select
  n.id,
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
  coalesce(least(n.price_deposit_min, h.deposit_min), pa.deposit_min) as deposit_min,
  coalesce(h.deposit_max, pa.deposit_max) as deposit_max,
  coalesce(least(n.price_rent_min, h.rent_min), pa.rent_min) as rent_min,
  coalesce(h.rent_max, pa.rent_max) as rent_max,
  least(n.price_sale_min, h.sale_min) as sale_min,
  h.sale_max,
  r.starts_at as subscription_starts_at,
  r.ends_at as subscription_ends_at,
  coalesce(h.area_min, pa.area_min) as area_min,
  coalesce(h.area_max, pa.area_max) as area_max
from public.notices n
left join lateral (
  select
    min(t.deposit) as deposit_min, max(t.deposit) as deposit_max,
    min(t.monthly_rent) as rent_min, max(t.monthly_rent) as rent_max,
    min(t.sale_price) as sale_min, max(t.sale_price) as sale_max,
    min(t.exclusive_area) as area_min, max(t.exclusive_area) as area_max
  from public.notice_house_types t
  where t.notice_id = n.id
) h on true
left join lateral (
  select
    min(a.deposit) as deposit_min, max(a.deposit) as deposit_max,
    min(a.monthly_rent) as rent_min, max(a.monthly_rent) as rent_max,
    min(a.exclusive_area) as area_min, max(a.exclusive_area) as area_max
  from public.notice_pdf_amounts a
  where a.notice_id = n.id
) pa on true
left join lateral (
  select min(x.starts_at) as starts_at, max(x.ends_at) as ends_at
  from public.notice_rounds x
  where x.notice_id = n.id and x.kind = 'subscription'
) r on true
where not exists (select 1 from public.notices c where c.previous_notice_id = n.id);
