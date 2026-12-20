-- 일정 캘린더 (M8): 회차 + 공고 이름, 정정된 원공고는 빠지고, 누구나 읽는다
begin;
select plan(3);

insert into public.notices (id, source, source_notice_id, agency_name, title, category) values
  ('41111111-1111-1111-1111-111111111111', 'lh', 'CAL-OLD', 'LH', '원공고', 'rent');
insert into public.notices (id, source, source_notice_id, agency_name, title, category, previous_notice_id) values
  ('42222222-2222-2222-2222-222222222222', 'lh', 'CAL-NEW', 'LH', '정정 공고', 'rent', '41111111-1111-1111-1111-111111111111');
insert into public.notice_rounds (notice_id, kind, starts_at, ends_at) values
  ('41111111-1111-1111-1111-111111111111', 'subscription', '2031-03-10 01:00+00', '2031-03-12 09:00+00'),
  ('42222222-2222-2222-2222-222222222222', 'subscription', '2031-03-11 01:00+00', '2031-03-13 09:00+00'),
  ('42222222-2222-2222-2222-222222222222', 'winner', '2031-04-01 01:00+00', null);

set local role anon;
select is(
  (select string_agg(title || ':' || kind, ',' order by starts_at) from public.calendar_rounds where starts_at >= '2031-01-01'),
  '정정 공고:subscription,정정 공고:winner',
  '정정 공고의 회차만, 원공고는 뺀다'
);
select is((select agency_name from public.calendar_rounds where notice_id = '42222222-2222-2222-2222-222222222222' limit 1), 'LH', '기관 이름을 함께 준다');
reset role;
select is(
  (select count(*)::int from public.calendar_rounds where notice_id = '41111111-1111-1111-1111-111111111111'),
  0,
  '관리자 권한에서도 같은 기준'
);

select * from finish();
rollback;
