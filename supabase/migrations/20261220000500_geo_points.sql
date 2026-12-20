-- M8 지도: 단지 주소 → 좌표.
-- 좌표는 주소정보누리집(행정안전부) 검색·좌표제공 API로 받는다. 승인 신청서에 "좌표를 자체 DB에 저장해 지도에 표시"를
-- 활용 목적으로 밝히고 받은 키로만 채운다. (브이월드 지오코더는 결과 저장을 금지해서 쓰지 않는다)
-- 단지(notice_units)는 공고를 다시 받을 때마다 지웠다 다시 넣으므로, 좌표는 주소 문자열을 키로 따로 둔다.

create table public.geo_points (
  address text primary key,
  -- 실제로 물은 검색어. 건물번호가 없어 묻지 않았으면 null
  query text,
  status text not null check (status in ('ok', 'not_found', 'skipped')),
  lat double precision,
  lng double precision,
  source text not null default 'juso',
  geocoded_at timestamptz not null default now(),
  constraint geo_points_ok_has_coords check ((status = 'ok') = (lat is not null and lng is not null)),
  constraint geo_points_korea check (lat is null or (lat between 32.8 and 38.7 and lng between 124.5 and 132))
);

alter table public.geo_points enable row level security;
-- 공고 단지 주소의 좌표는 공개 정보다. 쓰기는 service_role(수집 함수)만 한다
create policy "geo_points are public" on public.geo_points for select to anon, authenticated using (true);

-- 아직 좌표를 묻지 않았거나, 못 찾은 지 30일이 지난 주소
create or replace function public.geo_pending_addresses(p_limit integer default 40)
returns setof text
language sql
stable
set search_path = ''
as $$
  select distinct u.address
  from public.notice_units u
  where u.address is not null and btrim(u.address) <> ''
    and not exists (
      select 1 from public.geo_points g
      where g.address = u.address
        and (g.status = 'ok' or g.geocoded_at > now() - interval '30 days')
    )
  limit greatest(1, least(coalesce(p_limit, 40), 500));
$$;

create or replace function public.geo_save_points(p jsonb)
returns integer
language sql
set search_path = ''
as $$
  with rows as (
    insert into public.geo_points (address, query, status, lat, lng, geocoded_at)
    select r.address, r.query, r.status, r.lat, r.lng, now()
    from jsonb_to_recordset(coalesce(p, '[]'::jsonb)) as r(address text, query text, status text, lat double precision, lng double precision)
    where r.address is not null
    on conflict (address) do update set
      query = excluded.query,
      status = excluded.status,
      lat = excluded.lat,
      lng = excluded.lng,
      geocoded_at = excluded.geocoded_at
    returning 1
  )
  select count(*)::int from rows;
$$;

revoke all on function public.geo_pending_addresses(integer) from public, anon, authenticated;
revoke all on function public.geo_save_points(jsonb) from public, anon, authenticated;
grant execute on function public.geo_pending_addresses(integer) to service_role;
grant execute on function public.geo_save_points(jsonb) to service_role;

-- 지도용: 공고 × 단지 위치. 좌표가 없는 단지·단지가 없는 공고도 시군구와 함께 한 줄씩 낸다 (앱이 시군구로 묶는다).
-- 정정되어 대체된 원공고는 뺀다 (notice_cards와 같은 기준). 본인 권한으로 읽는다.
create or replace view public.notice_map_points
with (security_invoker = true) as
select
  n.id as notice_id,
  u.source_unit_key as unit_key,
  u.complex_name,
  g.lat,
  g.lng,
  coalesce(u.region_sido, n.region_sido) as region_sido,
  coalesce(u.region_sigungu, n.region_sigungu) as region_sigungu
from public.notices n
left join public.notice_units u on u.notice_id = n.id
left join public.geo_points g on g.address = u.address and g.status = 'ok'
where not exists (select 1 from public.notices c where c.previous_notice_id = n.id);

-- 좌표 채우기: 수집(매 4시간, :10) 20분 뒤에 geocode 함수를 부른다. Vault 값은 ingest와 같은 것을 쓴다.
-- 함수는 주소정보누리집 키(JUSO_SEARCH_KEY, JUSO_COORD_KEY)가 없으면 아무것도 하지 않고 끝난다.
create or replace function private.trigger_geocode()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
  v_request bigint;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'ingest_project_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'ingest_service_role_key';
  if v_url is null or v_key is null then
    raise warning 'geocode: Vault에 ingest_project_url / ingest_service_role_key가 없어 건너뜀';
    return null;
  end if;

  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/geocode',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  ) into v_request;
  return v_request;
end;
$$;

revoke all on function private.trigger_geocode() from public, anon, authenticated;

select cron.schedule('geocode-unit-addresses', '30 0,4,8,12,16,20 * * *', $$select private.trigger_geocode()$$);
