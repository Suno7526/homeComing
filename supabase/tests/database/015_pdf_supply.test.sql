begin;
select plan(9);

select ok(not has_function_privilege('anon', 'public.ingest_set_pdf_amounts(jsonb)', 'execute'), 'anon은 금액 저장을 부를 수 없다');
select ok(not has_function_privilege('anon', 'public.ingest_amount_pdf_candidates(integer)', 'execute'), 'anon은 대상 목록을 부를 수 없다');
select ok(not has_table_privilege('anon', 'public.notice_pdf_supply', 'insert') or
  (select count(*) from pg_policies where tablename = 'notice_pdf_supply' and cmd <> 'SELECT') = 0, '세대수는 읽기만 공개한다');

select public.ingest_upsert_notice(jsonb_build_object(
  'source', 'locorp', 'source_notice_id', 'zz-1', 'agency_name', '테스트공사', 'title', '테스트 예비입주자 모집공고',
  'category', 'rent', 'announce_date', '2099-01-01', 'schedule_kind', 'fixed', 'is_correction', false, 'early_close_possible', false,
  'providers', jsonb_build_array('locorp'), 'content_hash', 's1', 'units', '[]'::jsonb, 'house_types', '[]'::jsonb,
  'files', jsonb_build_array(
    jsonb_build_object('kind', 'pdf', 'name', '모집공고문.pdf', 'url', 'https://www.dcco.kr/a.pdf'),
    jsonb_build_object('kind', 'other', 'name', '주택목록.xlsx', 'url', 'https://www.dcco.kr/b.xlsx')),
  'rounds', jsonb_build_array(jsonb_build_object('kind', 'subscription', 'starts_at', '2099-01-05T09:00:00+09:00', 'ends_at', '2099-01-07T18:00:00+09:00', 'sort_order', 0))));

select is((select list_url from public.ingest_amount_pdf_candidates(10) where source_notice_id = 'zz-1'), 'https://www.dcco.kr/b.xlsx', '주택목록 엑셀 주소도 준다');
select is(public.ingest_set_pdf_amounts('{"source":"locorp","source_notice_id":"zz-1","file_url":"x","ok":true,"rows":[{"name":"26A","area":26.1,"deposit":9564000,"rent":145000,"households":null}]}'), 'set', '금액만 있어도 저장한다');
select is(public.ingest_set_pdf_amounts('{"source":"locorp","source_notice_id":"zz-1","file_url":"x","ok":true,"rows":[],"supply_count":281}'), 'set', '세대수만 있어도 저장한다');
select is((select supply_count_total from public.notice_cards where title = '테스트 예비입주자 모집공고'), 281, '카드에 세대수가 보인다');
select is((select deposit_min from public.notice_cards where title = '테스트 예비입주자 모집공고'), 9564000::bigint, '세대수만 다시 저장해도 금액은 남는다');
select is(public.ingest_set_pdf_amounts('{"source":"locorp","source_notice_id":"zz-1","file_url":"x","ok":true,"rows":[],"supply_count":null}'), 'marked', '아무것도 못 읽으면 시도만 적는다');

select * from finish();
rollback;
