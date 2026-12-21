-- 지방공사(울산·대전) 공고문 PDF → 접수 기간. ingest-pdf가 GH 다음에 한 건씩 읽는다 (pipeline.ts runLocorpPdf)

-- 대상: 최근 60일 지방공사 공고 중 접수 회차가 없고, "공고" 이름의 PDF 첨부가 있고, 아직 PDF로 읽지 않았고, 최근 7일 안에 시도한 적이 없는 것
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
      -- 붙임서류·배치도 같은 PDF는 공고문이 아니다
      and f.name !~ '(평면|서식|양식|동의|위임|확인서|팸플릿|안내도|목록|포스터|붙임|배치도|조감도)'
      and not exists (select 1 from public.notice_rounds r where r.notice_id = n.id and r.kind = 'subscription')
      and not exists (select 1 from public.ingest_pdf_attempts a
                      where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '7 days'))
    order by n.id, f.name
  ) c
  order by c.announce_date desc nulls last, c.source_notice_id
  limit greatest(0, least(coalesce(p_limit, 1), 10));
$$;

-- 공고문에서 읽은 접수 기간을 접수 회차로 넣는다. 이미 접수 회차가 있으면 두지 않는다(kept).
-- providers에 locorp_pdf를 붙여, 이후 목록·상세만 읽은 회차(덜 완전)가 이 회차를 덮지 않게 한다.
-- p: { source_notice_id, starts_at, ends_at? }  반환: set | kept | missing
create or replace function public.ingest_set_locorp_period(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.notices
  where source = 'locorp' and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;
  if exists (select 1 from public.notice_rounds where notice_id = v_id and kind = 'subscription') then
    return 'kept';
  end if;
  insert into public.notice_rounds (notice_id, kind, label, starts_at, ends_at, raw_text, sort_order)
  values (v_id, 'subscription', null, (p->>'starts_at')::timestamptz, nullif(p->>'ends_at', '')::timestamptz, '공고문 PDF에서 읽음', 0);
  update public.notices
  set schedule_kind = 'fixed',
      providers = case when providers @> array['locorp_pdf'] then providers else providers || array['locorp_pdf'] end,
      updated_at = now()
  where id = v_id;
  return 'set';
end;
$$;

revoke all on function public.ingest_locorp_pdf_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_locorp_period(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_locorp_pdf_candidates(integer) to service_role;
grant execute on function public.ingest_set_locorp_period(jsonb) to service_role;
