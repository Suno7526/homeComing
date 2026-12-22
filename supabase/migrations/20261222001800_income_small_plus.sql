-- 1인 가구 +20%p, 2인 가구 +10%p 소득 가산.
-- 근거(2026-12-22 국가법령정보센터 원문): 공공주택 특별법 시행규칙 별표 4·5·5의2, 매입임대 지침 제14조의3, 전세임대 지침 제7조의6
alter table public.notice_eligibility add column income_small_plus boolean;
comment on column public.notice_eligibility.income_small_plus is '1인 가구 +20%p, 2인 가구 +10%p를 income_limit_pct에 더한다';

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
    notice_id, target_group, age_min, age_max, income_limit_pct, income_basis, income_small_plus, asset_limit, car_asset_limit,
    homeless_required, unmarried_required, subscription_account_required, subscription_months_min,
    residence_region_required, marriage_years_max, children_min, source, source_ref, parse_confidence, parsed_at
  )
  select distinct on (r.target_group) v_id, r.target_group, r.age_min, r.age_max, r.income_limit_pct, r.income_basis, r.income_small_plus,
         r.asset_limit, r.car_asset_limit, r.homeless_required, r.unmarried_required, r.subscription_account_required,
         r.subscription_months_min, r.residence_region_required, r.marriage_years_max, r.children_min,
         coalesce(r.source, 'law'), r.source_ref, r.parse_confidence, now()
  from jsonb_to_recordset(v_rows) as r(
    target_group text, age_min smallint, age_max smallint, income_limit_pct smallint, income_basis text, income_small_plus boolean,
    asset_limit bigint, car_asset_limit bigint, homeless_required boolean, unmarried_required boolean,
    subscription_account_required boolean, subscription_months_min smallint, residence_region_required text[],
    marriage_years_max smallint, children_min smallint, source text, source_ref text, parse_confidence numeric)
  where r.target_group is not null;
  return 'set';
end;
$$;

-- 이미 저장한 공고도 근거 조항으로 채운다 (PDF로 읽은 줄은 수집이 덮지 않으므로 여기서만 채울 수 있다)
update public.notice_eligibility
set income_small_plus = true
where income_limit_pct is not null
  and (
    source_ref ~ '공공주택 특별법 시행규칙 (제19조⑦·)?별표 (4|5|5의2)( |$)'
    or (
      source_ref ~ '(매입임대주택 업무처리지침 제(3|11|12)조|전세임대 업무처리지침 제2조)'
      and (target_group in ('youth', 'newlywed') or income_limit_pct > 70)
    )
  );
