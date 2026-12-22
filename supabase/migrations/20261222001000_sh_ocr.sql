-- SH 공고문은 글자가 없는 그림이라 미리보기 쪽을 OCR로 읽는다 (scripts/elyes-ocr/run-sh.mjs, sh-ocr.ts).
-- 전세금·보증금·월세는 notice_pdf_amounts, 자치구는 notice_file_areas, 소득 기준은 notice_eligibility에 넣는다. OCR 글자와 그림은 저장하지 않는다.

create or replace function public.ingest_sh_ocr_candidates(p_limit integer default 2)
returns table (source_notice_id text, title text, region_sigungu text, file_url text)
language sql
stable
set search_path = ''
as $$
  select n.source_notice_id, n.title, n.region_sigungu, f.url
  from public.notices n
  join lateral (
    select f.url
    from public.notice_files f
    where f.notice_id = n.id and f.kind = 'pdf' and f.name ~ '공고'
      and f.name !~ '(유의사항|평면|서식|양식|동의|위임|확인서|팸플릿|주택목록|안내도|요약본)'
      and f.url ~ '^https://www\.i-sh\.co\.kr/main/com/util/htmlConverter\.do\?'
    order by (f.name ~ '공고문') desc, f.name
    limit 1
  ) f on true
  where n.source = 'sh'
    and n.title !~ '(매각|분양)'
    and not exists (select 1 from public.notices c where c.previous_notice_id = n.id)
    and not exists (select 1 from public.ingest_amount_attempts a
                    where a.notice_id = n.id and a.file_url = f.url and (a.ok or a.attempted_at > now() - interval '3 days'))
    and (coalesce(n.announce_date, n.first_seen_at::date) >= current_date - 60
         or exists (select 1 from public.notice_rounds r where r.notice_id = n.id and r.kind = 'subscription' and r.ends_at >= now()))
  order by exists (select 1 from public.notice_rounds r where r.notice_id = n.id and r.kind = 'subscription' and r.ends_at < now()),
           n.announce_date desc nulls last, n.source_notice_id desc
  limit greatest(0, least(coalesce(p_limit, 2), 10));
$$;

-- p: {source_notice_id, file_url, ok, rows[], areas[], income_limit_pct}
create or replace function public.ingest_set_sh_ocr(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_ok boolean := coalesce((p->>'ok')::boolean, false);
  v_income smallint := case when jsonb_typeof(p->'income_limit_pct') = 'number' then (p->>'income_limit_pct')::smallint end;
  v_base jsonb := jsonb_build_object('source', 'sh', 'source_notice_id', p->>'source_notice_id', 'file_url', p->>'file_url', 'ok', v_ok);
  v_amounts text;
  v_areas text;
  v_set boolean := false;
begin
  select id into v_id from public.notices where source = 'sh' and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;
  v_amounts := public.ingest_set_pdf_amounts(v_base || jsonb_build_object('rows', coalesce(p->'rows', '[]'::jsonb)));
  v_areas := public.ingest_set_file_areas(v_base || jsonb_build_object('areas', coalesce(p->'areas', '[]'::jsonb)));
  if not v_ok then
    return 'marked';
  end if;
  -- 대상이 하나뿐이고 소득 기준이 빈 공고만 채운다. source를 'pdf'로 두면 다음 수집이 덮지 않는다
  if v_income between 50 and 150 and (select count(*) from public.notice_eligibility where notice_id = v_id) = 1 then
    update public.notice_eligibility
    set income_limit_pct = v_income, income_basis = 'urban_worker', source = 'pdf', source_ref = '공고문', parse_confidence = 0.7, parsed_at = now()
    where notice_id = v_id and income_limit_pct is null;
    v_set := found;
  end if;
  return case when v_set or v_amounts = 'set' or v_areas = 'set' then 'set' else 'empty' end;
end;
$$;

revoke execute on function public.ingest_sh_ocr_candidates(integer) from public, anon, authenticated;
revoke execute on function public.ingest_set_sh_ocr(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_sh_ocr_candidates(integer) to service_role;
grant execute on function public.ingest_set_sh_ocr(jsonb) to service_role;
