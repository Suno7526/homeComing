-- 행동 기반 보정 (M9): 앱이 본인 이벤트와 그 공고의 특징(지역·유형·가격·면적)을 한 번에 읽는다.
-- 순위 계산은 기기에서 한다 (@homecoming/reco buildPreferences). 마감돼 추천 후보에 없는 공고의 이벤트도 특징을 준다.
-- 같은 공고를 하루에 여러 번 본 것은 보기 1건으로 센다 (KST 날짜 기준). 다른 이벤트는 그대로 둔다.
-- 행 수는 최근 p_days일(1~365, 기본 180) 안에서 최신 2000건까지. 반감기 30일이라 180일 전 가중치는 1/64.

create or replace function public.my_behavior_events(p_days int default 180)
returns table (
  notice_id uuid,
  type public.user_event_type,
  created_at timestamptz,
  category text,
  house_type text,
  region_sido text,
  region_sigungu text,
  deposit_min numeric,
  sale_min numeric,
  area_min numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with mine as (
    select e.notice_id, e.type, e.created_at
    from public.user_events e
    where e.user_id = (select auth.uid())
      and e.created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 180), 365)))
  ),
  deduped as (
    select m.notice_id, m.type, m.created_at from mine m where m.type <> 'view'
    union all
    select m.notice_id, 'view'::public.user_event_type, max(m.created_at)
    from mine m
    where m.type = 'view'
    group by m.notice_id, (m.created_at at time zone 'Asia/Seoul')::date
  )
  select
    d.notice_id,
    d.type,
    d.created_at,
    c.category::text,
    -- 추천의 "유형"은 공급 유형(행복주택·매입임대…)과 맞춘다 (앱 recommend.ts와 같은 규칙)
    coalesce(c.supply_type, c.house_type),
    c.region_sido,
    c.region_sigungu,
    c.deposit_min::numeric,
    c.sale_min::numeric,
    c.area_min::numeric
  from deduped d
  join public.notice_cards c on c.id = d.notice_id
  order by d.created_at desc
  limit 2000
$$;

comment on function public.my_behavior_events(int) is
  '본인 user_events + 공고 특징 (M9 행동 보정). 보기는 공고·KST 날짜별 1건. RLS가 그대로 적용된다 (security invoker).';

revoke all on function public.my_behavior_events(int) from public, anon;
grant execute on function public.my_behavior_events(int) to authenticated;
