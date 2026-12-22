-- 역할별 권한을 직접 적는다.
-- 새 Supabase 프로젝트는 public 테이블 권한을 anon·authenticated·service_role에 자동으로 주지 않는다 (로컬은 모두 준다).
-- 운영에서 "permission denied for table notices"로 수집이 멈춰서, 로컬과 운영을 같은 최소 권한으로 맞춘다. 행은 그대로 RLS가 가른다.

-- 앱 (로그인 전·후): 필요한 것만
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on
  public.notices, public.notice_units, public.notice_house_types, public.notice_rounds, public.notice_files, public.notice_file_areas,
  public.notice_eligibility, public.notice_competition, public.notice_pdf_amounts, public.notice_pdf_schedule, public.notice_pdf_supply,
  public.notice_web_amounts, public.geo_points,
  public.notice_cards, public.notice_map_points, public.calendar_rounds
to anon, authenticated;

-- 내 것만 읽고 쓰는 표 (RLS: user_id = auth.uid())
grant select, insert, update, delete on public.user_profiles, public.push_subscriptions, public.push_tokens to authenticated;
grant select, insert, update on public.push_preferences to authenticated;
grant select, insert, delete on public.bookmarks, public.user_events to authenticated;
grant select on public.scheduled_pushes to authenticated;
grant usage on sequence public.user_events_id_seq to authenticated;

-- 서버 (수집·발송 함수)
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
-- 앞으로 만들 표도 서버는 쓸 수 있게. 앱에 보일 표는 그때마다 직접 grant 한다
alter default privileges for role postgres in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public grant usage, select on sequences to service_role;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
