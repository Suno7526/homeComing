-- 행동 보정 이벤트 (M9): 본인 것만, 보기는 공고·KST 날짜별 1건, 기간 제한, 공고 특징, 권한
begin;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'b1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'b2@test.local');
insert into public.notices (id, source, source_notice_id, agency_name, title, category, supply_type, house_type, region_sido, region_sigungu) values
  ('51111111-1111-1111-1111-111111111111', 'lh', 'BEH-1', 'LH', '행동 공고 1', 'rent', '행복주택', '아파트', '서울특별시', '강남구'),
  ('52222222-2222-2222-2222-222222222222', 'lh', 'BEH-2', 'LH', '행동 공고 2', 'sale', null, '아파트', '경기도', '성남시');

-- 날짜 경계를 정확히 두려고 KST 정오 기준 시각을 쓴다
insert into public.user_events (user_id, notice_id, type, created_at) values
  -- 같은 KST 날짜의 보기 3번 → 1건, 다른 날짜 보기 → 따로 1건
  ('00000000-0000-0000-0000-0000000000b1', '51111111-1111-1111-1111-111111111111', 'view', date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' - interval '2 days' + interval '9 hours'),
  ('00000000-0000-0000-0000-0000000000b1', '51111111-1111-1111-1111-111111111111', 'view', date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' - interval '2 days' + interval '12 hours'),
  ('00000000-0000-0000-0000-0000000000b1', '51111111-1111-1111-1111-111111111111', 'view', date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' - interval '2 days' + interval '23 hours'),
  ('00000000-0000-0000-0000-0000000000b1', '51111111-1111-1111-1111-111111111111', 'view', now() - interval '5 days'),
  -- 보기가 아닌 이벤트는 그대로
  ('00000000-0000-0000-0000-0000000000b1', '51111111-1111-1111-1111-111111111111', 'bookmark', now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000000b1', '51111111-1111-1111-1111-111111111111', 'bookmark', now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000000b1', '52222222-2222-2222-2222-222222222222', 'compare', now() - interval '3 days'),
  -- 200일 전 (기본 180일 밖)
  ('00000000-0000-0000-0000-0000000000b1', '52222222-2222-2222-2222-222222222222', 'view', now() - interval '200 days'),
  -- 다른 사용자
  ('00000000-0000-0000-0000-0000000000b2', '52222222-2222-2222-2222-222222222222', 'apply_click', now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(
  (select count(*)::int from public.my_behavior_events() where type = 'view'),
  2,
  '같은 날 여러 번 본 것은 1건 (날짜가 다르면 따로)'
);
select is(
  (select count(*)::int from public.my_behavior_events() where type = 'bookmark'),
  2,
  '보기가 아닌 이벤트는 합치지 않는다'
);
select is((select count(*)::int from public.my_behavior_events()), 5, '본인 것만, 기본 180일 안');
select is((select count(*)::int from public.my_behavior_events(365)), 6, '기간을 늘리면 오래된 이벤트도');
select is(
  (select house_type || '/' || category || '/' || region_sido || ' ' || region_sigungu from public.my_behavior_events() where type = 'bookmark' limit 1),
  '행복주택/rent/서울특별시 강남구',
  '공급 유형을 우선해 공고 특징을 함께 준다'
);
select is(
  (select house_type || '/' || category from public.my_behavior_events() where type = 'compare'),
  '아파트/sale',
  '공급 유형이 없으면 주택 유형'
);
reset role;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.my_behavior_events()', '42501', null, '로그인하지 않으면 호출할 수 없다');
reset role;

select * from finish();
rollback;
