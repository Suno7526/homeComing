-- M7: 예약 푸시 계산·재계산, 토큰 등록, 발송 대상 가져오기, 5분 cron.
-- 시점(KST): d3·d1 = 접수 시작 3일·1일 전 10:00, d0 = 접수 시작일 09:00, close_d1 = 마감 전날 10:00.
-- 모두 낮 시간이라 야간(21~08시) 차단에 걸리지 않는다. 즉시 알림(일정 변경)만 야간이면 다음 날 08:00으로 미룬다.
-- 재계산 근거: 구독 추가·변경·삭제, 기본 시점 변경, 접수 회차(notice_rounds kind=subscription) 일정 변경.

-- 일정 변경 알림은 여러 번 갈 수 있으므로 중복 방지에서 뺀다 (대기 중인 것은 하나만 둔다)
drop index public.scheduled_pushes_dedupe_idx;
create unique index scheduled_pushes_dedupe_idx
  on public.scheduled_pushes (user_id, notice_id, kind, round_id) nulls not distinct
  where status in ('pending', 'sent') and kind <> 'schedule_changed';
create unique index scheduled_pushes_changed_pending_idx
  on public.scheduled_pushes (user_id, notice_id) where status = 'pending' and kind = 'schedule_changed';

-- 발송: 토큰별 티켓 [{token, ticket}] (영수증 확인·무효 토큰 정리), 동시 실행 방지용 점유 시각
alter table public.scheduled_pushes add column tickets jsonb;
alter table public.scheduled_pushes add column claimed_at timestamptz;
create index scheduled_pushes_receipt_idx on public.scheduled_pushes (sent_at) where status = 'sent' and receipt_status is null;

create schema if not exists private;

-- KST 날짜 d의 hh:mi 시각
create or replace function private.kst_at(d date, t time)
returns timestamptz language sql immutable set search_path = '' as $$
  select ((d + t) at time zone 'Asia/Seoul')
$$;

-- 야간(21:00~08:00 KST)이면 다음 08:00으로
create or replace function private.push_daytime(ts timestamptz)
returns timestamptz language sql immutable set search_path = '' as $$
  select case
    when (ts at time zone 'Asia/Seoul')::time >= '21:00' then private.kst_at((ts at time zone 'Asia/Seoul')::date + 1, '08:00')
    when (ts at time zone 'Asia/Seoul')::time < '08:00' then private.kst_at((ts at time zone 'Asia/Seoul')::date, '08:00')
    else ts
  end
$$;

