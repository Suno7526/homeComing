-- 보관 기간 (M10): 1년 지난 활동 기록만 지우고, 앱 사용자는 부를 수 없다
begin;
select plan(4);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'c1@test.local');
insert into public.notices (id, source, source_notice_id, agency_name, title, category)
values ('61111111-1111-1111-1111-111111111111', 'lh', 'RET-1', 'LH', '보관 공고', 'rent');
insert into public.user_events (user_id, notice_id, type, created_at) values
  ('00000000-0000-0000-0000-0000000000c1', '61111111-1111-1111-1111-111111111111', 'view', now() - interval '400 days'),
  ('00000000-0000-0000-0000-0000000000c1', '61111111-1111-1111-1111-111111111111', 'view', now() - interval '300 days'),
  ('00000000-0000-0000-0000-0000000000c1', '61111111-1111-1111-1111-111111111111', 'bookmark', now());

select is(private.purge_old_user_events(), 1, '1년 지난 기록 1건을 지운다');
select is((select count(*)::int from public.user_events where user_id = '00000000-0000-0000-0000-0000000000c1'), 2, '1년 안의 기록은 남긴다');
select is((select count(*)::int from cron.job where jobname = 'purge-old-user-events'), 1, '매일 도는 cron이 있다');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok('select private.purge_old_user_events()', '42501', null, '앱 사용자는 부를 수 없다');
reset role;

select * from finish();
rollback;
