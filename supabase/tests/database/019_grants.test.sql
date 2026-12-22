-- 역할별 권한 (20261222001600): 운영 프로젝트는 권한을 자동으로 주지 않으므로 빠진 표를 여기서 잡는다
begin;
select plan(4);

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
     and not (has_table_privilege('service_role', c.oid, 'SELECT') and has_table_privilege('service_role', c.oid, 'INSERT')
              and has_table_privilege('service_role', c.oid, 'UPDATE') and has_table_privilege('service_role', c.oid, 'DELETE'))),
  '', '서버는 모든 표를 읽고 쓴다'
);
select is(
  (select count(*)::int from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
     and (has_table_privilege('anon', c.oid, 'INSERT') or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE'))),
  0, 'anon은 어떤 표에도 쓸 수 없다'
);
-- RLS 정책이 있는데 권한이 빠져 앱이 막히는 일이 없게
select is(
  (select coalesce(string_agg(p.tablename || ':' || p.cmd || ':' || r, ', '), '') from pg_policies p cross join unnest(p.roles) r
   where p.schemaname = 'public' and p.cmd <> 'ALL' and not has_table_privilege(r, format('public.%I', p.tablename), p.cmd)),
  '', '정책이 허락한 동작은 권한도 있다'
);
select is(
  (select coalesce(string_agg(v, ', '), '') from unnest(array['notice_cards', 'notice_map_points', 'calendar_rounds']) v
   where not has_table_privilege('anon', 'public.' || v, 'SELECT')),
  '', '앱이 읽는 뷰는 로그인 전에도 보인다'
);

select * from finish();
rollback;
