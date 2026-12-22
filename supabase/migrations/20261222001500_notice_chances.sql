-- 목록 카드의 당첨 가능성: 여러 공고의 notice_chance를 한 번에 돌려준다 (한 번에 최대 100개, 자료가 없는 공고는 줄이 없다).
create or replace function public.notice_chances(p_notice_ids uuid[])
returns table (
  notice_id uuid,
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
  select i.id, c.basis, c.area_label, c.kind, c.notices, c.supply, c.requests, c.median_rate, c.min_rate, c.max_rate, c.from_date, c.to_date
  from (select distinct u.id from unnest(p_notice_ids[1:100]) as u(id)) i
  cross join lateral public.notice_chance(i.id) c;
$$;

revoke all on function public.notice_chances(uuid[]) from public;
grant execute on function public.notice_chances(uuid[]) to anon, authenticated;
