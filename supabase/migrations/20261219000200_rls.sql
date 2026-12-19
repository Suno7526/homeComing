-- M1: RLS 정책
-- 원칙: 공고 카탈로그는 누구나 읽기만, 사용자 데이터는 본인만, 서버 전용 테이블은 클라이언트 접근 없음.
-- 쓰기는 service_role(Edge Function)만 한다. service_role은 RLS를 우회한다.
-- auth.uid()는 (select auth.uid())로 감싸 행마다 재평가하지 않게 한다.

-- ───────── 공고 카탈로그: 읽기 전용 ─────────
alter table public.notices enable row level security;
alter table public.notice_units enable row level security;
alter table public.notice_house_types enable row level security;
alter table public.notice_rounds enable row level security;
alter table public.notice_files enable row level security;
alter table public.notice_eligibility enable row level security;

create policy "notices are public" on public.notices for select to anon, authenticated using (true);
create policy "notice_units are public" on public.notice_units for select to anon, authenticated using (true);
create policy "notice_house_types are public" on public.notice_house_types for select to anon, authenticated using (true);
create policy "notice_rounds are public" on public.notice_rounds for select to anon, authenticated using (true);
create policy "notice_files are public" on public.notice_files for select to anon, authenticated using (true);
create policy "notice_eligibility is public" on public.notice_eligibility for select to anon, authenticated using (true);

-- ───────── 서버 전용: 정책 없음 = 클라이언트 접근 불가 ─────────
alter table public.notice_schedule_changes enable row level security;

-- ───────── 사용자 데이터: 본인만 ─────────
alter table public.user_profiles enable row level security;
create policy "own profile select" on public.user_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own profile insert" on public.user_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own profile update" on public.user_profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own profile delete" on public.user_profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 이벤트는 추가·조회만 (수정 불가)
alter table public.user_events enable row level security;
create policy "own events select" on public.user_events for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own events insert" on public.user_events for insert to authenticated
  with check ((select auth.uid()) = user_id);

alter table public.bookmarks enable row level security;
create policy "own bookmarks select" on public.bookmarks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own bookmarks insert" on public.bookmarks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own bookmarks delete" on public.bookmarks for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ───────── 푸시 ─────────
alter table public.push_tokens enable row level security;
create policy "own tokens select" on public.push_tokens for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own tokens insert" on public.push_tokens for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own tokens update" on public.push_tokens for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own tokens delete" on public.push_tokens for delete to authenticated
  using ((select auth.uid()) = user_id);

alter table public.push_preferences enable row level security;
create policy "own prefs select" on public.push_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own prefs insert" on public.push_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own prefs update" on public.push_preferences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

alter table public.push_subscriptions enable row level security;
create policy "own subs select" on public.push_subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own subs insert" on public.push_subscriptions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own subs update" on public.push_subscriptions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own subs delete" on public.push_subscriptions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 예약 푸시는 서버가 쓰고, 본인은 읽기만
alter table public.scheduled_pushes enable row level security;
create policy "own scheduled select" on public.scheduled_pushes for select to authenticated
  using ((select auth.uid()) = user_id);

-- ───────── 내 정보 삭제 (앱 설정 화면) ─────────
-- 계정(auth.users) 삭제는 Edge Function(service_role)이 한다. 이 함수는 본인 데이터만 지운다.
create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from public.scheduled_pushes where user_id = uid;
  delete from public.push_subscriptions where user_id = uid;
  delete from public.push_preferences where user_id = uid;
  delete from public.push_tokens where user_id = uid;
  delete from public.bookmarks where user_id = uid;
  delete from public.user_events where user_id = uid;
  delete from public.user_profiles where user_id = uid;
end;
$$;

revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
