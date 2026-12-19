-- M3 자격 조건: 공고 × 공급 계층(대학생·청년·신혼부부·고령자·일반)마다 한 줄.
-- 같은 행복주택 공고라도 청년(19~39세, 미혼)과 신혼부부(혼인 7년 이내)의 조건이 다르기 때문이다.
-- 추천(packages/reco)은 계층별로 판정해 가장 유리한 결과를 쓴다. 판정은 언제나 참고용이다.

alter table public.notice_eligibility drop constraint notice_eligibility_pkey;
alter table public.notice_eligibility drop column target_groups;
alter table public.notice_eligibility
  add column target_group text not null default 'general'
    check (target_group in ('student', 'youth', 'newlywed', 'elderly', 'general')),
  -- urban_worker: 전년도 도시근로자 가구원수별 월평균소득 대비, median: 기준 중위소득 대비 (통합공공임대)
  add column income_basis text check (income_basis in ('urban_worker', 'median')),
  add column unmarried_required boolean,
  -- law: 유형별 법정 기준만, text: 게시판 본문, pdf: 공고문 PDF
  add column source text not null default 'law' check (source in ('law', 'text', 'pdf')),
  add column source_ref text;
alter table public.notice_eligibility alter column target_group drop default;
alter table public.notice_eligibility add primary key (notice_id, target_group);

-- 서버 전용: 공고문 PDF 추출 시도 기록 (글자가 없는 스캔본 등을 매 회차 다시 받지 않게)
create table public.ingest_pdf_attempts (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  file_url text not null,
  ok boolean not null,
  attempted_at timestamptz not null default now()
);
alter table public.ingest_pdf_attempts enable row level security;
revoke all on public.ingest_pdf_attempts from anon, authenticated;

-- ───────── 자격 조건 저장 ─────────
-- p: { source, source_notice_id, rows: [...], pdf_url?, pdf_ok?, only_if_empty? }
-- 반환: set | kept | kept_pdf | missing | marked
-- only_if_empty: 이미 줄이 있으면 두지 않는다 (상세를 다시 읽지 않는 공고에 처음 한 번만 채울 때)
-- 공고문 PDF에서 읽은 줄은 유형 기준·본문 값으로 덮어쓰지 않는다 (PDF가 더 자세하다).
create or replace function public.ingest_set_eligibility(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_rows jsonb := coalesce(p->'rows', '[]'::jsonb);
begin
  select id into v_id from public.notices
  where source = (p->>'source')::public.notice_source and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;

  if p ? 'pdf_url' then
    insert into public.ingest_pdf_attempts (notice_id, file_url, ok, attempted_at)
    values (v_id, p->>'pdf_url', coalesce((p->>'pdf_ok')::boolean, false), now())
    on conflict (notice_id) do update set file_url = excluded.file_url, ok = excluded.ok, attempted_at = excluded.attempted_at;
    if jsonb_array_length(v_rows) = 0 then
      return 'marked';
    end if;
  end if;

  if coalesce((p->>'only_if_empty')::boolean, false)
     and exists (select 1 from public.notice_eligibility where notice_id = v_id) then
    return 'kept';
  end if;

  if not exists (select 1 from jsonb_array_elements(v_rows) e where e->>'source' = 'pdf')
     and exists (select 1 from public.notice_eligibility where notice_id = v_id and source = 'pdf') then
    return 'kept_pdf';
  end if;

  delete from public.notice_eligibility where notice_id = v_id;
  insert into public.notice_eligibility (
    notice_id, target_group, age_min, age_max, income_limit_pct, income_basis, asset_limit, car_asset_limit,
    homeless_required, unmarried_required, subscription_account_required, subscription_months_min,
    residence_region_required, marriage_years_max, children_min, source, source_ref, parse_confidence, parsed_at
  )
  select distinct on (r.target_group) v_id, r.target_group, r.age_min, r.age_max, r.income_limit_pct, r.income_basis,
         r.asset_limit, r.car_asset_limit, r.homeless_required, r.unmarried_required, r.subscription_account_required,
         r.subscription_months_min, r.residence_region_required, r.marriage_years_max, r.children_min,
         coalesce(r.source, 'law'), r.source_ref, r.parse_confidence, now()
  from jsonb_to_recordset(v_rows) as r(
    target_group text, age_min smallint, age_max smallint, income_limit_pct smallint, income_basis text,
    asset_limit bigint, car_asset_limit bigint, homeless_required boolean, unmarried_required boolean,
    subscription_account_required boolean, subscription_months_min smallint, residence_region_required text[],
    marriage_years_max smallint, children_min smallint, source text, source_ref text, parse_confidence numeric)
  where r.target_group is not null;
  return 'set';
end;
$$;

-- ───────── 공고문 PDF 추출 대상 ─────────
-- 최근 60일 GH 공고 중 "공고" 이름의 PDF 첨부가 있고, 아직 PDF로 읽지 않았고, 최근 7일 안에 시도한 적이 없는 것 (최근 공고 먼저)
-- ingest-pdf는 받기 전에 실패로 먼저 적는다 → 도중에 강제 종료돼도 7일 동안 같은 파일을 다시 받지 않는다
create or replace function public.ingest_gh_pdf_candidates(p_limit integer default 3)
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
    where n.source = 'gh'
      and (n.announce_date is null or n.announce_date >= current_date - 60)
      and f.kind = 'pdf'
      and f.name ~ '공고'
      and f.name !~ '(평면|서식|양식|동의|위임|확인서|팸플릿|안내도|목록|포스터)'
      and not exists (select 1 from public.notice_eligibility e where e.notice_id = n.id and e.source = 'pdf')
      and not exists (select 1 from public.ingest_pdf_attempts a
                      where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '7 days'))
    order by n.id, f.name
  ) c
  order by c.announce_date desc nulls last, c.source_notice_id
  limit greatest(0, least(coalesce(p_limit, 3), 20));
$$;

revoke all on function public.ingest_set_eligibility(jsonb) from public, anon, authenticated;
revoke all on function public.ingest_gh_pdf_candidates(integer) from public, anon, authenticated;
grant execute on function public.ingest_set_eligibility(jsonb) to service_role;
grant execute on function public.ingest_gh_pdf_candidates(integer) to service_role;

-- ───────── 스케줄 ─────────
-- 매시 40분(수집 ingest는 10분)에 ingest-pdf를 부른다. 한 번에 1건. URL·키는 ingest와 같은 Vault 값.
create or replace function private.trigger_ingest_pdf()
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
    raise warning 'ingest-pdf: Vault에 ingest_project_url / ingest_service_role_key가 없어 건너뜀';
    return null;
  end if;

  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/ingest-pdf',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  ) into v_request;
  return v_request;
end;
$$;

revoke all on function private.trigger_ingest_pdf() from public, anon, authenticated;

select cron.schedule('ingest-gh-pdf', '40 * * * *', $$select private.trigger_ingest_pdf()$$);
