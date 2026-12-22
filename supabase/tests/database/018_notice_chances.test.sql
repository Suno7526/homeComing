begin;
select plan(6);

select ok(has_function_privilege('anon', 'public.notice_chances(uuid[])', 'execute'), '앱이 여러 공고의 당첨 가능성을 읽을 수 있다');

create function pg_temp.up(p_id text, p_date text) returns text language sql as $$
  select public.ingest_upsert_notice(jsonb_build_object(
    'source', 'applyhome', 'source_notice_id', p_id, 'agency_name', '테스트', 'title', p_id, 'category', 'rent', 'supply_type', '공공지원민간임대',
    'region_sido', '테스트도', 'region_sigungu', '테스트구', 'announce_date', p_date, 'schedule_kind', 'fixed',
    'providers', jsonb_build_array('applyhome'), 'content_hash', p_id, 'raw', '{}'::jsonb,
    'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'files', '[]'::jsonb, 'rounds', '[]'::jsonb))::text;
$$;
select pg_temp.up('zz-c' || i, (current_date - 30 * i)::text) from generate_series(0, 3) i;
create temp table t as select id, source_notice_id as key from public.notices where source_notice_id like 'zz-c_';
insert into public.notice_competition (notice_id, op, house_type, kind, supply, requests)
select id, 'test', '59A', '일반', 10, 5 from t where key <> 'zz-c0';

create temp table r as select * from public.notice_chances((select array_agg(id) || array_agg(id) from t));

select is((select count(*) from r), 4::bigint, '같은 공고를 두 번 물어도 한 번만 돌려준다');
select is((select basis from r join t on t.id = r.notice_id where key = 'zz-c0'), 'sigungu', '새 공고는 같은 시군구 지난 공고로');
select is((select median_rate from r join t on t.id = r.notice_id where key = 'zz-c0'), 0.50, '지난 공고 경쟁률 중앙값');
select is((select basis from r join t on t.id = r.notice_id where key = 'zz-c1'), 'self', '접수가 끝난 공고는 실제 결과로');
select is((select count(*) from public.notice_chances('{}'::uuid[])), 0::bigint, '빈 목록이면 줄이 없다');

select * from finish();
rollback;
