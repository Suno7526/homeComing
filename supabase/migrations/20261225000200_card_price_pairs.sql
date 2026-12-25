-- 카드에 방별 (보증금, 월세) 짝을 더한다: [[보증금, 월세], …], 둘 다 더 싼 방이 있는 짝은 뺀다.
-- 보증금 최저와 월세 최저는 서로 다른 방의 값일 수 있어(전환형) 따로 견주면 "예산 안"이 틀린다. 짝을 모르면 null.
create or replace view public.notice_cards with (security_invoker = true) as
 SELECT n.id,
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
    COALESCE(n.supply_count_total, ( SELECT ps.supply_count
           FROM public.notice_pdf_supply ps
          WHERE ps.notice_id = n.id)) AS supply_count_total,
    n.is_correction,
    n.detail_url,
    n.first_seen_at,
    COALESCE(LEAST(n.price_deposit_min, h.deposit_min), pa.deposit_min, w.deposit_min) AS deposit_min,
    COALESCE(h.deposit_max, pa.deposit_max, w.deposit_max) AS deposit_max,
    COALESCE(LEAST(n.price_rent_min, h.rent_min), pa.rent_min, w.rent_min) AS rent_min,
    COALESCE(h.rent_max, pa.rent_max, w.rent_max) AS rent_max,
    COALESCE(LEAST(n.price_sale_min, h.sale_min), w.sale_min) AS sale_min,
    COALESCE(h.sale_max, w.sale_max) AS sale_max,
    r.starts_at AS subscription_starts_at,
    r.ends_at AS subscription_ends_at,
    COALESCE(h.area_min, pa.area_min, w.area_min) AS area_min,
    COALESCE(h.area_max, pa.area_max, w.area_max) AS area_max,
    COALESCE(u.areas, n.region_areas, ( SELECT fa.areas
           FROM public.notice_file_areas fa
          WHERE fa.notice_id = n.id AND cardinality(fa.areas) > 0)) AS region_areas,
    COALESCE(( SELECT jsonb_agg(jsonb_build_array(p.deposit, p.monthly_rent) ORDER BY p.deposit)
           FROM ( SELECT DISTINCT a.deposit, a.monthly_rent FROM public.notice_house_types a
                  WHERE a.notice_id = n.id AND a.deposit IS NOT NULL AND a.monthly_rent IS NOT NULL
                    AND NOT (EXISTS ( SELECT 1 FROM public.notice_house_types b
                      WHERE b.notice_id = n.id AND b.deposit <= a.deposit AND b.monthly_rent <= a.monthly_rent
                        AND (b.deposit < a.deposit OR b.monthly_rent < a.monthly_rent)))) p),
      ( SELECT jsonb_agg(jsonb_build_array(p.deposit, p.monthly_rent) ORDER BY p.deposit)
           FROM ( SELECT DISTINCT a.deposit, a.monthly_rent FROM public.notice_pdf_amounts a
                  WHERE a.notice_id = n.id AND a.deposit IS NOT NULL AND a.monthly_rent IS NOT NULL
                    AND NOT (EXISTS ( SELECT 1 FROM public.notice_pdf_amounts b
                      WHERE b.notice_id = n.id AND b.deposit <= a.deposit AND b.monthly_rent <= a.monthly_rent
                        AND (b.deposit < a.deposit OR b.monthly_rent < a.monthly_rent)))) p),
      ( SELECT jsonb_agg(jsonb_build_array(p.deposit, p.monthly_rent) ORDER BY p.deposit)
           FROM ( SELECT DISTINCT a.deposit, a.monthly_rent FROM public.notice_web_amounts a
                  WHERE a.notice_id = n.id AND a.deposit IS NOT NULL AND a.monthly_rent IS NOT NULL
                    AND NOT (EXISTS ( SELECT 1 FROM public.notice_web_amounts b
                      WHERE b.notice_id = n.id AND b.deposit <= a.deposit AND b.monthly_rent <= a.monthly_rent
                        AND (b.deposit < a.deposit OR b.monthly_rent < a.monthly_rent)))) p)) AS price_pairs
   FROM public.notices n
     LEFT JOIN LATERAL ( SELECT min(t.deposit) AS deposit_min,
            max(t.deposit) AS deposit_max,
            min(t.monthly_rent) AS rent_min,
            max(t.monthly_rent) AS rent_max,
            min(t.sale_price) AS sale_min,
            max(t.sale_price) AS sale_max,
            min(t.exclusive_area) AS area_min,
            max(t.exclusive_area) AS area_max
           FROM public.notice_house_types t
          WHERE t.notice_id = n.id) h ON true
     LEFT JOIN LATERAL ( SELECT min(a.deposit) AS deposit_min,
            max(a.deposit) AS deposit_max,
            min(a.monthly_rent) AS rent_min,
            max(a.monthly_rent) AS rent_max,
            min(a.exclusive_area) AS area_min,
            max(a.exclusive_area) AS area_max
           FROM public.notice_pdf_amounts a
          WHERE a.notice_id = n.id) pa ON true
     LEFT JOIN LATERAL ( SELECT min(m.deposit) AS deposit_min,
            max(m.deposit) AS deposit_max,
            min(m.monthly_rent) AS rent_min,
            max(m.monthly_rent) AS rent_max,
            min(m.sale_price) AS sale_min,
            max(m.sale_price) AS sale_max,
            min(m.exclusive_area) AS area_min,
            max(m.exclusive_area) AS area_max
           FROM public.notice_web_amounts m
          WHERE m.notice_id = n.id) w ON true
     LEFT JOIN LATERAL ( SELECT min(x.starts_at) AS starts_at,
            max(x.ends_at) AS ends_at
           FROM public.notice_rounds x
          WHERE x.notice_id = n.id AND x.kind = 'subscription'::public.round_kind) r ON true
     LEFT JOIN LATERAL ( SELECT array_agg(DISTINCT x.region_sigungu ORDER BY x.region_sigungu) AS areas
           FROM public.notice_units x
          WHERE x.notice_id = n.id AND x.region_sigungu IS NOT NULL AND NULLIF(btrim(x.complex_name), ''::text) IS NOT NULL) u ON true
  WHERE NOT (EXISTS ( SELECT 1
           FROM public.notices c
          WHERE c.previous_notice_id = n.id));
