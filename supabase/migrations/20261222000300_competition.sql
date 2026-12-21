-- 청약홈 청약접수 경쟁률 (data.go.kr 15098905, 이용허락범위 제한 없음) → 당첨 가능성.
-- 접수가 끝난 청약홈 공고마다 주택형·공급유형·거주지역·순위별 접수 건수를 받아 두고(숫자만),
-- 앱은 notice_chance(공고)로 "이 공고의 실제 경쟁률" 또는 "같은 지역 비슷한 지난 공고의 경쟁률"을 받는다.

create table public.notice_competition (
  id bigint generated always as identity primary key,
  notice_id uuid not null references public.notices (id) on delete cascade,
  op text not null,
  house_type text not null,
  kind text not null,
  reside text,
  rank smallint,
  supply integer check (supply >= 0),
  requests integer check (requests >= 0),
  rate numeric check (rate >= 0),
  under_subscribed boolean not null default false
);
create index notice_competition_notice_idx on public.notice_competition (notice_id);

alter table public.notice_competition enable row level security;
create policy notice_competition_read on public.notice_competition for select to anon, authenticated using (true);
grant select on public.notice_competition to anon, authenticated;

create table public.ingest_competition_attempts (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  op text not null,
  ok boolean not null,
  row_count integer not null default 0,
  attempts integer not null default 1,
  attempted_at timestamptz not null default now()
);
alter table public.ingest_competition_attempts enable row level security;
revoke all on public.ingest_competition_attempts from anon, authenticated;

-- 접수가 끝난 지 하루~2년인 청약홈 공고. 처음 묻는 것 먼저, 최근에 끝난 것 먼저.
-- 값이 비었으면(집계 전·오류) 3일마다 최대 6번, 값을 받은 공고는 접수 건수 정정을 보려고 마감 45일 안에 한 번 더.
create or replace function public.ingest_competition_candidates(p_limit integer)
returns table (source_notice_id text, supply_type text)
language sql
stable
set search_path = ''
as $$
  select n.source_notice_id, n.supply_type
  from public.notices n
  join lateral (
    select max(coalesce(r.ends_at, r.starts_at)) as closed_at
    from public.notice_rounds r
    where r.notice_id = n.id and r.kind = 'subscription'
  ) s on true
  left join public.ingest_competition_attempts a on a.notice_id = n.id
  where n.source = 'applyhome'
    and n.supply_type in ('공공지원민간임대', '민간임대', '분양전환 가능임대', '공공분양', '신혼희망타운', '민영 분양', '무순위', '불법행위 재공급', '임의공급')
    and s.closed_at < now() - interval '1 day'
    and s.closed_at > now() - interval '730 days'
    and (
      a.notice_id is null
      or (a.row_count = 0 and a.attempts < 6 and a.attempted_at < now() - interval '3 days')
      or (a.row_count > 0 and a.attempts < 2 and a.attempted_at < now() - interval '7 days' and s.closed_at > now() - interval '45 days')
    )
  order by (a.notice_id is null) desc, s.closed_at desc
  limit greatest(0, least(coalesce(p_limit, 20), 100));
$$;

