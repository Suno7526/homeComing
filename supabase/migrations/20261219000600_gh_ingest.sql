-- GH 청약·임대센터 수집: 상세 페이지까지 받은 공고 키 목록 (회차마다 상세를 다시 받지 않기 위해)
create or replace function public.ingest_gh_detailed_ids()
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(source_notice_id), '{}')
  from public.notices
  where source = 'gh' and providers @> array['gh_detail'];
$$;

revoke all on function public.ingest_gh_detailed_ids() from public, anon, authenticated;
grant execute on function public.ingest_gh_detailed_ids() to service_role;
