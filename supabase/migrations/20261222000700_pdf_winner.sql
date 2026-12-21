-- 공고문 PDF에서 읽은 당첨자 발표 일시 (청년안심주택·GH·지방공사). ingest-pdf가 한 건씩 읽는다 (pipeline.ts runWinnerPdf, pdf-schedule.ts).
-- 수집(upsert)은 payload에 없는 회차를 지우므로 notice_rounds에 넣지 않고 따로 둔다.
-- 상세 화면은 당첨자 발표 회차가 없을 때만 이 값을 쓴다. PDF 파일과 글자는 저장하지 않는다(일시만).

create table if not exists public.notice_pdf_schedule (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  winner_at timestamptz not null,
  read_at timestamptz not null default now()
);
alter table public.notice_pdf_schedule enable row level security;
create policy "notice_pdf_schedule is public" on public.notice_pdf_schedule for select to anon, authenticated using (true);
comment on table public.notice_pdf_schedule is '공고문 PDF에서 읽은 당첨자 발표 일시 (KST). 당첨자 발표 회차가 없는 공고만';

-- 발표일을 읽으려고 PDF를 받은 기록. 실패는 7일 동안 다시 받지 않는다
create table if not exists public.ingest_winner_attempts (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  file_url text not null,
  ok boolean not null default false,
  attempted_at timestamptz not null default now()
);
alter table public.ingest_winner_attempts enable row level security;
revoke all on public.ingest_winner_attempts from anon, authenticated;

-- 대상: 앱에 보이는 청년안심주택·GH·지방공사 공고 중 접수 일정은 있는데 당첨자 발표 회차가 없고, 공고문 PDF가 있고, 아직 못 읽은 것.
-- 파일 고르기는 금액(20261222000200)과 같다. 청년안심주택은 목록의 첨부 묶음 id로 첫 첨부(공고문)를 받는다.
create or replace function public.ingest_winner_pdf_candidates(p_limit integer default 1)
returns table (source text, source_notice_id text, title text, house_type text, file_name text, file_url text)
language sql
stable
set search_path = ''
as $$
  with v as (
    select n.id, n.source, n.source_notice_id, n.title, n.house_type, n.raw, n.announce_date
    from public.notices n
    where n.source in ('seoul_youth', 'gh', 'locorp')
      and not exists (select 1 from public.notices c where c.previous_notice_id = n.id)
      and exists (select 1 from public.notice_rounds r where r.notice_id = n.id and r.kind = 'subscription')
      and not exists (select 1 from public.notice_rounds r where r.notice_id = n.id and r.kind = 'winner')
      and not exists (select 1 from public.notice_pdf_schedule s where s.notice_id = n.id)
      and not exists (select 1 from public.ingest_winner_attempts a
                      where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '7 days'))
      and (exists (select 1 from public.notice_rounds r
                   where r.notice_id = n.id and r.kind = 'subscription' and r.ends_at >= now())
           or coalesce(n.announce_date, n.first_seen_at::date) >= current_date - 60)
  )
  select v.source::text, v.source_notice_id, v.title, v.house_type, f.name, f.url
  from v
  join lateral (
    (select f.name, f.url
     from public.notice_files f
     where f.notice_id = v.id and f.kind = 'pdf' and f.name ~ '공고'
       and f.name !~ '(평면|서식|양식|동의|위임|확인서|팸플릿|안내도|목록|포스터|배치도|조감도|연락처|접수 ?방법|붙임서류)'
     order by (f.name ~ '공고문') desc, f.name
     limit 1)
    union all
    select '공고문', 'https://soco.seoul.go.kr/coHouse/cmmn/file/fileDown.do?atchFileId=' || (v.raw->'soco'->>'atchFileId') || '&fileSn=1'
    where v.source = 'seoul_youth' and coalesce(v.raw->'soco'->>'atchFileId', '') ~ '^[0-9a-f]{32}$'
  ) f on true
  order by v.announce_date desc nulls last, v.source_notice_id
  limit greatest(0, least(coalesce(p_limit, 1), 10));
$$;

-- 읽은 발표 일시 저장. p: { source, source_notice_id, file_url, ok, winner_at? }
-- ok=false면 시도만 적는다(받기 전·실패). 반환: set | marked | missing
create or replace function public.ingest_set_pdf_winner(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
begin
  select id into v_id from public.notices
  where source = (p->>'source')::public.notice_source and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;
  insert into public.ingest_winner_attempts (notice_id, file_url, ok, attempted_at)
  values (v_id, coalesce(p->>'file_url', ''), v_ok, now())
  on conflict (notice_id) do update set file_url = excluded.file_url, ok = excluded.ok, attempted_at = excluded.attempted_at;
  if not v_ok or nullif(p->>'winner_at', '') is null then
    return 'marked';
  end if;
  insert into public.notice_pdf_schedule (notice_id, winner_at, read_at)
  values (v_id, (p->>'winner_at')::timestamptz, now())
  on conflict (notice_id) do update set winner_at = excluded.winner_at, read_at = excluded.read_at;
  return 'set';
end;
$$;

revoke all on function public.ingest_winner_pdf_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_pdf_winner(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_winner_pdf_candidates(integer) to service_role;
grant execute on function public.ingest_set_pdf_winner(jsonb) to service_role;
