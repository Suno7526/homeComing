-- 인천도시공사(iH) 공고문 PDF도 후보로: 이름의 "붙임" 대신 "붙임서류"만 거른다 (20261220001100_locorp_pdf.sql 수정)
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

revoke all on function public.ingest_locorp_pdf_candidates(integer) from public, anon, authenticated;
grant execute on function public.ingest_locorp_pdf_candidates(integer) to service_role;
