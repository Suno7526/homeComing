begin;
select plan(10);

select ok(not has_function_privilege('anon', 'public.ingest_set_myhome_amounts(jsonb)', 'execute'), 'anon은 마이홈 금액을 저장할 수 없다');
select ok(not has_function_privilege('anon', 'public.ingest_myhome_amount_candidates(integer)', 'execute'), 'anon은 대상을 볼 수 없다');

create function pg_temp.up(p_hash text) returns text language sql as $$
  select public.ingest_upsert_notice(jsonb_build_object(
    'source', 'lh', 'source_notice_id', 'zz-mh', 'agency_name', '테스트', 'title', '테스트 마이홈 금액', 'category', 'rent',
    'announce_date', '2099-01-01', 'schedule_kind', 'fixed', 'providers', jsonb_build_array('lh_list'), 'content_hash', p_hash,
    'raw', '{"myhome":[{"pblancId":"999999","houseSn":"1","hsmpNm":"가단지","pcUrl":"https://www.myhome.go.kr/hws/portal/sch/selectRsdtRcritNtcDetailView.do?pblancId=999999&houseSn=1"}]}'::jsonb,
    'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'files', '[]'::jsonb,
    'rounds', '[{"kind":"subscription","starts_at":"2000-01-01T00:00:00Z","ends_at":"2099-01-10T00:00:00Z","sort_order":0}]'::jsonb))::text;
$$;
create function pg_temp.waiting() returns bigint language sql as $$
  select count(*) from public.notices n join public.ingest_myhome_attempts a on a.notice_id = n.id
  where n.source_notice_id = 'zz-mh' and a.ok and a.content_hash is distinct from n.content_hash;
$$;
select pg_temp.up('h1');

select is(public.ingest_set_myhome_amounts('{"source":"lh","source_notice_id":"zz-mh","ok":false}'), 'marked', '받기 전에 시도를 적는다');
select is(public.ingest_set_myhome_amounts('{"source":"lh","source_notice_id":"zz-mh","ok":true,"rows":[
  {"house_sn":1,"name":"46A","area":46.79,"deposit":199600000,"rent":798400,"sale":null,"households":30},
  {"house_sn":1,"name":"55A","area":55.98,"deposit":241200000,"rent":964800,"sale":null,"households":209}]}'), 'set', '금액을 저장한다');
select is((select complex_name from public.notice_web_amounts m join public.notices n on n.id = m.notice_id where n.source_notice_id = 'zz-mh' limit 1), '가단지', '단지 이름을 붙인다');
select is((select deposit_max from public.notice_cards where title = '테스트 마이홈 금액'), 241200000::bigint, '카드에 최고 보증금이 보인다');
select is((select area_min from public.notice_cards where title = '테스트 마이홈 금액')::numeric, 46.79, '카드에 면적이 보인다');
select is(pg_temp.waiting(), 0::bigint, '읽은 공고는 다시 읽지 않는다');
select pg_temp.up('h2');
select is(pg_temp.waiting(), 1::bigint, '공고 내용이 바뀌면 다시 읽는다');
select is(public.ingest_set_myhome_amounts('{"source":"lh","source_notice_id":"zz-none","ok":true}'), 'missing', '없는 공고');

select * from finish();
rollback;
