-- 예약 푸시 (M7): 시점 계산(KST), 재계산 트리거, 야간 미루기, 토큰 이전, 발송 점유, 권한
begin;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'p1@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'p2@test.local');
insert into public.notices (id, source, source_notice_id, agency_name, title, category)
values ('31111111-1111-1111-1111-111111111111', 'lh', 'PUSH-1', 'LH', '푸시 공고', 'rent');
-- 접수 2027-03-10 10:00 KST ~ 2027-03-12 18:00 KST
insert into public.notice_rounds (notice_id, kind, label, starts_at, ends_at) values
  ('31111111-1111-1111-1111-111111111111', 'subscription', null, '2027-03-10 01:00+00', '2027-03-12 09:00+00');

create function pg_temp.kinds() returns text language sql as $$
  select string_agg(kind::text || '@' || to_char(send_at at time zone 'UTC', 'MM-DD HH24:MI'), ',' order by send_at)
  from public.scheduled_pushes
  where user_id = '00000000-0000-0000-0000-0000000000f1' and status = 'pending'
$$;
grant execute on function pg_temp.kinds() to authenticated;

-- 앱 사용자로 구독 (RLS insert, 트리거가 예약을 만든다)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
insert into public.push_subscriptions (user_id, notice_id) values ('00000000-0000-0000-0000-0000000000f1', '31111111-1111-1111-1111-111111111111');

select is(pg_temp.kinds(), 'd1@03-09 01:00,d0@03-10 00:00,close_d1@03-11 01:00', '기본 시점: 시작 전날 10시·시작일 9시·마감 전날 10시 (KST)');
select is((select count(*)::int from public.scheduled_pushes), 3, '본인 예약은 읽을 수 있다');

update public.push_subscriptions set offsets = '{d3}' where user_id = '00000000-0000-0000-0000-0000000000f1';
select is(pg_temp.kinds(), 'd3@03-07 01:00', '공고별 시점을 바꾸면 다시 계산');

update public.push_subscriptions set offsets = null where user_id = '00000000-0000-0000-0000-0000000000f1';
insert into public.push_preferences (user_id, default_offsets) values ('00000000-0000-0000-0000-0000000000f1', '{d0}');
select is(pg_temp.kinds(), 'd0@03-10 00:00', '기본 시점을 바꾸면 기본을 따르는 구독을 다시 계산');

select throws_ok(
  $$insert into public.scheduled_pushes (user_id, notice_id, kind, send_at) values ('00000000-0000-0000-0000-0000000000f1', '31111111-1111-1111-1111-111111111111', 'd1', now())$$,
  '42501', null, '앱은 예약을 직접 쓸 수 없다'
);

select lives_ok($$select public.register_push_token('ExponentPushToken[device-a]', 'ios')$$, '토큰 등록');
select throws_ok($$select public.claim_due_pushes(10)$$, '42501', null, '앱은 발송 대상을 꺼낼 수 없다');

-- 같은 기기가 새 익명 사용자로 다시 등록하면 옮겨 간다
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}';
select public.register_push_token('ExponentPushToken[device-a]', 'ios');
reset role;
select is(
  (select user_id::text from public.push_tokens where expo_token = 'ExponentPushToken[device-a]'),
  '00000000-0000-0000-0000-0000000000f2', '같은 토큰은 마지막 사용자에게 옮긴다'
);
update public.push_tokens set user_id = '00000000-0000-0000-0000-0000000000f1';

-- 수집이 일정을 바꾸면 다시 계산 + 일정 변경 알림
update public.notice_rounds set starts_at = '2027-03-20 01:00+00', ends_at = '2027-03-22 09:00+00'
where notice_id = '31111111-1111-1111-1111-111111111111';
select is(
  (select to_char(send_at at time zone 'UTC', 'MM-DD HH24:MI') from public.scheduled_pushes where kind = 'd0' and status = 'pending'),
  '03-20 00:00', '접수 일정이 바뀌면 시점이 따라 움직인다'
);
insert into public.notice_schedule_changes (notice_id, before, after) values ('31111111-1111-1111-1111-111111111111', '[]', '[]');
insert into public.notice_schedule_changes (notice_id, before, after) values ('31111111-1111-1111-1111-111111111111', '[]', '[]');
select is(
  (select count(*)::int from public.scheduled_pushes where kind = 'schedule_changed' and status = 'pending'),
  1, '일정 변경 알림은 대기 중인 것 하나만'
);

select is(private.push_daytime('2027-03-09 13:00+00'), '2027-03-09 23:00+00'::timestamptz, '22시 KST → 다음 날 8시');
select is(private.push_daytime('2027-03-09 22:00+00'), '2027-03-09 23:00+00'::timestamptz, '7시 KST → 그날 8시');

-- 발송 점유: 때가 된 것만, 한 번만, 야간에는 없음
update public.scheduled_pushes set send_at = '2027-03-05 01:00+00' where kind = 'd0';
select results_eq(
  $$select kind::text, tokens from public.claim_due_pushes(10, '2027-03-05 02:00+00') order by kind$$,
  $$values ('d0', array['ExponentPushToken[device-a]']), ('schedule_changed', array['ExponentPushToken[device-a]'])$$,
  '보낼 때가 된 알림(시점·일정 변경)을 토큰과 함께 꺼낸다'
);
select is((select count(*)::int from public.claim_due_pushes(10, '2027-03-05 02:01+00')), 0, '점유한 것은 다시 꺼내지 않는다');
update public.scheduled_pushes set claimed_at = null;
select is((select count(*)::int from public.claim_due_pushes(10, '2027-03-05 13:00+00')), 0, '야간(22시 KST)에는 꺼내지 않는다');

delete from public.push_subscriptions where user_id = '00000000-0000-0000-0000-0000000000f1';
select is((select count(*)::int from public.scheduled_pushes where status = 'pending'), 0, '구독을 끄면 대기 중인 알림이 사라진다');

select * from finish();
rollback;
