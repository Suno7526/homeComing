-- 추천(M6)이 쓰는 주택형 전용면적 범위(㎡)를 notice_cards 끝에 더한다. 나머지는 20261219000900과 같다.
create or replace view public.notice_cards
with (security_invoker = true) as
select
  n.id,
  n.source,
  n.agency_name,
  n.title,
  n.category,
  n.supply_type,
  n.house_type,
  n.region_sido,
  n.region_sigungu,
  n.schedule_kind,
  n.early_close_possible,
  n.announce_date,
  n.supply_count_total,
  n.is_correction,
  n.detail_url,
  n.first_seen_at,
  least(n.price_deposit_min, h.deposit_min) as deposit_min,
  h.deposit_max,
  least(n.price_rent_min, h.rent_min) as rent_min,
  h.rent_max,
  least(n.price_sale_min, h.sale_min) as sale_min,
  h.sale_max,
  r.starts_at as subscription_starts_at,
  r.ends_at as subscription_ends_at,
  h.area_min,
  h.area_max
from public.notices n
left join lateral (
  select
    min(t.deposit) as deposit_min, max(t.deposit) as deposit_max,
    min(t.monthly_rent) as rent_min, max(t.monthly_rent) as rent_max,
    min(t.sale_price) as sale_min, max(t.sale_price) as sale_max,
    min(t.exclusive_area) as area_min, max(t.exclusive_area) as area_max
  from public.notice_house_types t
  where t.notice_id = n.id
) h on true
left join lateral (
  select min(x.starts_at) as starts_at, max(x.ends_at) as ends_at
  from public.notice_rounds x
  where x.notice_id = n.id and x.kind = 'subscription'
) r on true
where not exists (select 1 from public.notices c where c.previous_notice_id = n.id);
