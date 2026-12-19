-- 수집 스케줄 테스트 (pgTAP). Vault 비밀이 없으면 호출하지 않고 건너뛰는지, 앱 사용자가 못 부르는지 확인한다.
begin;
select plan(4);

-- 1
select is(
  (select schedule from cron.job where jobname = 'ingest-public-notices'),
  '10 0,4,8,12,16,20 * * *',
  '4시간마다 수집 작업이 등록돼 있다'
);
-- 2
select is(
  (select command from cron.job where jobname = 'ingest-public-notices'),
  'select private.trigger_ingest()',
  '작업은 private.trigger_ingest()를 부른다'
);
-- 3 (테스트 DB에는 Vault 비밀을 넣지 않는다)
select is(private.trigger_ingest(), null, 'Vault 비밀이 없으면 호출하지 않는다');

-- 4
set local role authenticated;
select throws_ok($$select private.trigger_ingest()$$, '42501', null, '앱 사용자는 수집을 직접 시작할 수 없다');
reset role;

select * from finish();
rollback;
