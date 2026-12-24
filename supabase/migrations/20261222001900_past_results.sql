-- 기관이 직접 올린 지난 회차 접수 결과 → 지난 회차 경쟁률·내 조건 당첨 확률 (docs/win-odds.md).
--  LH 매입임대: 공고 상세 화면의 "공급호수·모집인원·신청건수" 표 (접수 중에는 지금까지의 신청 수, 마감 뒤에는 최종)
--  SH: 게시판의 청약 접수 결과표 (단지·평형·계층별). 숫자와 단지·주택형 이름만 둔다.
-- 청약홈 공고는 이미 있는 notice_competition을 같은 모양으로 합쳐 돌려준다.

create table public.past_rounds (
  id bigint generated always as identity primary key,
  source public.notice_source not null,
  round_key text not null,
  title text not null,
  program text not null,
  sido text not null,
  result_date date not null,
  -- 접수가 끝난 최종 결과인지 (false면 접수 중 집계)
  final boolean not null default true,
  notice_id uuid references public.notices (id) on delete set null,
  source_url text,
  updated_at timestamptz not null default now(),
  constraint past_rounds_unique unique (source, round_key)
);
create index past_rounds_program_idx on public.past_rounds (program, sido, result_date desc);
create index past_rounds_notice_idx on public.past_rounds (notice_id);

create table public.past_results (
  id bigint generated always as identity primary key,
  round_id bigint not null references public.past_rounds (id) on delete cascade,
  complex_name text,
  sigungu text,
  area numeric(6, 2) check (area > 0),
  -- 청년 · 신혼부부 · 고령자 · 대학생 · 일반 …
  target text not null,
  -- 예비입주자까지 더한 모집 인원
  supply integer not null check (supply >= 0),
  requests integer not null check (requests >= 0),
  -- 그중 우선공급 몫 (나눠 발표한 표만)
  priority_supply integer check (priority_supply >= 0),
  priority_requests integer check (priority_requests >= 0)
);
create index past_results_round_idx on public.past_results (round_id);

create table public.ingest_lh_demand_attempts (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  ok boolean not null,
  final boolean not null default false,
  attempted_at timestamptz not null default now()
);

alter table public.past_rounds enable row level security;
alter table public.past_results enable row level security;
alter table public.ingest_lh_demand_attempts enable row level security;
revoke all on public.past_rounds, public.past_results, public.ingest_lh_demand_attempts from anon, authenticated;
create policy past_rounds_read on public.past_rounds for select to anon, authenticated using (true);
create policy past_results_read on public.past_results for select to anon, authenticated using (true);
grant select on public.past_rounds, public.past_results to anon, authenticated;
grant select, insert, update, delete on public.past_rounds, public.past_results, public.ingest_lh_demand_attempts to service_role;

