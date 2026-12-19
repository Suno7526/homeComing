-- M2: 수집 스케줄. pg_cron이 4시간마다 Edge Function(ingest)을 부른다.
-- 호출에 필요한 URL과 service_role 키는 마이그레이션에 쓰지 않고 Vault에서 읽는다. 배포 후 한 번 등록:
--   select vault.create_secret('<https://<project-ref>.supabase.co>', 'ingest_project_url');
--   select vault.create_secret('<service_role 키>', 'ingest_service_role_key');
-- 등록 전에는 경고만 남기고 건너뛴다.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.trigger_ingest()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
  v_request bigint;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'ingest_project_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'ingest_service_role_key';
  if v_url is null or v_key is null then
    raise warning 'ingest: Vault에 ingest_project_url / ingest_service_role_key가 없어 건너뜀';
    return null;
  end if;

  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/ingest',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  ) into v_request;
  return v_request;
end;
$$;

revoke all on function private.trigger_ingest() from public, anon, authenticated;

-- UTC 기준. KST 09:10, 13:10, 17:10, 21:10, 01:10, 05:10 (하루 6회)
-- 호출량: 마이홈 회당 약 3회(일 1,000회 한도), LH 회당 약 125회(일 10,000회 한도)
select cron.schedule('ingest-public-notices', '10 0,4,8,12,16,20 * * *', $$select private.trigger_ingest()$$);
