-- notice_cards 뷰 (M5b): 금액 범위, 접수 기간, 정정된 원공고 제외, anon 읽기
begin;
select plan(8);

insert into public.notices (id, source, source_notice_id, agency_name, title, category, price_deposit_min, price_rent_min)
values
  ('21111111-1111-1111-1111-111111111111', 'lh', 'CARD-1', 'LH', '범위 공고', 'rent', 52352000, null),
  ('22222222-2222-2222-2222-222222222222', 'lh', 'CARD-OLD', 'LH', '원공고', 'rent', null, null),
  ('23333333-3333-3333-3333-333333333333', 'myhome', 'CARD-2', 'LH', '금액 하나', 'rent', 30000000, 200000);
insert into public.notices (id, source, source_notice_id, agency_name, title, category, previous_notice_id, is_correction)
values ('24444444-4444-4444-4444-444444444444', 'lh', 'CARD-NEW', 'LH', '정정 공고', 'rent', '22222222-2222-2222-2222-222222222222', true);

insert into public.notice_house_types (notice_id, house_type_name, deposit, monthly_rent) values
  ('21111111-1111-1111-1111-111111111111', '59A', 52352000, 310000),
  ('21111111-1111-1111-1111-111111111111', '84A', 88514000, 420000);
insert into public.notice_rounds (notice_id, kind, label, starts_at, ends_at) values
  ('21111111-1111-1111-1111-111111111111', 'subscription', '1순위', '2026-12-21 01:00+00', '2026-12-22 08:00+00'),
  ('21111111-1111-1111-1111-111111111111', 'subscription', '2순위', '2026-12-23 01:00+00', '2026-12-24 08:00+00'),
  ('21111111-1111-1111-1111-111111111111', 'winner', null, '2027-01-20 05:00+00', null);

set local role anon;

select results_eq(
  $$select deposit_min, deposit_max, rent_min, rent_max from public.notice_cards where id = '21111111-1111-1111-1111-111111111111'$$,
  $$values (52352000::bigint, 88514000::bigint, 310000::bigint, 420000::bigint)$$,
  '주택형 금액으로 최소~최대 범위를 만든다'
);
select results_eq(
  $$select subscription_starts_at, subscription_ends_at from public.notice_cards where id = '21111111-1111-1111-1111-111111111111'$$,
  $$values ('2026-12-21 01:00+00'::timestamptz, '2026-12-24 08:00+00'::timestamptz)$$,
  '접수 기간은 접수 회차들의 처음~끝 (다른 회차는 제외)'
);
select results_eq(
  $$select deposit_min, deposit_max, rent_min, rent_max from public.notice_cards where id = '23333333-3333-3333-3333-333333333333'$$,
  $$values (30000000::bigint, null::bigint, 200000::bigint, null::bigint)$$,
  '주택형 금액이 없으면 최대는 null'
);
select is((select count(*)::int from public.notice_cards where id = '22222222-2222-2222-2222-222222222222'), 0, '정정된 원공고는 빠진다');
select is((select count(*)::int from public.notice_cards where id = '24444444-4444-4444-4444-444444444444'), 1, '정정 공고는 보인다');

reset role;
select is(
  (select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.notice_cards'::regclass),
  true,
  '뷰는 security_invoker (원 테이블 RLS를 따른다)'
);
select ok(has_table_privilege('authenticated', 'public.notice_cards', 'select'), 'authenticated도 읽을 수 있다');

insert into public.notice_house_types (notice_id, house_type_name, deposit, monthly_rent) values
  ('21111111-1111-1111-1111-111111111111', '84B', 120000000, 200000);
select is((select price_pairs from public.notice_cards where id = '21111111-1111-1111-1111-111111111111'), '[[52352000, 310000], [120000000, 200000]]'::jsonb, '방별 금액 짝: 보증금도 월세도 더 비싼 방은 뺀다');

select * from finish();
rollback;
