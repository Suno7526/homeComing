-- 공고문·이미지에서 읽은 당첨자 발표 일시 검사와 엘리스 OCR 발표일 저장.
-- 실제로 공고문에 발표일이 공고일로 잘못 적힌 공고가 있었다(접수 11.2~4, 발표 10.29) → 접수 마감일보다 앞선 날짜는 저장하지 않는다.

-- 발표 일시 저장. 접수 마감일(KST)보다 앞이면 저장하지 않고 false. 같은 날 발표는 된다(엘리스 12시 마감 → 14시 발표)
create or replace function public.ingest_save_winner_at(p_notice_id uuid, p_winner_at timestamptz)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.notice_rounds r
    where r.notice_id = p_notice_id and r.kind = 'subscription'
    having (max(coalesce(r.ends_at, r.starts_at)) at time zone 'Asia/Seoul')::date > (p_winner_at at time zone 'Asia/Seoul')::date
  ) then
    return false;
  end if;
  insert into public.notice_pdf_schedule (notice_id, winner_at, read_at)
  values (p_notice_id, p_winner_at, now())
  on conflict (notice_id) do update set winner_at = excluded.winner_at, read_at = excluded.read_at;
  return true;
end;
$$;
revoke all on function public.ingest_save_winner_at(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.ingest_save_winner_at(uuid, timestamptz) to service_role;

-- 이미 저장된 잘못된 날짜 정리
delete from public.notice_pdf_schedule s
where (s.winner_at at time zone 'Asia/Seoul')::date < (
  select (max(coalesce(r.ends_at, r.starts_at)) at time zone 'Asia/Seoul')::date
  from public.notice_rounds r where r.notice_id = s.notice_id and r.kind = 'subscription');

-- 20261222000700과 같고, 저장만 위 함수로 한다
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
  if not public.ingest_save_winner_at(v_id, (p->>'winner_at')::timestamptz) then
    return 'marked';
  end if;
  return 'set';
end;
$$;

-- 20261221000200과 같고, 대상 기간만 30일 → 60일 (일정 미정 공고가 앱에 보이는 기간과 맞춘다)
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
    and coalesce(n.announce_date, n.first_seen_at::date) >= current_date - 60
    and not exists (select 1 from public.ingest_pdf_attempts a
                    where a.notice_id = n.id and (a.ok or a.attempted_at > now() - interval '3 days'))
  order by n.announce_date desc nulls last, n.source_notice_id desc
  limit greatest(0, least(coalesce(p_limit, 5), 20));
$$;

-- 20261221000200과 같고, winner_at(당첨자 발표)도 저장하고 제목에 없던 접수 시각을 채운다. p: { …, winner_at? }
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

  -- 제목에는 날짜만 있고 이미지에 시각이 있으면(18시 마감 등) 같은 날짜일 때만 시각을 바꾼다
  if v_has_period and nullif(p->>'ends_at', '') is not null then
    update public.notice_rounds r
    set starts_at = (p->>'starts_at')::timestamptz, ends_at = (p->>'ends_at')::timestamptz
    where r.notice_id = v_id and r.kind = 'subscription'
      and (r.starts_at at time zone 'Asia/Seoul')::date = ((p->>'starts_at')::timestamptz at time zone 'Asia/Seoul')::date
      and (r.ends_at at time zone 'Asia/Seoul')::date = ((p->>'ends_at')::timestamptz at time zone 'Asia/Seoul')::date
      and (r.ends_at at time zone 'Asia/Seoul')::time >= '23:59';
  end if;

  if nullif(p->>'winner_at', '') is not null then
    perform public.ingest_save_winner_at(v_id, (p->>'winner_at')::timestamptz);
  end if;

  update public.notices
  set providers = case when providers @> array['elyes_ocr'] then providers else providers || array['elyes_ocr'] end,
      updated_at = now()
  where id = v_id;
  return 'set';
end;
$$;
