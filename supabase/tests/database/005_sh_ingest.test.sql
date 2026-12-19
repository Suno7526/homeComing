begin;
select plan(5);

select has_function('public', 'ingest_sh_detailed_ids', 'ingest_sh_detailed_ids 함수가 있다');
select ok(not has_function_privilege('anon', 'public.ingest_sh_detailed_ids()', 'execute'), 'anon은 부를 수 없다');

select is(
  public.ingest_upsert_notice(jsonb_build_object(
    'source', 'sh', 'source_notice_id', '900001', 'agency_name', '서울주택도시개발공사', 'title', 'SH 테스트',
    'category', 'rent', 'schedule_kind', 'tbd', 'is_correction', false, 'early_close_possible', false,
    'providers', jsonb_build_array('sh_list', 'sh_detail'), 'content_hash', 'h1',
    'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'rounds', '[]'::jsonb, 'files', '[]'::jsonb)),
  'inserted', 'SH 공고를 저장한다');
select ok('900001' = any(public.ingest_sh_detailed_ids()), '상세까지 받은 SH 공고가 목록에 있다');

select is(
  public.ingest_upsert_notice(jsonb_build_object(
    'source', 'sh', 'source_notice_id', '900001', 'agency_name', '서울주택도시개발공사', 'title', 'SH 테스트',
    'category', 'rent', 'schedule_kind', 'tbd', 'is_correction', false, 'early_close_possible', false,
    'providers', jsonb_build_array('sh_list'), 'content_hash', 'h2',
    'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'rounds', '[]'::jsonb, 'files', '[]'::jsonb)),
  'skipped_less_complete', '목록만 받은 내용이 상세까지 받은 공고를 덮지 않는다');

select * from finish();
rollback;
