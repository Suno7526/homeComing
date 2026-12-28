-- 엘리스 누리집 점검(2026-12-24 18:00 ~ 12-28 09:00) 동안 점검 안내 화면을 공고로 읽고 "읽었음"으로 적었다.
-- 그 기간의 기록 중 값을 하나도 얻지 못한 것만 지워 다시 읽게 한다. 공고·금액·일정은 건드리지 않는다.
delete from public.ingest_pdf_attempts a
using public.notices n
where n.id = a.notice_id
  and a.ok
  and n.source = 'elyes'
  and not n.providers @> array['elyes_ocr']
  and a.attempted_at >= '2026-12-24 18:00+09'
  and a.attempted_at < '2026-12-28 09:00+09';
