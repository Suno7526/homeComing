-- 앱 목록·상세가 읽는 공고 요약 뷰 (M5b).
-- 금액은 최소~최대 범위: 최소는 공고 값과 주택형 값 중 작은 것, 최대는 주택형 값 중 큰 것 (주택형 금액이 없으면 null → 앱은 최소만 보여 준다).
-- 접수 일정은 접수(subscription) 회차들의 가장 이른 시작 ~ 가장 늦은 마감.
-- 정정 공고가 있는 원공고(previous_notice_id로 참조되는 공고)는 뺀다.
-- security_invoker: 원 테이블의 RLS(공고는 모두 공개 읽기)를 그대로 따른다.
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
  r.ends_at as subscription_ends_at
from public.notices n
left join lateral (
  select
    min(t.deposit) as deposit_min, max(t.deposit) as deposit_max,
    min(t.monthly_rent) as rent_min, max(t.monthly_rent) as rent_max,
    min(t.sale_price) as sale_min, max(t.sale_price) as sale_max
  from public.notice_house_types t
  where t.notice_id = n.id
) h on true
left join lateral (
  select min(x.starts_at) as starts_at, max(x.ends_at) as ends_at
  from public.notice_rounds x
  where x.notice_id = n.id and x.kind = 'subscription'
) r on true
where not exists (select 1 from public.notices c where c.previous_notice_id = n.id);

comment on view public.notice_cards is '앱 목록·상세용 공고 요약 (금액 범위, 접수 기간). 정정된 원공고 제외';

grant select on public.notice_cards to anon, authenticated;

create index if not exists notices_previous_notice_idx on public.notices (previous_notice_id) where previous_notice_id is not null;
create index if not exists notice_rounds_notice_kind_idx on public.notice_rounds (notice_id, kind);
