begin;
select plan(13);

select is(public.past_program('국민임대', null, '경북의성 국민임대'), '국민임대', '국민임대 묶음');
select isnt(public.past_program('행복주택(신혼희망)', null, '신혼희망타운 행복주택'), public.past_program('행복주택', null, '청년 행복주택'), '신혼희망타운은 행복주택과 따로');
select is(public.past_program('매입임대', null, '청년 매입임대'), '매입임대 청년', '앞서 있던 묶음은 그대로');
select is(public.home_key('양산 물금LH천년나무'), public.home_key('양산물금LH천년나무'), '띄어쓰기가 달라도 같은 단지');
select is(public.home_key('장성삼계 행복주택'), public.home_key('장성삼계'), '유형 이름을 뺀 단지 이름');
select is(public.home_key('A-1 블록'), null, '블록 번호만으로는 같은 단지로 보지 않는다');
select ok(not has_function_privilege('anon', 'public.ingest_set_lh_scores(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.ingest_lh_score_candidates(integer)', 'execute'), '쓰기와 수집 대상은 서버만');

select public.ingest_upsert_notice(jsonb_build_object(
  'source', 'lh', 'source_notice_id', p.id, 'agency_name', '테스트', 'title', '가나다마을 국민임대 ' || p.id, 'category', 'rent', 'supply_type', '국민임대',
  'region_sido', '테스트도', 'region_sigungu', '가시', 'announce_date', current_date, 'schedule_kind', 'fixed',
  'providers', jsonb_build_array('lh'), 'content_hash', p.id, 'raw', '{}'::jsonb, 'house_types', '[]'::jsonb, 'files', '[]'::jsonb,
  'units', jsonb_build_array(jsonb_build_object('source_unit_key', 'u1', 'complex_name', '가나다마을 국민임대주택', 'region_sido', '테스트도', 'region_sigungu', '가시')),
  'rounds', jsonb_build_array(jsonb_build_object('kind', 'subscription', 'label', '접수', 'seq', 0, 'starts_at', now() - interval '1 day', 'ends_at', now() + interval '3 days'))))
from (values ('zz-now')) as p(id);
create temp table t as select id from public.notices where source_notice_id = 'zz-now';

create function pg_temp.r(p_pan text, p_complex text, p_sigungu text, p_requests integer, p_days integer) returns jsonb language sql as $$
  select jsonb_build_object('pan_id', p_pan, 'pan_nm', p_pan, 'date', current_date - p_days, 'supply_type', '국민임대', 'complex', p_complex, 'sigungu', p_sigungu,
    'area', 29, 'target', '일반', 'supply', 10, 'requests', p_requests, 'cutoff', '1순위 6점까지 당첨', 'cutoff_rank', 1, 'cutoff_score', 6);
$$;
create function pg_temp.put(p_requests integer) returns text language sql as $$
  select public.ingest_set_lh_scores(jsonb_build_object('sido', '테스트도', 'ok', true, 'rows', jsonb_build_array(
    pg_temp.r('zz-a', '가나다마을', '가시 북구', p_requests, 300), pg_temp.r('zz-b', '라마바마을', '나시', 900, 10), pg_temp.r('zz-now', '가나다마을', '가시', 5, 0))));
$$;

select is(pg_temp.put(20), 'set', '시도 하나의 결과를 저장한다');
select pg_temp.put(30);
select is((select string_agg(complex_name || '/' || same_home || '/' || near || '/' || requests || '/' || cutoff_score, ', ' order by result_date) from public.notice_past_results((select id from t))),
  '가나다마을/true/true/30/6, 라마바마을/false/false/900/6', '다시 저장하면 새 값이고, 같은 단지·시군구와 합격선이 함께 온다');
select is((select count(*) from public.past_rounds where round_key like 'zz-now:%'), 0::bigint, '접수 중인 공고의 집계는 저장하지 않는다');
select is((select median_rate from public.notice_chance((select id from t))), 3.00, '카드도 같은 단지의 결과를 쓴다');
select is(public.ingest_set_lh_scores('{"sido":"테스트도","ok":true,"rows":[]}'), 'empty', '빈 응답이면 있는 결과를 지우지 않는다');
select is((select count(*) from public.past_rounds where round_key like 'zz-%'), 2::bigint, '빈 응답 뒤에도 그대로');

select * from finish();
rollback;
