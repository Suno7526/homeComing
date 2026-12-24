begin;
select plan(7);
select ok(not has_function_privilege('anon', 'public.ingest_relay_request(text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.ingest_relay_request(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.ingest_relay_get(text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.ingest_relay_get(text, text)', 'execute')
  and not has_table_privilege('anon', 'public.ingest_relay_requests', 'select'), '대신 받기는 서버만');
select throws_ok($$select public.ingest_relay_get('https://example.com/', 'x')$$, '22023', null, '다른 사이트는 막는다');
select throws_ok($$select public.ingest_relay_get('https://www.jbdc.co.kr/mypage/x.do', 'x')$$, '22023', null, 'robots가 막은 경로도 막는다');
select is(public.ingest_relay_get('https://www.jbdc.co.kr/sale_lease/sale_lease.do?t=1', 'x'), null, '받아 둔 것이 없으면 null');
select public.ingest_relay_get('https://www.jbdc.co.kr/sale_lease/sale_lease.do?t=1', 'x');
select is((select count(*)::int from public.ingest_relay_requests where url like '%?t=1'), 1, '요청은 10분에 한 번만 건다');
insert into net._http_response (id, status_code, content) select id, 200, '목록' from public.ingest_relay_requests where url like '%?t=1';
select is(public.ingest_relay_get('https://www.jbdc.co.kr/sale_lease/sale_lease.do?t=1', 'x') ->> 'content', '목록', '받아 둔 응답을 쓴다');
select is((select count(*)::int from cron.job where jobname = 'ingest-relay-prefetch'), 1, '수집 전에 목록을 받아 둔다');
select * from finish();
rollback;
