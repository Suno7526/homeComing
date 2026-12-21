-- 여러 단지 공고(LH 행복주택 n개 단지·미분양 매각 등)는 단지마다 시군구가 달라 공고의 region_sigungu가 비어 있다.
-- 단지 이름이 있는 단지들의 시군구를 region_areas로 함께 내보내, 목록 위치 표시("부천시", "구미시 외 2곳")와 선호 지역 비교에 쓴다.
-- 매입임대처럼 단지 이름 없는 한 줄(본부 주소일 수 있음)은 넣지 않는다. 나머지는 20261222000200과 같다 (칸은 맨 뒤에만 더한다).
create or replace view public.notice_cards
with (security_invoker = true) as
select n.id,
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
    COALESCE(LEAST(n.price_deposit_min, h.deposit_min), pa.deposit_min) AS deposit_min,
    COALESCE(h.deposit_max, pa.deposit_max) AS deposit_max,
    COALESCE(LEAST(n.price_rent_min, h.rent_min), pa.rent_min) AS rent_min,
    COALESCE(h.rent_max, pa.rent_max) AS rent_max,
    LEAST(n.price_sale_min, h.sale_min) AS sale_min,
    h.sale_max,
    r.starts_at AS subscription_starts_at,
    r.ends_at AS subscription_ends_at,
    COALESCE(h.area_min, pa.area_min) AS area_min,
    COALESCE(h.area_max, pa.area_max) AS area_max,
    u.areas AS region_areas
   FROM notices n
     LEFT JOIN LATERAL ( SELECT min(t.deposit) AS deposit_min,
            max(t.deposit) AS deposit_max,
            min(t.monthly_rent) AS rent_min,
            max(t.monthly_rent) AS rent_max,
            min(t.sale_price) AS sale_min,
            max(t.sale_price) AS sale_max,
            min(t.exclusive_area) AS area_min,
            max(t.exclusive_area) AS area_max
           FROM notice_house_types t
          WHERE t.notice_id = n.id) h ON true
     LEFT JOIN LATERAL ( SELECT min(a.deposit) AS deposit_min,
            max(a.deposit) AS deposit_max,
            min(a.monthly_rent) AS rent_min,
            max(a.monthly_rent) AS rent_max,
            min(a.exclusive_area) AS area_min,
            max(a.exclusive_area) AS area_max
           FROM notice_pdf_amounts a
          WHERE a.notice_id = n.id) pa ON true
     LEFT JOIN LATERAL ( SELECT min(x.starts_at) AS starts_at,
            max(x.ends_at) AS ends_at
           FROM notice_rounds x
          WHERE x.notice_id = n.id AND x.kind = 'subscription'::round_kind) r ON true
     LEFT JOIN LATERAL ( SELECT array_agg(DISTINCT x.region_sigungu ORDER BY x.region_sigungu) AS areas
           FROM notice_units x
          WHERE x.notice_id = n.id AND x.region_sigungu IS NOT NULL AND NULLIF(btrim(x.complex_name), '') IS NOT NULL) u ON true
  WHERE NOT (EXISTS ( SELECT 1
           FROM notices c
          WHERE c.previous_notice_id = n.id));
