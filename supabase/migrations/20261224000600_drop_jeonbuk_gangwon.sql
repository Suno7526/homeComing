-- 전북·강원개발공사 게시판은 직접 수집하지 않는다 (약관이 상업적 이용을 제한, 2026-12-24 사용자 결정).
-- 마이홈·청약홈 API로 들어온 두 지역 공고는 그대로 둔다.
select cron.unschedule('ingest-relay-prefetch') where exists (select 1 from cron.job where jobname = 'ingest-relay-prefetch');
drop function public.ingest_relay_get(text, text);
drop function public.ingest_relay_request(text, text);
drop table public.ingest_relay_requests;

-- 두 게시판에서 받은 공고와, 거기서 가져온 접수기간
delete from public.notice_round_overrides o using public.notices n
where n.id = o.from_notice_id and n.source = 'locorp' and n.source_notice_id ~ '^(jeonbuk|gangwon)-';
delete from public.notices where source = 'locorp' and source_notice_id ~ '^(jeonbuk|gangwon)-';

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
