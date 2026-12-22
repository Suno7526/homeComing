-- 이미 저장된 매입임대 공고의 공급 시군구: 마이홈은 줄마다 시군구를 주는데 houseSn이 모두 0이라 단지가 하나로 덮였다 (myhome.ts에서 고침).
-- 상세까지 저장된 공고는 다음 수집이 건너뛰므로 원본(raw.myhome)에서 한 번 채운다. 비어 있는 공고만 바꾼다.
with a as (
  select n.id, array_agg(distinct btrim(e->>'signguNm')) as areas
  from public.notices n
  cross join lateral jsonb_array_elements(case when jsonb_typeof(n.raw->'myhome') = 'array' then n.raw->'myhome' else '[]'::jsonb end) e
  where n.region_sigungu is null and n.region_areas is null and btrim(coalesce(e->>'signguNm', '')) <> ''
  group by n.id
)
update public.notices n
set region_areas = case when cardinality(a.areas) > 1 then a.areas end,
    region_sigungu = case when cardinality(a.areas) = 1 then a.areas[1] end
from a
where a.id = n.id
  -- 시군구가 하나뿐이면 이름 없는 줄이 섞여 있을 수 있다. 모든 줄이 같은 시군구일 때만
  and (cardinality(a.areas) > 1 or not exists (
    select 1 from jsonb_array_elements(n.raw->'myhome') x where btrim(coalesce(x->>'signguNm', '')) = ''));