-- p: {source_notice_id, op, ok, rows:[{house_type, kind, reside, rank, supply, requests, rate, under}]}
-- 반환: set(줄 저장) | empty(아직 값 없음) | marked(실패 기록) | missing(공고 없음)
create or replace function public.ingest_set_competition(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
  v_n integer := jsonb_array_length(coalesce(p->'rows', '[]'::jsonb));
begin
  select id into v_id from public.notices
  where source = 'applyhome' and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;
  insert into public.ingest_competition_attempts as a (notice_id, op, ok, row_count, attempts, attempted_at)
  values (v_id, coalesce(p->>'op', ''), v_ok, case when v_ok then v_n else 0 end, 1, now())
  on conflict (notice_id) do update set
    op = excluded.op,
    ok = excluded.ok,
    row_count = case when excluded.ok then excluded.row_count else a.row_count end,
    attempts = a.attempts + 1,
    attempted_at = excluded.attempted_at;
  if not v_ok then
    return 'marked';
  end if;
  if v_n = 0 then
    return 'empty';
  end if;
  delete from public.notice_competition where notice_id = v_id;
  insert into public.notice_competition (notice_id, op, house_type, kind, reside, rank, supply, requests, rate, under_subscribed)
  select v_id, coalesce(p->>'op', ''), coalesce(nullif(btrim(r.house_type), ''), '주택형 미상'), coalesce(nullif(btrim(r.kind), ''), '일반'),
         nullif(btrim(r.reside), ''), r.rank,
         case when r.supply >= 0 then r.supply end,
         case when r.requests >= 0 then r.requests end,
         case when r.rate >= 0 then r.rate end,
         coalesce(r.under, false)
  from jsonb_array_elements(p->'rows') as e
  cross join lateral jsonb_to_record(e) as r(house_type text, kind text, reside text, rank smallint, supply integer, requests integer, rate numeric, under boolean);
  return 'set';
end;
$$;

revoke all on function public.ingest_competition_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_competition(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_competition_candidates(integer) to service_role;
grant execute on function public.ingest_set_competition(jsonb) to service_role;

-- 당첨 가능성 비교 묶음. 경쟁률 자료가 있는 것은 청약홈 공고뿐이라 같은 묶음끼리만 비교한다.
--  private_rent: 공공지원민간임대·민간임대 (청약홈·청년안심주택 민간임대·엘리스)
--  public_sale : 공공분양·신혼희망타운 (청약홈·LH 분양)
-- LH 국민임대·행복주택 등은 비교할 경쟁률 자료가 없어 null.
create or replace function public.notice_chance_class(p_category public.notice_category, p_supply_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_category::text = 'rent' and (p_supply_type in ('공공지원민간임대', '분양전환 가능임대') or p_supply_type like '민간임대%') then 'private_rent'
    when p_category::text = 'sale' and p_supply_type in ('공공분양', '신혼희망타운', '공공분양(신혼희망)', '분양주택') then 'public_sale'
  end;
$$;

-- 공급유형(kind)마다 한 줄. basis:
--  self    — 이 공고의 실제 접수 결과 (접수가 끝난 청약홈 공고)
--  sigungu — 같은 시군구의 같은 묶음 지난 공고 (2년 안, 3건 이상)
--  sido    — 시군구에 3건이 안 되면 같은 시도 (3건 이상)
-- 경쟁률 = 접수 건수 ÷ 공급 세대 수 (APT는 1순위만, 주택형마다 세대 수는 한 번만 센다). median_rate는 공고별 경쟁률의 중앙값.
create or replace function public.notice_chance(p_notice_id uuid)
returns table (
  basis text,
  area_label text,
  kind text,
  notices integer,
  supply integer,
  requests integer,
  median_rate numeric,
  min_rate numeric,
  max_rate numeric,
  from_date date,
  to_date date
)
language sql
stable
set search_path = ''
as $$
  with t as (
    select n.id, n.region_sido, n.region_sigungu, public.notice_chance_class(n.category, n.supply_type) as cls
    from public.notices n where n.id = p_notice_id
  ),
  per_type as (
    select c.notice_id, c.kind, c.house_type, max(c.supply) as supply,
           coalesce(sum(c.requests) filter (where c.rank is null or c.rank = 1), 0) as requests
    from public.notice_competition c
    group by c.notice_id, c.kind, c.house_type
  ),
  per as (
    select k.notice_id, k.kind, sum(k.supply)::integer as supply, sum(k.requests)::integer as requests,
           round(sum(k.requests)::numeric / sum(k.supply), 2) as rate,
           n.announce_date, n.region_sido as sido, n.region_sigungu as sigungu,
           public.notice_chance_class(n.category, n.supply_type) as cls
    from per_type k
    join public.notices n on n.id = k.notice_id
    where k.supply > 0
    group by k.notice_id, k.kind, n.announce_date, n.region_sido, n.region_sigungu, n.category, n.supply_type
  ),
  self as (
    select p.* from per p join t on p.notice_id = t.id
  ),
  refs as (
    select p.* from per p join t on p.cls = t.cls and p.notice_id <> t.id and p.sido = t.region_sido
    where p.announce_date >= current_date - 730
  ),
  cnt as (
    select count(distinct r.notice_id) filter (where r.sigungu = t.region_sigungu) as sg,
           count(distinct r.notice_id) as total
    from refs r cross join t
  ),
  chosen as (
    select 'self'::text as basis, coalesce(t.region_sigungu, t.region_sido) as area_label, s.*
    from self s cross join t
    union all
    select 'sigungu', t.region_sigungu, r.*
    from refs r cross join t cross join cnt
    where not exists (select 1 from self) and cnt.sg >= 3 and r.sigungu = t.region_sigungu
    union all
    select 'sido', t.region_sido, r.*
    from refs r cross join t cross join cnt
    where not exists (select 1 from self) and cnt.sg < 3 and cnt.total >= 3
  )
  select c.basis, c.area_label, c.kind, count(*)::integer, sum(c.supply)::integer, sum(c.requests)::integer,
         round(percentile_cont(0.5) within group (order by c.rate)::numeric, 2),
         min(c.rate), max(c.rate), min(c.announce_date), max(c.announce_date)
  from chosen c
  group by c.basis, c.area_label, c.kind
  order by sum(c.supply) desc;
$$;

grant execute on function public.notice_chance_class(public.notice_category, text) to anon, authenticated;
grant execute on function public.notice_chance(uuid) to anon, authenticated;
