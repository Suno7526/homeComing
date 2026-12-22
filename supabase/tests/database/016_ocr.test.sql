begin;
select plan(12);

select ok(not has_function_privilege('anon', 'public.ingest_set_sh_ocr(jsonb)', 'execute'), 'anon은 SH OCR을 저장할 수 없다');
select ok(not has_function_privilege('anon', 'public.ingest_set_table_ocr(jsonb)', 'execute'), 'anon은 표 OCR을 저장할 수 없다');
select is((select count(*) from pg_policies where tablename = 'ingest_ocr_attempts'), 0::bigint, '시도 기록은 공개하지 않는다');

select public.ingest_upsert_notice(jsonb_build_object(
  'source', 'sh', 'source_notice_id', 'zz-sh', 'agency_name', '테스트공사', 'title', '테스트 장기전세 모집공고', 'category', 'rent',
  'announce_date', '2099-01-01', 'schedule_kind', 'fixed', 'providers', jsonb_build_array('sh_list'), 'content_hash', 's1',
  'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'rounds', '[]'::jsonb,
  'files', jsonb_build_array(
    jsonb_build_object('kind', 'pdf', 'name', '가. 모집공고 유의사항.pdf', 'url', 'https://www.i-sh.co.kr/main/com/util/htmlConverter.do?file_seq=2'),
    jsonb_build_object('kind', 'pdf', 'name', '모집공고문.pdf', 'url', 'https://www.i-sh.co.kr/main/com/util/htmlConverter.do?file_seq=1'))));
select public.ingest_set_eligibility('{"source":"sh","source_notice_id":"zz-sh","rows":[{"target_group":"newlywed","source":"text"}]}');

select is((select file_url from public.ingest_sh_ocr_candidates(10) where source_notice_id = 'zz-sh'),
  'https://www.i-sh.co.kr/main/com/util/htmlConverter.do?file_seq=1', '유의사항이 아닌 공고문을 고른다');
select is(public.ingest_set_sh_ocr('{"source_notice_id":"zz-sh","file_url":"https://www.i-sh.co.kr/main/com/util/htmlConverter.do?file_seq=1","ok":true,"rows":[{"name":"전세금","area":59.5,"deposit":483600000}],"areas":["강서구","강동구"],"income_limit_pct":150}'), 'set', '저장한다');
select is((select count(*) from public.ingest_sh_ocr_candidates(10) where source_notice_id = 'zz-sh'), 0::bigint, '읽은 공고는 다시 읽지 않는다');
select is((select deposit_min from public.notice_cards where title = '테스트 장기전세 모집공고'), 483600000::bigint, '카드에 전세금이 보인다');
select is((select cardinality(region_areas) from public.notice_cards where title = '테스트 장기전세 모집공고'), 2, '카드에 자치구가 보인다');
select public.ingest_set_eligibility('{"source":"sh","source_notice_id":"zz-sh","rows":[{"target_group":"newlywed","source":"text"}]}');
select is((select income_limit_pct::integer from public.notice_eligibility e join public.notices n on n.id = e.notice_id where n.source_notice_id = 'zz-sh'), 150, '다음 수집이 소득 기준을 지우지 않는다');

select public.ingest_upsert_notice(jsonb_build_object(
  'source', 'seoul_youth', 'source_notice_id', 'zz-so', 'agency_name', '테스트', 'title', '테스트 청년안심주택', 'category', 'rent',
  'announce_date', '2099-01-01', 'schedule_kind', 'fixed', 'providers', jsonb_build_array('soco'), 'content_hash', 's1',
  'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'rounds', '[]'::jsonb, 'files', '[]'::jsonb));
select public.ingest_set_pdf_amounts('{"source":"seoul_youth","source_notice_id":"zz-so","file_url":"https://soco.seoul.go.kr/a","ok":true,"rows":[]}');
select is((select count(*) from public.ingest_table_ocr_candidates(10) where source_notice_id = 'zz-so'), 1::bigint, '글자로 못 읽은 공고만 표 OCR 대상이다');
select is(public.ingest_set_table_ocr('{"source":"seoul_youth","source_notice_id":"zz-so","file_url":"https://soco.seoul.go.kr/a","ok":true,"rows":[{"name":"26","deposit":62000000,"rent":442200}]}'), 'set', '표 OCR 금액을 저장한다');
select is((select count(*) from public.ingest_table_ocr_candidates(10) where source_notice_id = 'zz-so'), 0::bigint, '읽은 뒤에는 대상에서 빠진다');

select * from finish();
rollback;
