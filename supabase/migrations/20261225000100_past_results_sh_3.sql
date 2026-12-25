-- 미리내집은 세 가지다: 장기전세주택2(아파트), 신혼·신생아 매입임대Ⅱ(오피스텔·빌라), 공공한옥.
-- 경쟁률이 크게 달라(8차 장기전세주택2 46:1, 매입임대Ⅱ 7:1) 매입임대는 신혼Ⅱ 묶음으로, 자료가 없는 한옥은 묶지 않는다.
create or replace function public.past_program(p_supply_type text, p_house_type text, p_title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_supply_type ~ '^(국민|영구|통합공공)임대' then substring(p_supply_type from '^(?:국민|영구|통합공공)임대')
    when t ~ '공공한옥' then null
    when t ~ '미리내집|장기전세주택2' and t !~ '매입임대' then '미리내집'
    when t ~ '장기전세' then '장기전세'
    when t ~ '든든전세' then '든든전세'
    when t ~ '매입임대' then case
      when t ~ '기숙사' then '매입임대 기숙사형'
      when t ~ '장애인|자립|여성전용' then null
      when t ~ '다자녀' then '매입임대 다자녀'
      when t ~ '고령' then '매입임대 고령자'
      when t ~ '미리내집' or (t ~ '신혼' and t ~ 'Ⅱ|전세형') then '매입임대 신혼Ⅱ'
      when t ~ '신혼' then '매입임대 신혼Ⅰ'
      when t ~ '청년' then '매입임대 청년'
      when t ~ '일반|기존주택' then '매입임대 일반'
    end
    when t ~ '행복주택' then case when t ~ '신혼희망' then '행복주택 신혼희망' else '행복주택' end
  end
  from (select concat_ws(' ', p_supply_type, p_house_type, p_title) as t) x;
$$;

-- scripts/seed-past-results.mjs가 만든 파일. SH 게시판 접수 결과표의 숫자 (합계·경쟁률 검산 완료)

with r as (
  insert into public.past_rounds (source, round_key, title, program, sido, result_date, source_url)
  values ('sh', '288199', '2025년 1차 행복주택', '행복주택', '서울특별시', '2025-05-13', 'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/view.do?seq=288199')
  on conflict (source, round_key) do nothing
  returning id
)
insert into public.past_results (round_id, complex_name, sigungu, area, target, supply, requests, priority_supply, priority_requests)
select r.id, v.* from r cross join (values
  ('고덕온빛채', '강동구', 29, '청년', 90, 3076, 30, 2162),
  ('고덕온빛채', '강동구', 29, '고령자', 5, 38, 2, 34),
  ('고덕온빛채', '강동구', 36, '청년', 38, 3357, 10, 2450),
  ('고덕온빛채', '강동구', 36, '고령자', 35, 269, 12, 229),
  ('꿈의숲 롯데캐슬(미아4)', '강북구', 39, '신혼부부', 15, 269, 3, 216),
  ('어울채(서울리츠1호)', '광진구', 23, '청년', 28, 7294, 7, 5444),
  ('어울채(서울리츠1호)', '광진구', 39, '신혼부부', 30, 2001, 8, 1510),
  ('DMC에코자이(가재울6)', '서대문구', 39, '신혼부부', 12, 540, 3, 425),
  ('왕십리자이(하왕1-5)', '성동구', 38, '청년', 20, 5780, 5, 4449),
  ('힐스테이트서울숲리버(금호20)', '성동구', 38, '고령자', 24, 111, 5, 91),
  ('금호파크힐스이편한세상(금호15)', '성동구', 30, '고령자', 15, 55, 3, 50),
  ('꿈의숲아이파크(장위7)', '성북구', 39, '신혼부부', 26, 285, 8, 219),
  ('래미안베라힐즈(녹번1-2)', '은평구', 43, '신혼부부', 16, 474, 4, 379)
) v;

with r as (
  insert into public.past_rounds (source, round_key, title, program, sido, result_date, source_url)
  values ('sh', '299702-1', '2025년 제2-1차 미리내집(신혼·신생아 매입임대Ⅱ)', '매입임대 신혼Ⅱ', '서울특별시', '2026-01-26', 'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/view.do?seq=299702')
  on conflict (source, round_key) do nothing
  returning id
)
insert into public.past_results (round_id, complex_name, sigungu, area, target, supply, requests, priority_supply, priority_requests)
select r.id, v.* from r cross join (values
  ('세교예지안오피스텔', null, null::integer, '신혼부부', 40, 50, null::integer, null::integer),
  ('가산시빅오피스텔', null, null, '신혼부부', 209, 1012, null, null),
  ('이스타파크오피스텔', null, null, '신혼부부', 56, 518, null, null),
  ('한별#5', null, null, '신혼부부', 17, 369, null, null),
  ('한별#5', null, null, '신혼부부', 1, 103, null, null),
  ('융성그린빌1차', null, null, '신혼부부', 10, 272, null, null)
) v;

with r as (
  insert into public.past_rounds (source, round_key, title, program, sido, result_date, source_url)
  values ('sh', '299702-2', '2025년 제2-2차 미리내집(신혼·신생아 매입임대Ⅱ)', '매입임대 신혼Ⅱ', '서울특별시', '2026-01-26', 'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/view.do?seq=299702')
  on conflict (source, round_key) do nothing
  returning id
)
insert into public.past_results (round_id, complex_name, sigungu, area, target, supply, requests, priority_supply, priority_requests)
select r.id, v.* from r cross join (values
  (null::text, '구로구', null::integer, '신혼부부', 38, 751, null::integer, null::integer),
  (null, '도봉구', null, '신혼부부', 36, 254, null, null)
) v;
