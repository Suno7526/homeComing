-- "관심 없어요" 되돌리기: 본인의 dismiss 기록만 지울 수 있다
begin;
select plan(3);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@test.local');
insert into public.notices (id, source, source_notice_id, agency_name, title, category)
values ('71111111-1111-1111-1111-111111111111', 'lh', 'DIS-1', 'LH', '숨김 공고', 'rent');
insert into public.user_events (user_id, notice_id, type) values
  ('00000000-0000-0000-0000-0000000000d1', '71111111-1111-1111-1111-111111111111', 'dismiss'),
  ('00000000-0000-0000-0000-0000000000d1', '71111111-1111-1111-1111-111111111111', 'view'),
  ('00000000-0000-0000-0000-0000000000d2', '71111111-1111-1111-1111-111111111111', 'dismiss');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
delete from public.user_events where notice_id = '71111111-1111-1111-1111-111111111111';
reset role;

select is(
  (select count(*)::int from public.user_events where user_id = '00000000-0000-0000-0000-0000000000d1' and type = 'dismiss'),
  0,
  '본인 dismiss 기록은 지워진다'
);
select is(
  (select count(*)::int from public.user_events where user_id = '00000000-0000-0000-0000-0000000000d1' and type = 'view'),
  1,
  '다른 활동 기록은 지워지지 않는다'
);
select is(
  (select count(*)::int from public.user_events where user_id = '00000000-0000-0000-0000-0000000000d2'),
  1,
  '다른 사용자의 기록은 지워지지 않는다'
);

select * from finish();
rollback;
