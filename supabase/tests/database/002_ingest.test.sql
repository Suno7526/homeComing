-- 수집 저장 함수 테스트 (pgTAP). 실행: npx supabase test db
begin;
select plan(18);

-- 테스트용 공고 payload
create temporary table t_payload as
select jsonb_build_object(
  'source', 'lh', 'source_notice_id', 'PAN-T1', 'lh_pan_id', 'PAN-T1', 'agency_name', 'LH',
  'title', '테스트 행복주택', 'category', 'rent', 'supply_type', '행복주택',
  'is_correction', false, 'announce_date', '2026-12-18', 'schedule_kind', 'fixed', 'early_close_possible', false,
  'region_sido', '경기도', 'region_sigungu', '의정부시', 'price_deposit_min', 1000000, 'price_rent_min', 50000,
  'supply_count_total', 25, 'providers', jsonb_build_array('lh_list', 'lh_detail', 'lh_supply'),
  'raw', '{}'::jsonb, 'content_hash', 'h1',
  'units', jsonb_build_array(jsonb_build_object('source_unit_key', '단지A', 'complex_name', '단지A', 'supply_count', 25)),
  'house_types', jsonb_build_array(jsonb_build_object('unit_key', '단지A', 'house_type_name', '26A', 'exclusive_area', 26.5, 'deposit', 1000000)),
  'rounds', jsonb_build_array(
    jsonb_build_object('kind', 'subscription', 'label', null, 'starts_at', '2027-01-11T00:00:00+09:00', 'ends_at', '2027-01-22T23:59:59+09:00', 'sort_order', 0),
    jsonb_build_object('kind', 'winner', 'label', null, 'starts_at', '2027-04-30T00:00:00+09:00', 'sort_order', 1)),
  'files', jsonb_build_array(jsonb_build_object('kind', 'pdf', 'name', '공고문.pdf', 'url', 'https://example.com/a.pdf'))
) as p;

-- 1
select is(public.ingest_upsert_notice((select p from t_payload)), 'inserted', '처음 저장은 inserted');
-- 2
select is(public.ingest_upsert_notice((select p from t_payload)), 'unchanged', '같은 해시는 unchanged (멱등)');
-- 3
select is((select count(*)::int from public.notices where source_notice_id = 'PAN-T1'), 1, '공고는 하나만');
-- 4
select is(
  (select ht.unit_id from public.notice_house_types ht join public.notices n on n.id = ht.notice_id where n.source_notice_id = 'PAN-T1'),
  (select u.id from public.notice_units u join public.notices n on n.id = u.notice_id where n.source_notice_id = 'PAN-T1'),
  '주택형은 단지에 연결된다'
);
-- 5
select is((select count(*)::int from public.notice_schedule_changes c join public.notices n on n.id = c.notice_id where n.source_notice_id like 'PAN-T%'), 0, '새 공고는 일정 변경 기록이 없다');

-- 예약 푸시가 붙은 회차가 갱신 후에도 살아있는지 보려고 사용자·예약을 만든다
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'c@example.com');
insert into public.scheduled_pushes (user_id, notice_id, round_id, kind, send_at)
select '00000000-0000-0000-0000-0000000000c1', r.notice_id, r.id, 'd1', r.starts_at - interval '1 day'
from public.notice_rounds r join public.notices n on n.id = r.notice_id
where n.source_notice_id = 'PAN-T1' and r.kind = 'subscription';
create temporary table t_round as
select r.id from public.notice_rounds r join public.notices n on n.id = r.notice_id
where n.source_notice_id = 'PAN-T1' and r.kind = 'subscription';