-- 지난 회차끼리 견줄 수 있는 묶음 이름. 뽑는 방식과 대상이 다르면 다른 묶음이다. 모르면 null.
create or replace function public.past_program(p_supply_type text, p_house_type text, p_title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when t ~ '미리내집|장기전세주택2' then '미리내집'
    when t ~ '장기전세' then '장기전세'
    when t ~ '든든전세' then '든든전세'
    when t ~ '매입임대' then case
      when t ~ '기숙사' then '매입임대 기숙사형'
      when t ~ '장애인|자립|여성전용' then null
      when t ~ '다자녀' then '매입임대 다자녀'
      when t ~ '고령' then '매입임대 고령자'
      when t ~ '신혼' and t ~ 'Ⅱ|전세형' then '매입임대 신혼Ⅱ'
      when t ~ '신혼' then '매입임대 신혼Ⅰ'
      when t ~ '청년' then '매입임대 청년'
      when t ~ '일반|기존주택' then '매입임대 일반'
    end
    when t ~ '행복주택' and t !~ '신혼희망' then '행복주택'
  end
  from (select concat_ws(' ', p_supply_type, p_house_type, p_title) as t) x;
$$;

create or replace function public.past_program_target(p_program text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_program ~ '청년|기숙사' then '청년'
    when p_program ~ '신혼|미리내집' then '신혼부부'
    when p_program ~ '고령' then '고령자'
    when p_program ~ '다자녀' then '다자녀'
    else '일반'
  end;
$$;

-- 신청 현황을 읽을 LH 매입임대: 접수 중이면 4시간마다, 마감 뒤에는 최종 값을 받을 때까지 하루 간격으로 (마감 30일 안. 처음 묻는 것은 400일 안).
create or replace function public.ingest_lh_demand_candidates(p_limit integer)
returns table (source_notice_id text, detail_url text, sido text)
language sql
stable
set search_path = ''
as $$
  select n.source_notice_id, n.detail_url, n.region_sido
  from public.notices n
  join lateral (
    select min(r.starts_at) as s, max(coalesce(r.ends_at, r.starts_at)) as e
    from public.notice_rounds r where r.notice_id = n.id and r.kind = 'subscription'
  ) w on true
  left join public.ingest_lh_demand_attempts a on a.notice_id = n.id
  where n.source = 'lh'
    and n.supply_type = '매입임대'
    and n.region_sido is not null
    and n.detail_url like 'https://apply.lh.or.kr/%'
    and public.past_program(n.supply_type, n.house_type, n.title) is not null
    and not exists (select 1 from public.notices c where c.previous_notice_id = n.id)
    and (
      (w.s <= now() and w.e > now() and (a.attempted_at is null or a.attempted_at < now() - interval '4 hours'))
      or (w.e <= now() - interval '1 hour' and not coalesce(a.final, false)
          and (a.notice_id is null or a.attempted_at < w.e + interval '1 hour' or a.attempted_at < now() - interval '1 day')
          and w.e > now() - case when a.notice_id is null then interval '400 days' else interval '30 days' end)
    )
  order by (w.e > now()) desc, w.e desc
  limit greatest(0, least(coalesce(p_limit, 2), 10));
$$;

-- p: {source_notice_id, ok, rows:[{sigungu, complex, supply, requests}]}. 반환: set | empty | marked | missing
create or replace function public.ingest_set_lh_demand(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  n public.notices;
  v_end timestamptz;
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
  v_final boolean;
  v_program text;
  v_round bigint;
begin
  select * into n from public.notices where source = 'lh' and source_notice_id = p->>'source_notice_id';
  if n.id is null then
    return 'missing';
  end if;
  v_program := public.past_program(n.supply_type, n.house_type, n.title);
  select max(coalesce(r.ends_at, r.starts_at)) into v_end from public.notice_rounds r where r.notice_id = n.id and r.kind = 'subscription';
  v_final := v_end is not null and v_end <= now() - interval '1 hour';
  insert into public.ingest_lh_demand_attempts as a (notice_id, ok, final, attempted_at)
  values (n.id, v_ok, v_ok and v_final, now())
  on conflict (notice_id) do update set ok = excluded.ok, final = excluded.final, attempted_at = excluded.attempted_at;
  if not v_ok or v_program is null or n.region_sido is null then
    return 'marked';
  end if;
  if jsonb_array_length(coalesce(p->'rows', '[]'::jsonb)) = 0 then
    return 'empty';
  end if;
  insert into public.past_rounds as r (source, round_key, title, program, sido, result_date, final, notice_id, source_url)
  values ('lh', n.source_notice_id, n.title, v_program, n.region_sido, coalesce((v_end at time zone 'Asia/Seoul')::date, current_date), v_final, n.id, n.detail_url)
  on conflict (source, round_key) do update set
    title = excluded.title, program = excluded.program, sido = excluded.sido, result_date = excluded.result_date,
    final = excluded.final, notice_id = excluded.notice_id, source_url = excluded.source_url, updated_at = now()
  returning r.id into v_round;
  delete from public.past_results where round_id = v_round;
  insert into public.past_results (round_id, complex_name, sigungu, target, supply, requests)
  select v_round, nullif(btrim(x.complex), ''), nullif(btrim(x.sigungu), ''), public.past_program_target(v_program), x.supply, x.requests
  from jsonb_to_recordset(p->'rows') as x(sigungu text, complex text, supply integer, requests integer)
  where x.supply > 0 and x.requests >= 0;
  return 'set';
end;
$$;

revoke all on function public.ingest_lh_demand_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_lh_demand(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_lh_demand_candidates(integer) to service_role;
grant execute on function public.ingest_set_lh_demand(jsonb) to service_role;

-- 이 공고와 견줄 접수 결과 줄. phase: self(이 공고의 최종 결과) · live(접수 중 지금까지) · past(같은 시도·같은 묶음의 지난 회차, 2년 안 최근 5회)
-- near: 이 공고와 같은 시군구. 청약홈 공고(민간임대·공공분양)는 notice_competition을 주택형·공급유형별로 더한다 (APT는 1순위만).
create or replace function public.notice_past_results(p_notice_id uuid)
returns table (
  phase text,
  source text,
  round_title text,
  result_date date,
  program text,
  near boolean,
  sigungu text,
  complex_name text,
  area numeric,
  target text,
  supply integer,
  requests integer,
  priority_supply integer,
  priority_requests integer
)
language sql
stable
set search_path = ''
as $$
  with t as (
    select n.id, n.region_sido as sido,
           public.past_program(n.supply_type, n.house_type, n.title) as program,
           public.notice_chance_class(n.category, n.supply_type) as cls,
           array_remove(array_cat(
             array_cat(array[n.region_sigungu], coalesce(n.region_areas, '{}'::text[])),
             (select coalesce(array_agg(u.region_sigungu), '{}'::text[]) from public.notice_units u where u.notice_id = n.id)
           ), null) as areas
    from public.notices n where n.id = p_notice_id
  ),
  rounds as (
    select case when r.final then 'self' else 'live' end as phase, r.*
    from public.past_rounds r join t on r.notice_id = t.id
    union all
    (select 'past', r.*
     from public.past_rounds r join t on r.program = t.program and r.sido = t.sido and r.notice_id is distinct from t.id
     where r.final and r.result_date >= current_date - 730
     order by r.result_date desc
     limit 5)
  ),
  home as (
    select n.id, n.title, n.announce_date, n.region_sigungu, case when n.id = t.id then 'self' else 'past' end as phase
    from public.notices n join t on t.cls is not null and public.notice_chance_class(n.category, n.supply_type) = t.cls and n.region_sido = t.sido
    where n.source = 'applyhome' and (n.id = t.id or n.announce_date >= current_date - 730)
      and exists (select 1 from public.notice_competition c where c.notice_id = n.id)
  ),
  home_rows as (
    select h.phase, h.title, h.announce_date, h.region_sigungu, c.house_type, c.kind, max(c.supply) as supply,
           coalesce(sum(c.requests) filter (where c.rank is null or c.rank = 1), 0)::integer as requests
    from home h join public.notice_competition c on c.notice_id = h.id
    group by h.id, h.phase, h.title, h.announce_date, h.region_sigungu, c.house_type, c.kind
  )
  select x.* from (
    select r.phase, r.source::text, r.title, r.result_date, r.program, coalesce(p.sigungu = any (t.areas), false), p.sigungu, p.complex_name, p.area, p.target,
           p.supply, p.requests, p.priority_supply, p.priority_requests
    from rounds r join public.past_results p on p.round_id = r.id cross join t
    where p.supply > 0
    union all
    select h.phase, 'applyhome', h.title, h.announce_date, null, coalesce(h.region_sigungu = any (t.areas), false), h.region_sigungu, h.title,
           nullif(substring(h.house_type from '^0*([1-9][0-9]{1,2}(?:\.[0-9]+)?)')::numeric, 0), h.kind, h.supply, h.requests, null, null
    from home_rows h cross join t
    where h.supply > 0
  ) x
  order by 4 desc
  limit 1000;
$$;
grant execute on function public.notice_past_results(uuid) to anon, authenticated;
revoke all on function public.past_program(text, text, text) from public;
revoke all on function public.past_program_target(text) from public;
grant execute on function public.past_program(text, text, text), public.past_program_target(text) to anon, authenticated, service_role;

-- 목록 카드의 경쟁률: 청약홈 자료가 없으면 기관이 올린 지난 회차로. (notice_chances는 이 함수를 그대로 부른다)
alter function public.notice_chance(uuid) rename to notice_chance_applyhome;
create function public.notice_chance(p_notice_id uuid)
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
  with a as materialized (select * from public.notice_chance_applyhome(p_notice_id)),
  p as (
    select r.* from public.notice_past_results(p_notice_id) r
    where r.source <> 'applyhome' and r.phase <> 'live' and not exists (select 1 from a)
  ),
  per as (
    select p.phase, p.target, p.round_title, p.result_date, sum(p.supply)::integer as supply, sum(p.requests)::integer as requests,
           round(sum(p.requests)::numeric / sum(p.supply), 2) as rate
    from p
    where p.phase = case when exists (select 1 from p q where q.phase = 'self') then 'self' else 'past' end
    group by p.phase, p.target, p.round_title, p.result_date
  )
  select * from a
  union all
  select case when per.phase = 'self' then 'self' else 'sido' end, (select n.region_sido from public.notices n where n.id = p_notice_id), per.target,
         count(*)::integer, sum(per.supply)::integer, sum(per.requests)::integer,
         round(percentile_cont(0.5) within group (order by per.rate)::numeric, 2), min(per.rate), max(per.rate), min(per.result_date), max(per.result_date)
  from per
  group by per.phase, per.target;
$$;
grant execute on function public.notice_chance(uuid) to anon, authenticated;
