begin;
select plan(19);

select is(public.past_program('매입임대', null, '26년 4차 청년 매입임대주택'), public.past_program('매입임대', null, '[대전] 청년매입임대 예비입주자'), '제목이 달라도 같은 유형이면 같은 묶음');
select isnt(public.past_program('매입임대', null, '청년 매입임대주택'), public.past_program('매입임대', null, '기숙사형 청년주택'), '기숙사형은 청년 매입임대와 따로');
select is(public.past_program(null, '장기전세주택2', '제9차 장기전세주택2(미리내집) 입주자 모집 공고'), '미리내집', '아파트 미리내집');
select is(public.past_program(null, '미리내집', '2026년 1차 일반주택형 미리내집(신혼신생아매입임대주택Ⅱ)'), '매입임대 신혼Ⅱ', '매입임대 미리내집은 아파트와 따로');
select is(public.past_program(null, '미리내집', '2026년 일반주택형 미리내집(공공한옥) 잔여세대'), null, '한옥은 비슷한 자료가 없어 묶지 않는다');
select is((select sum(p.requests)::int from public.past_results p join public.past_rounds r on r.id = p.round_id where r.source = 'sh' and r.round_key in ('288199', '299702-1', '299702-2')), 23549 + 2324 + 1005, 'SH 2025년 세 회차의 신청 수 합계가 발표와 같다');
select is((select sum(p.supply)::int from public.past_results p join public.past_rounds r on r.id = p.round_id where r.source = 'sh' and r.round_key in ('288199', '299702-1', '299702-2')), 354 + 333 + 74, '모집 수 합계도 같다');
select ok(has_function_privilege('anon', 'public.notice_past_results(uuid)', 'execute'), '앱이 지난 회차 결과를 읽을 수 있다');
select ok(not has_function_privilege('anon', 'public.ingest_set_lh_demand(jsonb)', 'execute'), '앱은 결과를 쓸 수 없다');
select ok(not has_function_privilege('authenticated', 'public.ingest_lh_demand_candidates(integer)', 'execute'), '수집 대상 목록은 서버만');
select ok(not has_table_privilege('anon', 'public.past_results', 'insert'), '앱은 결과 표에 쓸 수 없다');

create function pg_temp.up(p_id text, p_start timestamptz, p_end timestamptz) returns text language sql as $$
  select public.ingest_upsert_notice(jsonb_build_object(
    'source', 'lh', 'source_notice_id', p_id, 'agency_name', '테스트', 'title', '청년 매입임대주택 ' || p_id, 'category', 'rent', 'supply_type', '매입임대',
    'region_sido', '테스트도', 'region_sigungu', '가구', 'announce_date', p_start::date, 'schedule_kind', 'fixed',
    'providers', jsonb_build_array('lh'), 'content_hash', p_id, 'raw', '{}'::jsonb, 'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'files', '[]'::jsonb,
    'rounds', jsonb_build_array(jsonb_build_object('kind', 'subscription', 'label', '접수', 'seq', 0, 'starts_at', p_start, 'ends_at', p_end))))::text;
$$;
select pg_temp.up('zz-old', now() - interval '40 days', now() - interval '38 days');
select pg_temp.up('zz-live', now() - interval '1 day', now() + interval '1 day');
select pg_temp.up('zz-new', now() + interval '5 days', now() + interval '7 days');
create temp table t as select id, source_notice_id as key from public.notices where source_notice_id in ('zz-old', 'zz-live', 'zz-new');
create function pg_temp.put(p_id text, p_requests integer) returns text language sql as $$
  select public.ingest_set_lh_demand(jsonb_build_object('source_notice_id', p_id, 'ok', true, 'rows', jsonb_build_array(
    jsonb_build_object('sigungu', '가구', 'complex', '가마을', 'supply', 10, 'requests', p_requests),
    jsonb_build_object('sigungu', '나구', 'complex', '나마을', 'supply', 10, 'requests', 20))));
$$;

select is(pg_temp.put('zz-old', 100), 'set', '접수 결과를 저장한다');
select pg_temp.put('zz-old', 180);
select is((select count(*) from public.notice_past_results((select id from t where key = 'zz-old'))), 2::bigint, '다시 저장해도 줄이 늘지 않는다');
select is((select max(requests) from public.notice_past_results((select id from t where key = 'zz-old'))), 180, '다시 저장하면 새 값');
select is((select string_agg(distinct phase, ',') from public.notice_past_results((select id from t where key = 'zz-old'))), 'self', '접수가 끝난 공고는 자기 결과');
select is((select string_agg(distinct phase || '/' || near::text, ',') from public.notice_past_results((select id from t where key = 'zz-new'))), 'past/false,past/true', '새 공고는 지난 회차, 같은 시군구인지 함께');
select pg_temp.put('zz-live', 3);
select is((select count(*) from public.notice_past_results((select id from t where key = 'zz-live')) where phase = 'live'), 2::bigint, '접수 중이면 지금까지의 현황으로 구분한다');
select is((select count(*) from public.notice_past_results((select id from t where key = 'zz-new')) where requests = 3), 0::bigint, '접수 중인 현황은 다른 공고의 지난 회차로 쓰지 않는다');
select is((select supply || '/' || requests from public.notice_chance((select id from t where key = 'zz-old')) where basis = 'self'), '20/200', '카드의 경쟁률도 LH 결과를 쓴다');

select * from finish();
rollback;
