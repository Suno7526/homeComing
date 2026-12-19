begin;
select plan(4);

select has_function('public', 'ingest_gh_detailed_ids', 'ingest_gh_detailed_ids 함수가 있다');
select ok(not has_function_privilege('anon', 'public.ingest_gh_detailed_ids()', 'execute'), 'anon은 부를 수 없다');

select is(
  public.ingest_upsert_notice(jsonb_build_object(
    'source', 'gh', 'source_notice_id', 'sr7150-T1', 'agency_name', '경기주택도시공사', 'title', 'GH 테스트',
    'category', 'rent', 'schedule_kind', 'tbd', 'is_correction', false, 'early_close_possible', false,
    'providers', jsonb_build_array('gh_list', 'gh_detail'), 'content_hash', 'h1',
    'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'rounds', '[]'::jsonb, 'files', '[]'::jsonb)),
  'inserted', 'GH 공고를 저장한다');
select ok('sr7150-T1' = any(public.ingest_gh_detailed_ids()), '상세까지 받은 GH 공고가 목록에 있다');

select * from finish();
rollback;
