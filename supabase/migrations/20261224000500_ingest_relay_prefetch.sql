-- pg_net은 한 묶음이 모두 끝나야 다음 요청을 보낸다. 수집 함수도 pg_net이 부르므로 수집 중에 건 요청은 회차가 끝난 뒤에야 나간다.
-- 그래서 목록은 수집 5분 전에 받아 두고(cron), 상세는 요청만 걸어 두고 다음 회차에 쓴다.
drop function public.ingest_relay_request(text, text);
drop function public.ingest_relay_response(bigint);

create table public.ingest_relay_requests (
  id bigint primary key,
  url text not null,
  requested_at timestamptz not null default now()
);
create index ingest_relay_requests_url_idx on public.ingest_relay_requests (url, requested_at desc);
alter table public.ingest_relay_requests enable row level security;
revoke all on public.ingest_relay_requests from public, anon, authenticated;

create function public.ingest_relay_request(p_url text, p_user_agent text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_url is null or p_url !~ '^https://www\.jbdc\.co\.kr/sale_lease/sale_lease\.do(\?[A-Za-z0-9_=&%.-]*)?$' then
    raise exception '허용하지 않은 주소' using errcode = '22023';
  end if;
  delete from public.ingest_relay_requests where requested_at < now() - interval '1 day';
  -- 같은 주소는 10분에 한 번만
  if exists (select 1 from public.ingest_relay_requests q where q.url = p_url and q.requested_at > now() - interval '10 minutes') then
    return;
  end if;
  insert into public.ingest_relay_requests (id, url)
  values (net.http_get(url := p_url, headers := jsonb_build_object('User-Agent', left(coalesce(p_user_agent, ''), 200)), timeout_milliseconds := 15000), p_url);
end;
$$;

-- 5시간 안에 받아 둔 가장 새 응답. 없으면 요청을 걸고 null
create function public.ingest_relay_get(p_url text, p_user_agent text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  select jsonb_build_object('status', r.status_code, 'content', coalesce(r.content, '')) into v
  from public.ingest_relay_requests q
  join net._http_response r on r.id = q.id
  where q.url = p_url and r.status_code is not null and q.requested_at > now() - interval '5 hours'
  order by q.requested_at desc
  limit 1;
  if v is null then
    perform public.ingest_relay_request(p_url, p_user_agent);
  end if;
  return v;
end;
$$;

revoke all on function public.ingest_relay_request(text, text) from public, anon, authenticated;
revoke all on function public.ingest_relay_get(text, text) from public, anon, authenticated;
grant execute on function public.ingest_relay_request(text, text) to service_role;
grant execute on function public.ingest_relay_get(text, text) to service_role;

-- 수집(매 4시간 10분) 5분 전에 전북개발공사 목록을 받아 둔다
select cron.schedule('ingest-relay-prefetch', '5 0,4,8,12,16,20 * * *', $$
  select public.ingest_relay_request(
    'https://www.jbdc.co.kr/sale_lease/sale_lease.do?pageIndex=1',
    'jibalim-ingest/0.1 (public housing notice alerts; low frequency; honors robots.txt)');
$$);
