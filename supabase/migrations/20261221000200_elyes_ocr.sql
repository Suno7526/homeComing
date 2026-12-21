-- 롯데 엘리스 공고 이미지 OCR 결과 저장. OCR은 GitHub Actions(scripts/elyes-ocr)에서 돌고, 이 함수들을 service_role로 부른다.
-- 이미지와 OCR 글자는 저장하지 않는다. 읽은 값(주택형별 보증금·월세·세대수, 신청기간)만 저장한다.

-- 대상: 최근 30일 엘리스 공고 중 아직 OCR에 성공한 적 없고, 최근 3일 안에 시도하지 않은 것 (이미지 주소는 서명이 곧 만료되어 상세부터 다시 읽는다)
create or replace function public.ingest_elyes_ocr_candidates(p_limit integer default 5)
returns table (source_notice_id text, detail_url text, announce_date date)
language sql
stable
set search_path = ''
as $$
  select n.source_notice_id, n.detail_url, n.announce_date
  from public.notices n
  where n.source = 'elyes'
    and n.detail_url is not null
    and coalesce(n.announce_date, n.first_seen_at::date) >= current_date - 30
    and not exists (select 1 from public.ingest_pdf_attempts a
                    where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '3 days'))
  order by n.announce_date desc nulls last, n.source_notice_id desc
  limit greatest(0, least(coalesce(p_limit, 5), 20));
$$;

-- p: { source_notice_id, url, ok, starts_at?, ends_at?, units?: [{ name, deposit, rent_min, rent_max, households }] }
-- 반환: missing | marked(실패 기록) | empty(읽었지만 값 없음) | set
-- 주택형은 통째로 바꾸고 공고의 최저 보증금·월세·공급 세대를 채운다. 접수 회차는 제목에서 읽은 회차가 있으면 그대로 두고, 없거나 게시일로 어림한 회차면 넣는다.
-- providers에 elyes_ocr을 붙여, 이후 목록(제목)만 읽은 덜 완전한 값이 덮지 않게 한다.
create or replace function public.ingest_set_elyes_ocr(p jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_unit uuid;
  v_units jsonb := coalesce(p->'units', '[]'::jsonb);
  v_has_units boolean;
  v_has_period boolean := nullif(p->>'starts_at', '') is not null;
begin
  select id into v_id from public.notices where source = 'elyes' and source_notice_id = p->>'source_notice_id';
  if v_id is null then
    return 'missing';
  end if;

  insert into public.ingest_pdf_attempts (notice_id, file_url, ok, attempted_at)
  values (v_id, coalesce(p->>'url', ''), coalesce((p->>'ok')::boolean, false), now())
  on conflict (notice_id) do update set file_url = excluded.file_url, ok = excluded.ok, attempted_at = excluded.attempted_at;

  if not coalesce((p->>'ok')::boolean, false) then
    return 'marked';
  end if;

  v_has_units := jsonb_typeof(v_units) = 'array' and jsonb_array_length(v_units) > 0;
  if not v_has_units and not v_has_period then
    return 'empty';
  end if;

  if v_has_units then
    select id into v_unit from public.notice_units where notice_id = v_id order by id limit 1;
    delete from public.notice_house_types where notice_id = v_id;
    insert into public.notice_house_types (notice_id, unit_id, house_type_name, supply_households, deposit, monthly_rent, amount_note)
    -- 타입을 알아볼 수 없게 읽었으면 "공고문 확인"
    select v_id, v_unit, coalesce(nullif(u.name, ''), '공고문 확인'), u.households, u.deposit, u.rent_min,
           case when u.rent_max is not null and u.rent_max > u.rent_min then '월 임대료 세대별 ' || to_char(u.rent_min, 'FM999,999,999') || '~' || to_char(u.rent_max, 'FM999,999,999') || '원' end
    from jsonb_to_recordset(v_units) as u(name text, deposit bigint, rent_min bigint, rent_max bigint, households integer)
    where u.deposit > 0;

    update public.notices n
    set price_deposit_min = s.dep,
        price_rent_min = s.rent,
        supply_count_total = case when s.unknown = 0 then s.households else n.supply_count_total end
    from (
      select min(deposit) as dep, min(monthly_rent) as rent, sum(supply_households) as households,
             count(*) filter (where supply_households is null) as unknown
      from public.notice_house_types where notice_id = v_id
    ) s
    where n.id = v_id;
  end if;

  -- 제목에서 기간을 못 읽어 게시일로 어림한 회차(elyes.ts)는 이미지에서 읽은 기간으로 바꾼다
  if v_has_period then
    delete from public.notice_rounds
    where notice_id = v_id and kind = 'subscription' and raw_text like '제목에 접수 기간이 없어%';
  end if;
  if v_has_period and not exists (select 1 from public.notice_rounds where notice_id = v_id and kind = 'subscription') then
    insert into public.notice_rounds (notice_id, kind, label, starts_at, ends_at, raw_text, sort_order)
    values (v_id, 'subscription', null, (p->>'starts_at')::timestamptz, nullif(p->>'ends_at', '')::timestamptz, '공고 이미지에서 읽음', 0);
    update public.notices set schedule_kind = 'fixed' where id = v_id;
  end if;

  update public.notices
  set providers = case when providers @> array['elyes_ocr'] then providers else providers || array['elyes_ocr'] end,
      updated_at = now()
  where id = v_id;
  return 'set';
end;
$$;

revoke all on function public.ingest_elyes_ocr_candidates(integer) from public, anon, authenticated;
revoke all on function public.ingest_set_elyes_ocr(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_elyes_ocr_candidates(integer) to service_role;
grant execute on function public.ingest_set_elyes_ocr(jsonb) to service_role;
