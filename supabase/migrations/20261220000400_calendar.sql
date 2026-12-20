-- M8 일정 캘린더: 회차 + 공고 이름. 정정되어 대체된 원공고의 회차는 뺀다 (notice_cards와 같은 기준).
-- 본인 권한으로 읽는다 (security_invoker): 공고·회차는 누구나 읽을 수 있다.
create or replace view public.calendar_rounds
with (security_invoker = true) as
select
  r.notice_id,
  n.title,
  n.source,
  n.agency_name,
  r.kind,
  r.label,
  r.starts_at,
  r.ends_at
from public.notice_rounds r
join public.notices n on n.id = r.notice_id
where r.starts_at is not null
  and not exists (select 1 from public.notices c where c.previous_notice_id = n.id);

-- 달 단위 조회 (starts_at 범위 / 마감일 범위)
create index if not exists notice_rounds_starts_idx on public.notice_rounds (starts_at);
create index if not exists notice_rounds_ends_idx on public.notice_rounds (ends_at) where ends_at is not null;