-- 한 사용자·한 공고의 시점 알림을 다시 만든다. 이미 보낸 종류는 다시 보내지 않는다
create or replace function private.recompute_pushes(p_user uuid, p_notice uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offsets public.push_offset[];
  v_starts timestamptz;
  v_ends timestamptz;
begin
  delete from public.scheduled_pushes
  where user_id = p_user and notice_id = p_notice and status = 'pending'
    and kind in ('d3', 'd1', 'd0', 'close_d1');

  select coalesce(s.offsets, p.default_offsets, '{d1,d0,close_d1}')
    into v_offsets
  from public.push_subscriptions s
  left join public.push_preferences p on p.user_id = s.user_id
  where s.user_id = p_user and s.notice_id = p_notice;
  if v_offsets is null then return; end if; -- 구독 없음

  select min(starts_at), max(ends_at) into v_starts, v_ends
  from public.notice_rounds where notice_id = p_notice and kind = 'subscription';

  insert into public.scheduled_pushes (user_id, notice_id, kind, send_at)
  select p_user, p_notice, t.kind, t.send_at
  from (
    values
      ('d3'::public.push_kind, private.kst_at((v_starts at time zone 'Asia/Seoul')::date - 3, '10:00')),
      ('d1'::public.push_kind, private.kst_at((v_starts at time zone 'Asia/Seoul')::date - 1, '10:00')),
      ('d0'::public.push_kind, private.kst_at((v_starts at time zone 'Asia/Seoul')::date, '09:00')),
      ('close_d1'::public.push_kind, private.kst_at((v_ends at time zone 'Asia/Seoul')::date - 1, '10:00'))
  ) as t(kind, send_at)
  where t.send_at is not null
    and t.send_at > p_now
    and t.kind::text = any (v_offsets::text[])
    -- 마감 전날 알림은 접수가 이미 시작된 뒤여야 의미가 있다 (하루짜리 접수는 d1·d0으로 충분)
    and not (t.kind = 'close_d1' and v_starts is not null and t.send_at < v_starts)
    and not exists (
      select 1 from public.scheduled_pushes x
      where x.user_id = p_user and x.notice_id = p_notice and x.kind = t.kind and x.status = 'sent'
    );
end;
$$;

-- 공고 하나의 모든 구독자를 다시 계산한다
create or replace function private.recompute_notice_pushes(p_notice uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select user_id from public.push_subscriptions where notice_id = p_notice loop
    perform private.recompute_pushes(r.user_id, p_notice);
  end loop;
end;
$$;

revoke all on function private.recompute_pushes(uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function private.recompute_notice_pushes(uuid) from public, anon, authenticated;

-- ───────── 트리거 ─────────

create or replace function private.on_push_subscription_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.scheduled_pushes where user_id = old.user_id and notice_id = old.notice_id and status = 'pending';
    return old;
  end if;
  perform private.recompute_pushes(new.user_id, new.notice_id);
  return new;
end;
$$;
create trigger push_subscriptions_recompute
  after insert or update of offsets or delete on public.push_subscriptions
  for each row execute function private.on_push_subscription_change();

create or replace function private.on_push_preferences_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select notice_id from public.push_subscriptions where user_id = new.user_id and offsets is null loop
    perform private.recompute_pushes(new.user_id, r.notice_id);
  end loop;
  return new;
end;
$$;
create trigger push_preferences_recompute
  after insert or update of default_offsets on public.push_preferences
  for each row execute function private.on_push_preferences_change();

-- 접수 회차 일정이 생기거나 바뀌면 다시 계산 (수집이 같은 값으로 다시 써도 바뀐 게 없으면 건너뛴다)
create or replace function private.on_subscription_round_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.kind = 'subscription' then perform private.recompute_notice_pushes(old.notice_id); end if;
    return old;
  end if;
  if new.kind = 'subscription' and (
    tg_op = 'INSERT' or old.starts_at is distinct from new.starts_at or old.ends_at is distinct from new.ends_at
  ) then
    perform private.recompute_notice_pushes(new.notice_id);
  end if;
  return new;
end;
$$;
create trigger notice_rounds_recompute_pushes
  after insert or update or delete on public.notice_rounds
  for each row execute function private.on_subscription_round_change();

-- 있던 일정이 바뀌면(수집이 notice_schedule_changes에 기록) 구독자에게 "일정이 바뀌었어요"를 바로 (야간이면 아침에)
create or replace function private.on_schedule_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ends timestamptz;
begin
  select max(ends_at) into v_ends from public.notice_rounds where notice_id = new.notice_id and kind = 'subscription';
  if v_ends is not null and v_ends < now() then return new; end if; -- 이미 끝난 공고

  insert into public.scheduled_pushes (user_id, notice_id, kind, send_at)
  select s.user_id, new.notice_id, 'schedule_changed', private.push_daytime(now())
  from public.push_subscriptions s
  where s.notice_id = new.notice_id
  on conflict (user_id, notice_id) where status = 'pending' and kind = 'schedule_changed'
  do update set send_at = excluded.send_at;
  return new;
end;
$$;
create trigger notice_schedule_changes_notify
  after insert on public.notice_schedule_changes
  for each row execute function private.on_schedule_change();

revoke all on function private.on_push_subscription_change() from public, anon, authenticated;
revoke all on function private.on_push_preferences_change() from public, anon, authenticated;
revoke all on function private.on_subscription_round_change() from public, anon, authenticated;
revoke all on function private.on_schedule_change() from public, anon, authenticated;

-- ───────── 앱이 부르는 RPC ─────────

-- 기기 토큰 등록. 같은 기기가 다른(새 익명) 사용자로 다시 등록하면 그 사용자에게 옮긴다
create or replace function public.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  insert into public.push_tokens (user_id, expo_token, platform)
  values (uid, p_token, p_platform)
  on conflict (expo_token) do update
    set user_id = uid, platform = excluded.platform, last_seen_at = now(), disabled_at = null;
end;
$$;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- ───────── 발송 함수(send-due-pushes)가 부르는 RPC (service_role 전용) ─────────

-- 보낼 때가 된 알림을 점유하고, 공고 정보와 살아 있는 토큰을 함께 돌려준다.
-- 점유는 10분 뒤 풀린다 (함수가 중간에 죽어도 다음 회차가 다시 가져간다). 야간에는 아무것도 꺼내지 않는다
create or replace function public.claim_due_pushes(p_limit int default 200, p_now timestamptz default now())
returns table (
  id uuid, notice_id uuid, kind public.push_kind, title text, agency_name text,
  starts_at timestamptz, ends_at timestamptz, tokens text[]
)
language plpgsql security definer set search_path = '' as $$
begin
  if private.push_daytime(p_now) <> p_now then return; end if;
  return query
  with due as (
    select sp.id from public.scheduled_pushes sp
    where sp.status = 'pending' and sp.send_at <= p_now
      and (sp.claimed_at is null or sp.claimed_at < p_now - interval '10 minutes')
    order by sp.send_at
    limit least(greatest(p_limit, 1), 500)
    for update skip locked
  ), claimed as (
    update public.scheduled_pushes sp set claimed_at = p_now from due where sp.id = due.id
    returning sp.id, sp.user_id, sp.notice_id, sp.kind
  )
  select c.id, c.notice_id, c.kind, n.title, n.agency_name, r.starts_at, r.ends_at,
    coalesce(array_agg(t.expo_token) filter (where t.expo_token is not null), '{}')
  from claimed c
  join public.notices n on n.id = c.notice_id
  left join lateral (
    select min(x.starts_at) as starts_at, max(x.ends_at) as ends_at
    from public.notice_rounds x where x.notice_id = c.notice_id and x.kind = 'subscription'
  ) r on true
  left join public.push_tokens t on t.user_id = c.user_id and t.disabled_at is null
  group by c.id, c.notice_id, c.kind, n.title, n.agency_name, r.starts_at, r.ends_at;
end;
$$;
revoke all on function public.claim_due_pushes(int, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_due_pushes(int, timestamptz) to service_role;

-- ───────── 5분마다 발송 ─────────
create or replace function private.trigger_send_pushes()
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_key text;
  v_request bigint;
begin
  -- 야간에는 부르지도 않는다
  if private.push_daytime(now()) <> now() then return null; end if;
  -- 보낼 것도, 영수증 확인할 것도 없으면 부르지 않는다
  if not exists (select 1 from public.scheduled_pushes where status = 'pending' and send_at <= now())
     and not exists (select 1 from public.scheduled_pushes where status = 'sent' and receipt_status is null and sent_at < now() - interval '15 minutes') then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'ingest_project_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'ingest_service_role_key';
  if v_url is null or v_key is null then
    raise warning 'send-due-pushes: Vault에 ingest_project_url / ingest_service_role_key가 없어 건너뜀';
    return null;
  end if;
  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/send-due-pushes',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) into v_request;
  return v_request;
end;
$$;
revoke all on function private.trigger_send_pushes() from public, anon, authenticated;

select cron.schedule('send-due-pushes', '*/5 * * * *', $$select private.trigger_send_pushes()$$);
