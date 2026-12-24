-- LH 건설임대(국민·영구·행복·통합공공임대) 지난 결과와 합격선 (data.go.kr 15160376). 그리고 "이 단지의 지난 결과"를 먼저 쓴다.

alter table public.past_results
  add column cutoff text,
  add column cutoff_rank smallint,
  add column cutoff_score smallint,
  -- 순위별 신청 수 [1순위, 2순위, 3순위] (나눠 발표한 표만)
  add column rank_requests integer[];

create table public.ingest_lh_score_attempts (
  sido text primary key,
  ok boolean not null,
  attempted_at timestamptz not null default now()
);
alter table public.ingest_lh_score_attempts enable row level security;
revoke all on public.ingest_lh_score_attempts from anon, authenticated;
grant select, insert, update, delete on public.ingest_lh_score_attempts to service_role;

-- 건설임대 묶음을 더한다. 신혼희망타운 행복주택은 대상이 신혼뿐이라 따로.
create or replace function public.past_program(p_supply_type text, p_house_type text, p_title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_supply_type ~ '^(국민|영구|통합공공)임대' then substring(p_supply_type from '^(?:국민|영구|통합공공)임대')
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
    when t ~ '행복주택' then case when t ~ '신혼희망' then '행복주택 신혼희망' else '행복주택' end
  end
  from (select concat_ws(' ', p_supply_type, p_house_type, p_title) as t) x;
$$;

-- 기관마다 다르게 쓰는 단지 이름을 견주는 열쇠: "양산 물금LH천년나무" = "양산물금LH천년나무", "장성삼계 행복주택" = "장성삼계"
create or replace function public.home_key(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when length(k) >= 3 then k end
  from (select upper(regexp_replace(regexp_replace(coalesce(p_name, ''), '\([^)]*\)', '', 'g'),
    '\s|-|아파트|주택|임대|국민|행복|영구|통합|공공|고령자복지|신혼희망타운|신혼희망|단지|블록|블럭|BL|LH', '', 'gi')) as k) x;
$$;

-- 하루에 한 번씩, 오래된 시도부터. 시도 이름은 보이는 LH 공고가 쓰는 이름 (행정구역이 바뀌면 따라간다)
create or replace function public.ingest_lh_score_candidates(p_limit integer)
returns table (sido text)
language sql
stable
set search_path = ''
as $$
  select s.sido
  from (select distinct n.region_sido as sido from public.notices n where n.source = 'lh' and n.region_sido ~ '(시|도)$') s
  left join public.ingest_lh_score_attempts a on a.sido = s.sido
  where a.sido is null or a.attempted_at < now() - interval '20 hours'
  order by a.attempted_at nulls first, s.sido
  limit greatest(0, least(coalesce(p_limit, 2), 20));
$$;

-- p: {sido, ok, rows:[LhScoreRow]}. 그 시도의 건설임대 회차를 통째로 새 값으로 바꾼다. 반환: marked | empty | set
create or replace function public.ingest_set_lh_scores(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_sido text := p->>'sido';
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
begin
  if coalesce(v_sido, '') = '' then
    return 'missing';
  end if;
  insert into public.ingest_lh_score_attempts as a (sido, ok, attempted_at) values (v_sido, v_ok, now())
  on conflict (sido) do update set ok = excluded.ok, attempted_at = excluded.attempted_at;
  if not v_ok then
    return 'marked';
  end if;
  -- 갑자기 빈 응답이 와도 이미 있는 결과를 지우지 않는다
  if jsonb_array_length(coalesce(p->'rows', '[]'::jsonb)) = 0 then
    return 'empty';
  end if;
  create temp table if not exists lh_score_in (
    round_key text, pan_id text, pan_nm text, date date, program text, complex text, sigungu text, area numeric, target text,
    supply integer, requests integer, cutoff text, cutoff_rank smallint, cutoff_score smallint) on commit drop;
  truncate lh_score_in;
  insert into lh_score_in
  select concat_ws(':', x.pan_id, g.program, v_sido), x.pan_id, x.pan_nm, x.date, g.program, x.complex, x.sigungu, x.area, x.target, x.supply, x.requests, x.cutoff, x.cutoff_rank, x.cutoff_score
  from jsonb_to_recordset(p->'rows') as x(pan_id text, pan_nm text, date date, supply_type text, complex text, sigungu text, area numeric, target text,
    supply integer, requests integer, cutoff text, cutoff_rank smallint, cutoff_score smallint)
  cross join lateral (select public.past_program(x.supply_type, null, concat_ws(' ', x.pan_nm, x.complex)) as program) g
  where g.program is not null and x.supply > 0 and x.requests >= 0
    -- 아직 접수가 끝나지 않은 공고의 집계는 최종이 아니다
    and not exists (
      select 1 from public.notices n join public.notice_rounds r on r.notice_id = n.id and r.kind = 'subscription'
      where n.source = 'lh' and n.source_notice_id = x.pan_id and coalesce(r.ends_at, r.starts_at) > now());

  insert into public.past_rounds as r (source, round_key, title, program, sido, result_date, final, notice_id, source_url)
  select distinct on (i.round_key) 'lh', i.round_key, i.pan_nm, i.program, v_sido, i.date, true,
         (select n.id from public.notices n where n.source = 'lh' and n.source_notice_id = i.pan_id), 'https://www.data.go.kr/data/15160376/openapi.do'
  from lh_score_in i
  order by i.round_key
  on conflict (source, round_key) do update set
    title = excluded.title, program = excluded.program, sido = excluded.sido, result_date = excluded.result_date,
    notice_id = excluded.notice_id, updated_at = now();
  delete from public.past_results p using public.past_rounds r
  where p.round_id = r.id and r.source = 'lh' and r.round_key in (select i.round_key from lh_score_in i);
  insert into public.past_results (round_id, complex_name, sigungu, area, target, supply, requests, cutoff, cutoff_rank, cutoff_score)
  select r.id, i.complex, i.sigungu, i.area, i.target, i.supply, i.requests, i.cutoff, i.cutoff_rank, i.cutoff_score
  from lh_score_in i join public.past_rounds r on r.source = 'lh' and r.round_key = i.round_key;
  return 'set';
end;
$$;

revoke all on function public.ingest_lh_score_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_lh_scores(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_lh_score_candidates(integer) to service_role;
grant execute on function public.ingest_set_lh_scores(jsonb) to service_role;
revoke all on function public.home_key(text) from public;
grant execute on function public.home_key(text) to anon, authenticated, service_role;

-- 앞 판에 더한 것: same_home(이 공고와 같은 단지), 합격선. 지난 회차는 같은 단지 → 같은 시군구 → 같은 기관 → 최근 순으로 8회까지.
drop function public.notice_past_results(uuid);
create function public.notice_past_results(p_notice_id uuid)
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
  priority_requests integer,
  same_home boolean,
  cutoff text,
  cutoff_rank smallint,
  cutoff_score smallint,
  rank_requests integer[]
)
language sql
stable
set search_path = ''
as $$
  with t as materialized (
    select n.id, n.source, n.region_sido as sido,
           public.past_program(n.supply_type, n.house_type, n.title) as program,
           public.notice_chance_class(n.category, n.supply_type) as cls,
           array_remove(array_cat(
             array_cat(array[n.region_sigungu], coalesce(n.region_areas, '{}'::text[])),
             (select coalesce(array_agg(u.region_sigungu), '{}'::text[]) from public.notice_units u where u.notice_id = n.id)
           ), null) as areas,
           (select coalesce(array_agg(distinct public.home_key(u.complex_name)) filter (where public.home_key(u.complex_name) is not null), '{}'::text[])
            from public.notice_units u where u.notice_id = n.id) as homes
    from public.notices n where n.id = p_notice_id
  ),
  -- "포항시"와 "포항시 북구"는 같은 곳으로 본다
  cand as materialized (
    select r.id, r.result_date, r.source = t.source as own,
           coalesce(bool_or(public.home_key(p.complex_name) = any (t.homes)), false) as home,
           coalesce(bool_or(exists (select 1 from unnest(t.areas) a where p.sigungu = a or p.sigungu like a || ' %' or a like p.sigungu || ' %')), false) as near
    from t join public.past_rounds r on r.program = t.program and r.sido = t.sido and r.notice_id is distinct from t.id
    join public.past_results p on p.round_id = r.id
    where r.final and r.result_date >= current_date - 730
    group by r.id, r.result_date, r.source, t.source
  ),
  rounds as (
    select case when r.final then 'self' else 'live' end as phase, r.*
    from public.past_rounds r join t on r.notice_id = t.id
    union all
    select 'past', r.*
    from public.past_rounds r
    where r.id in (select c.id from cand c order by c.home desc, c.near desc, c.own desc, c.result_date desc limit 8)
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
    select r.phase, r.source::text, r.title, r.result_date, r.program,
           exists (select 1 from unnest(t.areas) a where p.sigungu = a or p.sigungu like a || ' %' or a like p.sigungu || ' %'),
           p.sigungu, p.complex_name, p.area, p.target, p.supply, p.requests, p.priority_supply, p.priority_requests,
           coalesce(public.home_key(p.complex_name) = any (t.homes), false), p.cutoff, p.cutoff_rank, p.cutoff_score, p.rank_requests
    from rounds r join public.past_results p on p.round_id = r.id cross join t
    where p.supply > 0
    union all
    select h.phase, 'applyhome', h.title, h.announce_date, null, coalesce(h.region_sigungu = any (t.areas), false), h.region_sigungu, h.title,
           nullif(substring(h.house_type from '^0*([1-9][0-9]{1,2}(?:\.[0-9]+)?)')::numeric, 0), h.kind, h.supply, h.requests, null, null, false, null, null, null, null
    from home_rows h cross join t
    where h.supply > 0
  ) x
  order by 15 desc, 4 desc
  limit 1000;
$$;
grant execute on function public.notice_past_results(uuid) to anon, authenticated;

-- 카드의 경쟁률도 같은 단지의 지난 결과가 있으면 그것만 쓴다 (상세와 같은 순서)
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
  with a as materialized (select * from public.notice_chance_applyhome(p_notice_id)),
  p as materialized (
    select r.* from public.notice_past_results(p_notice_id) r
    where r.source <> 'applyhome' and r.phase <> 'live' and not exists (select 1 from a)
  ),
  pick as (
    select p.* from p
    where case
      when exists (select 1 from p q where q.phase = 'self') then p.phase = 'self'
      when exists (select 1 from p q where q.same_home) then p.same_home
      else (select count(distinct (q.round_title, q.result_date)) from p q where q.near) < 3 or p.near
    end
  ),
  per as (
    select p.phase, p.target, p.round_title, p.result_date, sum(p.supply)::integer as supply, sum(p.requests)::integer as requests,
           round(sum(p.requests)::numeric / sum(p.supply), 2) as rate
    from pick p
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
