begin;
select plan(9);

select ok(not has_function_privilege('anon', 'public.ingest_link_locorp()', 'execute')
  and not has_table_privilege('authenticated', 'public.notice_round_overrides', 'select'), '잇기와 접수기간 표는 서버만');

create function pg_temp.put(p_source text, p_id text, p_sigungu text, p_day date, p_start text, p_end text, p_hash text) returns text language sql as $$
  select public.ingest_upsert_notice(jsonb_build_object(
    'source', p_source, 'source_notice_id', p_id, 'agency_name', '테스트도시공사', 'title', p_id || ' 행복주택', 'category', 'rent', 'supply_type', '행복주택',
    'region_sido', '테스트도', 'region_sigungu', p_sigungu, 'announce_date', p_day, 'schedule_kind', 'fixed',
    'providers', jsonb_build_array(p_source), 'content_hash', p_hash, 'raw', '{}'::jsonb, 'house_types', '[]'::jsonb, 'files', '[]'::jsonb, 'units', '[]'::jsonb,
    'rounds', case when p_start is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('kind', 'subscription', 'label', null, 'starts_at', p_start, 'ends_at', p_end)) end));
$$;
create function pg_temp.ends(p_id text) returns date language sql as $$
  select (r.ends_at at time zone 'Asia/Seoul')::date from public.notice_rounds r join public.notices n on n.id = r.notice_id
  where n.source_notice_id = p_id and r.kind = 'subscription';
$$;

-- 가시: 마이홈 종료일이 원문과 다르다. 나시: 원문에 기간이 없다. 다시: 다른 때의 공고
select pg_temp.put('myhome', 'zz-m1', '가시 동구', '2026-11-30', '2026-11-30 00:00+09', '2027-03-31 23:59+09', 'a');
select pg_temp.put('locorp', 'zz-l1', '가시', '2026-11-30', '2026-12-14 00:00+09', '2026-12-18 23:59+09', 'a');
select pg_temp.put('myhome', 'zz-m2', '나시', '2026-12-07', '2026-12-07 00:00+09', '2027-05-31 23:59+09', 'a');
select pg_temp.put('locorp', 'zz-l2', '나시', '2026-12-08', null, null, 'a');
select pg_temp.put('myhome', 'zz-m3', '다시', '2026-06-01', '2026-06-01 00:00+09', '2026-06-05 23:59+09', 'a');
select pg_temp.put('locorp', 'zz-l3', '다시', '2026-12-01', '2026-12-20 00:00+09', '2026-12-22 23:59+09', 'a');

select ok(public.ingest_link_locorp() >= 2, '짝을 잇는다');
select is(pg_temp.ends('zz-m1'), '2026-12-18'::date, '접수기간은 기관 원문으로 바뀐다');
select is(pg_temp.ends('zz-m2'), '2027-05-31'::date, '원문에 기간이 없으면 그대로 둔다');
select is((select count(*)::int from public.notice_cards c join public.notices n on n.id = c.id where n.source_notice_id in ('zz-l1', 'zz-l2')), 0, '이은 게시판 공고는 목록에서 빠진다');
select is((select count(*)::int from public.notice_cards c join public.notices n on n.id = c.id where n.source_notice_id in ('zz-m1', 'zz-m2', 'zz-m3', 'zz-l3')), 4, '나머지는 모두 보인다');
select is(pg_temp.ends('zz-m3'), '2026-06-05'::date, '때가 다른 공고는 건드리지 않는다');

delete from public.notice_schedule_changes;
select pg_temp.put('myhome', 'zz-m1', '가시 동구', '2026-11-30', '2026-11-30 00:00+09', '2027-03-31 23:59+09', 'b');
select is(pg_temp.ends('zz-m1'), '2026-12-18'::date, '마이홈 내용이 바뀌어 다시 저장해도 원문 접수기간을 지킨다');
select is((select count(*)::int from public.notice_schedule_changes), 0, '다시 저장할 때 일정 변경 알림이 생기지 않는다');

select * from finish();
rollback;
