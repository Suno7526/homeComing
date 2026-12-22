-- RLS·제약 테스트 (pgTAP). 실행: npx supabase test db
-- 트랜잭션 안에서 실행되고 끝나면 롤백된다. 사용자는 가짜 UUID·example.com 이메일만 쓴다.
begin;
select plan(15);

-- ───────── 준비 (superuser) ─────────
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');

insert into public.notices (id, source, source_notice_id, agency_name, title, category)
values ('11111111-1111-1111-1111-111111111111', 'lh', 'TEST-1', 'LH', '테스트 공고', 'rent');

insert into public.user_profiles (user_id, birth_year) values
  ('00000000-0000-0000-0000-00000000000a', 1998),
  ('00000000-0000-0000-0000-00000000000b', 1995);

insert into public.notice_schedule_changes (notice_id, after)
values ('11111111-1111-1111-1111-111111111111', '{}'::jsonb);

-- 1. public 스키마의 모든 테이블에 RLS가 켜져 있다
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'public 테이블은 모두 RLS가 켜져 있다'
);

-- 2. 중복 예약 푸시 방지 인덱스 (round_id null 포함)
insert into public.scheduled_pushes (user_id, notice_id, kind, send_at)
values ('00000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'd1', now());
select throws_ok(
  $$insert into public.scheduled_pushes (user_id, notice_id, kind, send_at)
    values ('00000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'd1', now() + interval '1 hour')$$,
  '23505',
  null,
  '같은 사용자·공고·종류·회차의 예약은 하나만'
);

-- ───────── anon ─────────
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

-- 3
select is((select count(*)::int from public.notices where source_notice_id = 'TEST-1'), 1, 'anon은 공고를 읽을 수 있다');
-- 4
select throws_ok(
  $$insert into public.notices (source, source_notice_id, agency_name, title, category)
    values ('lh', 'X', 'LH', 'x', 'rent')$$,
  '42501', null, 'anon은 공고를 쓸 수 없다'
);
-- 5
select throws_ok($$select count(*) from public.user_profiles$$, '42501', null, 'anon은 프로필을 볼 수 없다');
-- 6
select throws_ok($$select public.delete_my_data()$$, '42501', null, 'anon은 delete_my_data를 실행할 수 없다');

-- ───────── 사용자 A ─────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

-- 7
select results_eq(
  $$select user_id::text from public.user_profiles$$,
  $$values ('00000000-0000-0000-0000-00000000000a')$$,
  'A는 자기 프로필만 본다'
);
-- 8
select throws_ok(
  $$insert into public.user_profiles (user_id) values ('00000000-0000-0000-0000-00000000000b')$$,
  '42501', null, 'A는 B의 프로필을 만들 수 없다'
);
-- B 행 수정 시도는 영향 0행 (RLS가 걸러냄) → 15번에서 확인
update public.user_profiles set birth_year = 2000 where user_id = '00000000-0000-0000-0000-00000000000b';
-- 9
select throws_ok($$select count(*) from public.notice_schedule_changes$$, '42501', null, '서버 전용 테이블은 보이지 않는다');
-- 10
select throws_ok(
  $$insert into public.scheduled_pushes (user_id, notice_id, kind, send_at)
    values ('00000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'd0', now())$$,
  '42501', null, '클라이언트는 예약 푸시를 직접 만들 수 없다'
);
-- 11
select is((select count(*)::int from public.scheduled_pushes), 1, 'A는 자기 예약 푸시를 읽을 수 있다');
-- 12
select lives_ok(
  $$insert into public.push_subscriptions (user_id, notice_id)
    values ('00000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111')$$,
  'A는 공고 알림을 구독할 수 있다'
);
-- 13
select throws_ok(
  $$insert into public.push_subscriptions (user_id, notice_id)
    values ('00000000-0000-0000-0000-00000000000b', '11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'A는 B 이름으로 구독할 수 없다'
);
-- 14
select lives_ok($$select public.delete_my_data()$$, 'A는 자기 데이터를 지울 수 있다');

-- ───────── superuser로 결과 확인 ─────────
reset role;
-- 15: A는 지워지고, B는 남아 있고, B의 birth_year는 바뀌지 않았다
select results_eq(
  $$select user_id::text, birth_year from public.user_profiles
    where user_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b') order by user_id$$,
  $$values ('00000000-0000-0000-0000-00000000000b', 1995::smallint)$$,
  'delete_my_data는 본인 것만 지우고, A는 B를 수정하지 못했다'
);

select * from finish();
rollback;
