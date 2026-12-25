begin;
select plan(16);

select has_function('public', 'ingest_set_eligibility', array['jsonb'], 'ingest_set_eligibility 함수가 있다');
select ok(not has_function_privilege('anon', 'public.ingest_set_eligibility(jsonb)', 'execute'), 'anon은 자격 저장을 부를 수 없다');
select ok(not has_function_privilege('anon', 'public.ingest_gh_pdf_candidates(integer)', 'execute'), 'anon은 PDF 후보를 부를 수 없다');
select ok(not has_table_privilege('anon', 'public.ingest_pdf_attempts', 'select'), 'PDF 시도 기록은 공개하지 않는다');

select public.ingest_upsert_notice(jsonb_build_object(
  'source', 'gh', 'source_notice_id', 'sr7150-999', 'agency_name', '경기주택도시공사', 'title', '테스트 행복주택 입주자 모집공고',
  'category', 'rent', 'house_type', '행복주택', 'announce_date', '2099-01-01', 'schedule_kind', 'tbd', 'is_correction', false, 'early_close_possible', false,
  'providers', jsonb_build_array('gh_list', 'gh_detail'), 'content_hash', 'e1',
  'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'rounds', '[]'::jsonb,
  'files', jsonb_build_array(
    jsonb_build_object('kind', 'pdf', 'name', '평면도.pdf', 'url', 'https://apply-cdn.gh.or.kr/x/1'),
    jsonb_build_object('kind', 'pdf', 'name', '입주자 모집공고문.pdf', 'url', 'https://apply-cdn.gh.or.kr/x/2'))));

select is(
  public.ingest_set_eligibility(jsonb_build_object('source', 'gh', 'source_notice_id', 'sr7150-999', 'rows', jsonb_build_array(
    jsonb_build_object('target_group', 'youth', 'age_min', 19, 'age_max', 39, 'income_limit_pct', 100, 'income_basis', 'urban_worker', 'income_small_plus', true,
                       'source', 'law', 'source_ref', '별표 5', 'parse_confidence', 0.7),
    jsonb_build_object('target_group', 'newlywed', 'marriage_years_max', 7, 'income_dual_plus', 20, 'income_birth_plus', true, 'source', 'law', 'parse_confidence', 0.7)))),
  'set', '유형 기준을 계층별로 저장한다');
select is((select count(*)::int from public.notice_eligibility e join public.notices n on n.id = e.notice_id where n.source_notice_id = 'sr7150-999'),
  2, '계층마다 한 줄');
select is((select e.income_small_plus from public.notice_eligibility e join public.notices n on n.id = e.notice_id where n.source_notice_id = 'sr7150-999' and e.target_group = 'youth'),
  true, '1·2인 소득 가산을 저장한다');
select is((select array[e.income_dual_plus::text, e.income_birth_plus::text] from public.notice_eligibility e join public.notices n on n.id = e.notice_id where n.source_notice_id = 'sr7150-999' and e.target_group = 'newlywed'),
  array['20', 'true'], '맞벌이·출생 자녀 가산을 저장한다');

select is((select file_url from public.ingest_gh_pdf_candidates(20) where source_notice_id = 'sr7150-999'),
  'https://apply-cdn.gh.or.kr/x/2', '평면도가 아닌 공고문 PDF가 후보');

select is(
  public.ingest_set_eligibility(jsonb_build_object('source', 'gh', 'source_notice_id', 'sr7150-999',
    'pdf_url', 'https://apply-cdn.gh.or.kr/x/2', 'pdf_ok', true, 'rows', jsonb_build_array(
    jsonb_build_object('target_group', 'youth', 'age_min', 19, 'age_max', 39, 'income_limit_pct', 100, 'source', 'pdf', 'parse_confidence', 0.9)))),
  'set', 'PDF에서 읽은 값을 저장한다');

select is(
  public.ingest_set_eligibility(jsonb_build_object('source', 'gh', 'source_notice_id', 'sr7150-999', 'rows', jsonb_build_array(
    jsonb_build_object('target_group', 'general', 'source', 'law', 'parse_confidence', 0.5)))),
  'kept_pdf', '유형 기준이 PDF 값을 덮지 않는다');

select is(
  public.ingest_set_eligibility(jsonb_build_object('source', 'gh', 'source_notice_id', 'sr7150-999', 'only_if_empty', true, 'rows', jsonb_build_array(
    jsonb_build_object('target_group', 'general', 'source', 'law', 'parse_confidence', 0.5)))),
  'kept', 'only_if_empty: 이미 있으면 두기');

select ok(not exists (select 1 from public.ingest_gh_pdf_candidates(20) where source_notice_id = 'sr7150-999'), 'PDF로 읽은 공고는 다시 후보가 아니다');

select is(public.ingest_set_eligibility(jsonb_build_object('source', 'gh', 'source_notice_id', 'nope', 'rows', '[]'::jsonb)),
  'missing', '없는 공고');

select is((select schedule from cron.job where jobname = 'ingest-gh-pdf'), '40 * * * *', 'PDF 추출은 매시 40분');
select ok(not has_function_privilege('anon', 'private.trigger_ingest_pdf()', 'execute'), 'anon은 PDF 트리거를 부를 수 없다');

select * from finish();
rollback;
