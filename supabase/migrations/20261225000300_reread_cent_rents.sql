-- 월세를 소수 둘째 자리(79.95만 원)까지 적은 공고문을 읽을 수 있게 됐다.
-- 읽었지만 금액을 하나도 못 얻은 청년안심주택 공고만 한 번 더 읽는다.
delete from public.ingest_amount_attempts a
using public.notices n
where n.id = a.notice_id
  and a.ok
  and n.source = 'seoul_youth'
  and n.price_deposit_min is null
  and n.price_rent_min is null
  and not exists (select 1 from public.notice_house_types h where h.notice_id = n.id and (h.deposit is not null or h.monthly_rent is not null))
  and not exists (select 1 from public.notice_pdf_amounts p where p.notice_id = n.id);
