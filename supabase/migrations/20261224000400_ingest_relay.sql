-- 옛 암호 방식(TLS 1.2 RSA 키 교환)만 받는 공고 사이트는 Edge Function이 연결하지 못한다. DB(pg_net)가 GET을 대신 한다.
-- 정해 둔 주소로만 보낼 수 있고 서버(service_role)만 부른다. 응답은 pg_net이 보관 시간이 지나면 지운다.
create function public.ingest_relay_request(p_url text, p_user_agent text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_url is null or p_url !~ '^https://www\.jbdc\.co\.kr/sale_lease/sale_lease\.do(\?[A-Za-z0-9_=&%.-]*)?$' then
    raise exception '허용하지 않은 주소' using errcode = '22023';
  end if;
  return net.http_get(url := p_url, headers := jsonb_build_object('User-Agent', left(coalesce(p_user_agent, ''), 200)), timeout_milliseconds := 15000);
end;
$$;

create function public.ingest_relay_response(p_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('status', r.status_code, 'content', r.content, 'error', case when r.timed_out then '시간 초과' else r.error_msg end)
  from net._http_response r where r.id = p_id;
$$;

revoke all on function public.ingest_relay_request(text, text) from public, anon, authenticated;
revoke all on function public.ingest_relay_response(bigint) from public, anon, authenticated;
grant execute on function public.ingest_relay_request(text, text) to service_role;
grant execute on function public.ingest_relay_response(bigint) to service_role;

create or replace function public.ingest_locorp_pdf_candidates(p_limit integer default 1)
returns table (source_notice_id text, title text, house_type text, file_name text, file_url text)
language sql
stable
set search_path = ''
as $$
  select c.source_notice_id, c.title, c.house_type, c.name, c.url
  from (
    select distinct on (n.id) n.source_notice_id, n.title, n.house_type, n.announce_date, f.name, f.url
    from public.notices n
    join public.notice_files f on f.notice_id = n.id
    where n.source = 'locorp'
      -- 전북개발공사 첨부는 Edge Function이 연결하지 못한다 (옛 암호 방식). 본문 접수기간만 쓴다
      and n.source_notice_id not like 'jeonbuk-%'
      and (n.announce_date is null or n.announce_date >= current_date - 60)
      and f.kind = 'pdf'
      and f.name ~ '공고'
      -- 붙임서류·배치도 같은 PDF는 공고문이 아니다. iH는 공고문 자체가 '붙임1._…모집공고문.pdf'라 '붙임'만으로는 거르지 않는다
      and f.name !~ '(평면|서식|양식|동의|위임|확인서|팸플릿|안내도|목록|포스터|붙임\s*서류|배치도|조감도)'
      and not exists (select 1 from public.notice_rounds r where r.notice_id = n.id and r.kind = 'subscription')
      and not exists (select 1 from public.ingest_pdf_attempts a
                      where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '7 days'))
    order by n.id, f.name
  ) c
  order by c.announce_date desc nulls last, c.source_notice_id
  limit greatest(0, least(coalesce(p_limit, 1), 10));
$$;
