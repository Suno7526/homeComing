-- 지도 좌표 (M8): 좌표는 주소 문자열로 붙고, 누구나 읽지만 쓰기·대기열 함수는 service_role만 쓴다
begin;
select plan(8);

insert into public.notices (id, source, source_notice_id, agency_name, title, category, region_sido, region_sigungu) values
  ('51111111-1111-1111-1111-111111111111', 'lh', 'GEO-OLD', 'LH', '원공고', 'rent', '서울특별시', '중랑구'),
  ('53333333-3333-3333-3333-333333333333', 'lh', 'GEO-NOUNIT', 'LH', '단지 없는 공고', 'rent', '경기도', '수원시');
insert into public.notices (id, source, source_notice_id, agency_name, title, category, previous_notice_id, region_sido, region_sigungu) values
  ('52222222-2222-2222-2222-222222222222', 'lh', 'GEO-NEW', 'LH', '정정 공고', 'rent', '51111111-1111-1111-1111-111111111111', '서울특별시', '중랑구');
insert into public.notice_units (notice_id, source_unit_key, complex_name, address) values
  ('51111111-1111-1111-1111-111111111111', 'u1', '망우 A', '서울특별시 중랑구 망우로 266 (GEO 테스트)'),
  ('52222222-2222-2222-2222-222222222222', 'u1', '망우 A', '서울특별시 중랑구 망우로 266 (GEO 테스트)'),
  ('52222222-2222-2222-2222-222222222222', 'u2', '망우 B', '서울특별시 중랑구 GEO 일원');

select ok(
  (select count(*) = 2 from public.geo_pending_addresses(500) a where a like '%GEO%'),
  '좌표가 없는 주소는 대기열에 한 번씩 나온다'
);

select is(
  public.geo_save_points('[
    {"address":"서울특별시 중랑구 망우로 266 (GEO 테스트)","query":"서울특별시 중랑구 망우로 266","status":"ok","lat":37.6,"lng":127.09},
    {"address":"서울특별시 중랑구 GEO 일원","query":null,"status":"skipped","lat":null,"lng":null}
  ]'::jsonb),
  2,
  '저장한 개수를 돌려준다'
);

select ok(
  not exists (select 1 from public.geo_pending_addresses(500) a where a like '%GEO%'),
  '저장한 주소는 대기열에서 빠진다'
);

update public.geo_points set geocoded_at = now() - interval '31 days' where address like '%GEO%';
select is(
  (select array_agg(a) from public.geo_pending_addresses(500) a where a like '%GEO%'),
  array['서울특별시 중랑구 GEO 일원'],
  '30일이 지나면 못 찾은 주소만 다시 묻는다'
);

select throws_ok(
  $$insert into public.geo_points (address, status) values ('x', 'ok')$$,
  '23514',
  null,
  'ok인데 좌표가 없으면 거부'
);

set local role anon;
select is(
  (select string_agg(coalesce(complex_name, '-') || ':' || coalesce(lat::text, 'null'), ',' order by complex_name)
     from public.notice_map_points where notice_id in ('51111111-1111-1111-1111-111111111111', '52222222-2222-2222-2222-222222222222')),
  '망우 A:37.6,망우 B:null',
  '정정 공고의 단지만, 좌표가 없는 단지도 낸다'
);
select is(
  (select region_sigungu from public.notice_map_points where notice_id = '53333333-3333-3333-3333-333333333333'),
  '수원시',
  '단지가 없는 공고는 공고의 시군구로 한 줄'
);
select throws_ok(
  $$select * from public.geo_pending_addresses(10)$$,
  '42501',
  null,
  'anon은 대기열 함수를 못 부른다'
);
reset role;

select * from finish();
rollback;
