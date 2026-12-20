-- "관심 없어요" 되돌리기 (M9 후속): 이용자가 숨긴 공고를 다시 보이게 하면 그 공고의 dismiss 기록도 지운다.
-- 그래야 되돌린 뒤에도 감점(-3)이 남지 않는다. 지울 수 있는 것은 본인의 dismiss 기록뿐 (다른 활동 기록은 그대로 추가·조회만).
create policy "own dismiss delete" on public.user_events for delete to authenticated
  using ((select auth.uid()) = user_id and type = 'dismiss');
