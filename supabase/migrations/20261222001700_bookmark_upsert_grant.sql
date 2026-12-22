-- 앱의 관심 담기는 upsert(on conflict do update)라 UPDATE 권한도 있어야 실행된다. 남의 행은 그대로 RLS가 막는다 (UPDATE 정책 없음).
grant update on public.bookmarks to authenticated;
