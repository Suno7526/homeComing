-- SH 공고문의 단지별 금액을 읽을 수 있게 됐다.
-- "가장 낮은·높은 조건"만 저장한 SH 공고를 한 번 더 읽게 한다. 저장된 금액은 새로 읽을 때까지 그대로 보인다.
delete from public.ingest_amount_attempts a
using public.notices n
where n.id = a.notice_id
  and a.ok
  and n.source = 'sh'
  and exists (select 1 from public.notice_pdf_amounts p where p.notice_id = n.id and p.house_type_name = '가장 낮은 조건');
