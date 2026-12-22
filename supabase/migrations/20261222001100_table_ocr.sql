-- 임대조건 표가 그림이라 글자로 못 읽은 청년안심주택 공고문을 OCR한다 (scripts/elyes-ocr/run-soco.mjs).
-- 글자 읽기(ingest-pdf)가 끝났는데 금액이 없는 공고만 대상이다. 시도 기록은 따로 둔다 (금액 읽기 기록과 섞이지 않게).

create table if not exists public.ingest_ocr_attempts (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  ok boolean not null default false,
  attempted_at timestamptz not null default now()
);
alter table public.ingest_ocr_attempts enable row level security;
comment on table public.ingest_ocr_attempts is '공고문 그림 표 OCR 시도 기록 (서버 전용)';

create or replace function public.ingest_table_ocr_candidates(p_limit integer default 3)
returns table (source text, source_notice_id text, file_url text)
language sql
stable
set search_path = ''
as $$
  select n.source::text, n.source_notice_id, t.file_url
  from public.notices n
  join public.ingest_amount_attempts t on t.notice_id = n.id and t.ok
  where n.source = 'seoul_youth'
    and t.file_url like 'https://soco.seoul.go.kr/%'
    and n.price_deposit_min is null and n.price_rent_min is null
    and not exists (select 1 from public.notice_house_types h where h.notice_id = n.id and (h.deposit is not null or h.monthly_rent is not null))
    and not exists (select 1 from public.notice_pdf_amounts a where a.notice_id = n.id)
    and not exists (select 1 from public.ingest_ocr_attempts o where o.notice_id = n.id and (o.ok or o.attempted_at > now() - interval '3 days'))
    and coalesce(n.announce_date, n.first_seen_at::date) >= current_date - 60
  order by n.announce_date desc nulls last, n.source_notice_id desc
  limit greatest(0, least(coalesce(p_limit, 3), 10));
$$;

-- p: ingest_set_pdf_amounts와 같다. 실패하면 OCR 기록만 남긴다
create or replace function public.ingest_set_table_ocr(p jsonb)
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
  insert into public.ingest_ocr_attempts (notice_id, ok, attempted_at) values (v_id, v_ok, now())
  on conflict (notice_id) do update set ok = excluded.ok, attempted_at = excluded.attempted_at;
  if not v_ok then
    return 'marked';
  end if;
  return public.ingest_set_pdf_amounts(p);
end;
$$;

revoke execute on function public.ingest_table_ocr_candidates(integer) from public, anon, authenticated;
revoke execute on function public.ingest_set_table_ocr(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_table_ocr_candidates(integer) to service_role;
grant execute on function public.ingest_set_table_ocr(jsonb) to service_role;
