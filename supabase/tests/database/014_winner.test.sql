begin;
select plan(8);

select ok(not has_function_privilege('anon', 'public.ingest_save_winner_at(uuid, timestamptz)', 'execute'), 'anon은 발표일 저장을 부를 수 없다');
select ok(not has_table_privilege('anon', 'public.ingest_winner_attempts', 'select'), '시도 기록은 공개하지 않는다');

select public.ingest_upsert_notice(jsonb_build_object(
  'source', 'elyes', 'source_notice_id', 't-1', 'agency_name', '롯데', 'title', '테스트 재임대 모집공고',
  'category', 'rent', 'announce_date', '2099-01-01', 'schedule_kind', 'fixed', 'is_correction', false, 'early_close_possible', false,
  'providers', jsonb_build_array('elyes'), 'content_hash', 'w1', 'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'files', '[]'::jsonb,
  'rounds', jsonb_build_array(jsonb_build_object('kind', 'subscription', 'starts_at', '2099-01-05T09:00:00+09:00', 'ends_at', '2099-01-07T12:00:00+09:00', 'sort_order', 0))));

select public.ingest_upsert_notice(jsonb_build_object(
  'source', 'elyes', 'source_notice_id', 't-2', 'agency_name', '롯데', 'title', '테스트 2 재임대 모집공고',
  'category', 'rent', 'announce_date', '2099-01-01', 'schedule_kind', 'fixed', 'is_correction', false, 'early_close_possible', false,
  'providers', jsonb_build_array('elyes'), 'content_hash', 'w2', 'units', '[]'::jsonb, 'house_types', '[]'::jsonb, 'files', '[]'::jsonb,
  'rounds', jsonb_build_array(jsonb_build_object('kind', 'subscription', 'starts_at', '2099-01-05T00:00:00+09:00', 'ends_at', '2099-01-07T23:59:59+09:00', 'sort_order', 0))));

select is(public.ingest_set_pdf_winner('{"source":"elyes","source_notice_id":"t-1","file_url":"x","ok":true,"winner_at":"2099-01-01T17:00:00+09:00"}'),
  'marked', '접수 마감일보다 앞선 발표일은 저장하지 않는다');
select is((select count(*)::int from public.notice_pdf_schedule s join public.notices n on n.id = s.notice_id where n.source_notice_id = 't-1'), 0, '잘못된 날짜는 남지 않는다');
select is(public.ingest_set_pdf_winner('{"source":"elyes","source_notice_id":"t-1","file_url":"x","ok":true,"winner_at":"2099-01-07T14:00:00+09:00"}'),
  'set', '마감 당일 발표는 저장한다');
select is(public.ingest_set_elyes_ocr('{"source_notice_id":"t-1","url":"x","ok":true,"starts_at":"2099-01-05T09:00:00+09:00","ends_at":"2099-01-07T12:00:00+09:00","winner_at":"2099-01-08T10:00:00+09:00"}'),
  'set', '엘리스 OCR이 발표일을 저장한다');
select is((select s.winner_at from public.notice_pdf_schedule s join public.notices n on n.id = s.notice_id where n.source_notice_id = 't-1'),
  '2099-01-08T10:00:00+09:00'::timestamptz, 'OCR 발표일로 바뀐다');

select public.ingest_set_elyes_ocr('{"source_notice_id":"t-2","url":"x","ok":true,"starts_at":"2099-01-05T09:00:00+09:00","ends_at":"2099-01-07T18:00:00+09:00"}');
select is((select r.ends_at from public.notice_rounds r join public.notices n on n.id = r.notice_id where n.source_notice_id = 't-2'),
  '2099-01-07T18:00:00+09:00'::timestamptz, '날짜만 알던 마감에 이미지의 시각을 채운다');

select * from finish();
rollback;
