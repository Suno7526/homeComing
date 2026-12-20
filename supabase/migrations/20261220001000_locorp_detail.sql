-- 지방공사 게시판: 상세(접수 기간)를 이미 읽은 공고 id. 회차마다 안 읽은 글만 상세를 요청한다 (sh_ingest.sql과 같은 방식)
create or replace function public.ingest_locorp_detailed_ids()
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(source_notice_id), '{}')
  from public.notices
  where source = 'locorp' and providers @> array['locorp_detail'];
$$;

revoke all on function public.ingest_locorp_detailed_ids() from public, anon, authenticated;
grant execute on function public.ingest_locorp_detailed_ids() to service_role;
