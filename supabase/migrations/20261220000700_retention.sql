-- 보관 기간 (M10, 개인정보 처리방침 "활동 기록은 1년이 지나면 자동으로 지운다"와 맞춘다).
-- 행동 보정(M9)은 최근 180일만 읽으므로 1년 지난 기록은 쓰이지 않는다. 매일 03:40 KST(18:40 UTC)에 지운다.

create or replace function private.purge_old_user_events(p_keep interval default interval '1 year')
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  delete from public.user_events where created_at < now() - greatest(p_keep, interval '30 days');
  get diagnostics n = row_count;
  return n;
end;
$$;

comment on function private.purge_old_user_events(interval) is
  '보관 기간이 지난 user_events 삭제 (기본 1년, 최소 30일). pg_cron purge-old-user-events가 매일 부른다.';

revoke all on function private.purge_old_user_events(interval) from public, anon, authenticated;

select cron.schedule('purge-old-user-events', '40 18 * * *', $$select private.purge_old_user_events()$$);