-- 접수 마감일이 바뀐 정정
update t_payload set p = jsonb_set(jsonb_set(p, '{content_hash}', '"h2"'), '{rounds,0,ends_at}', '"2027-01-25T23:59:59+09:00"');
-- 6
select is(public.ingest_upsert_notice((select p from t_payload)), 'updated', '내용이 바뀌면 updated');
-- 7
select is((select count(*)::int from public.notice_schedule_changes c join public.notices n on n.id = c.notice_id where n.source_notice_id like 'PAN-T%'), 1, '일정이 바뀌면 변경 기록을 남긴다');
-- 8
select is(
  (select r.ends_at from public.notice_rounds r where r.id = (select id from t_round)),
  '2027-01-25T23:59:59+09:00'::timestamptz,
  '회차는 같은 행을 갱신한다 (id 유지)'
);
-- 9
select is((select count(*)::int from public.scheduled_pushes where round_id = (select id from t_round)), 1, '회차에 걸린 예약 푸시가 지워지지 않는다');

-- 일정 외 내용만 바뀐 경우
update t_payload set p = jsonb_set(jsonb_set(p, '{content_hash}', '"h3"'), '{title}', '"테스트 행복주택 (수정)"');
select public.ingest_upsert_notice((select p from t_payload));
-- 10
select is((select count(*)::int from public.notice_schedule_changes c join public.notices n on n.id = c.notice_id where n.source_notice_id like 'PAN-T%'), 1, '일정이 그대로면 변경 기록을 더하지 않는다');

-- 덜 완전한 데이터 (상세 없이 목록만)
-- 11
select is(
  public.ingest_upsert_notice(jsonb_set(jsonb_set((select p from t_payload), '{content_hash}', '"h4"'), '{providers}', '["lh_list"]')),
  'skipped_less_complete',
  '저장된 것보다 덜 완전하면 덮어쓰지 않는다'
);
-- 12
select is((select title from public.notices where source_notice_id = 'PAN-T1'), '테스트 행복주택 (수정)', '건너뛰면 기존 값이 남는다');
-- 13
select ok('PAN-T1' = any(public.ingest_lh_detailed_ids()), 'ingest_lh_detailed_ids에 상세까지 받은 공고가 있다');
-- 17: 정정공고는 원공고에 이어진다
select public.ingest_upsert_notice(
  jsonb_set(jsonb_set(jsonb_set((select p from t_payload), '{source_notice_id}', '"PAN-T2"'), '{content_hash}', '"c1"'),
            '{previous_source_notice_id}', '"lh:PAN-T1"'));
select is(
  (select prev.source_notice_id from public.notices n join public.notices prev on prev.id = n.previous_notice_id where n.source_notice_id = 'PAN-T2'),
  'PAN-T1',
  '정정공고의 previous_notice_id가 원공고를 가리킨다'
);
-- 18: 일정이 없던 공고에 일정이 생기는 것은 변경으로 치지 않는다
select public.ingest_upsert_notice(jsonb_set(jsonb_set(jsonb_set((select p from t_payload), '{source_notice_id}', '"PAN-T3"'), '{content_hash}', '"d1"'), '{rounds}', '[]'));
select public.ingest_upsert_notice(jsonb_set(jsonb_set((select p from t_payload), '{source_notice_id}', '"PAN-T3"'), '{content_hash}', '"d2"'));
select is((select count(*)::int from public.notice_schedule_changes c join public.notices n on n.id = c.notice_id where n.source_notice_id like 'PAN-T%'), 1, '처음 생긴 일정은 변경 기록에 넣지 않는다');
-- 14
select throws_ok(
  $$select public.ingest_upsert_notice('{"source":"lh"}'::jsonb)$$,
  '22023', null, '필수 값이 없으면 거부'
);

-- 권한
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
-- 15
select throws_ok($$select public.ingest_upsert_notice('{}'::jsonb)$$, '42501', null, '앱 사용자는 저장 함수를 부를 수 없다');
-- 16
select throws_ok($$select count(*) from public.ingest_runs$$, '42501', null, '수집 기록은 앱에서 보이지 않는다');

reset role;
select * from finish();
rollback;
