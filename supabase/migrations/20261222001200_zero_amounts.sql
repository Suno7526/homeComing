-- 마이홈 API는 금액을 모를 때 0을 준다 (매입임대·집주인임대, 장기전세의 월세). 그대로 두면 앱에 "0원"으로 보인다.
-- 수집 코드(myhome.ts)는 0을 빈 값으로 읽게 고쳤고, 이미 저장된 값도 비운다. 원본은 notices.raw에 그대로 있다.
update public.notices set price_deposit_min = null where price_deposit_min = 0;
update public.notices set price_rent_min = null where price_rent_min = 0;
update public.notices set price_sale_min = null where price_sale_min = 0;
update public.notice_units set min_deposit = null where min_deposit = 0;
update public.notice_units set min_monthly_rent = null where min_monthly_rent = 0;
update public.notice_units set min_sale_price = null where min_sale_price = 0;
