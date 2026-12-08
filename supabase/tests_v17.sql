-- Запускать после tests_v16.sql
\set ON_ERROR_STOP 0
\pset pager off
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
\echo ===== v17
reset role; select set_config('request.jwt.claim.sub','',false);
select count(*) = 2 as migrations_logged from sabak_migrations where version in ('v16','v17');
-- публичная проверка: лимит неудачных попыток с одного адреса
select set_config('request.headers','{"x-forwarded-for":"203.0.113.7, 10.0.0.1"}',false);
set role anon;
select count(*) filter (where public.verify_public('AAAA-BBBB.' || lpad(to_hex(g), 20, '0')) ->> 'error' = 'not_found') as nf_before_limit from generate_series(1,12) g;
select public.verify_public('AAAA-BBBB.00000000000000000001') ->> 'error' = 'too_many' as ip_locked_after_12_failures;
select set_config('request.headers','{"x-forwarded-for":"198.51.100.9"}',false);
select public.verify_public('AAAA-BBBB.00000000000000000002') ->> 'error' = 'not_found' as other_ip_not_affected;
-- ошибки интерфейса
select public.report_error('error', 'TypeError: x is undefined at https://x?token=abcdefghijklmnopqrstuvwxyz123456', '/js/app.js?v=3', '/app?x=1#/student/home', 'Mozilla/5.0', '2.3.0') ->> 'ok' = 'true' as error_saved;
reset role; select (msg like '%…%' and msg not like '%abcdefghijklmnopqrstuvwxyz123456%' and src = '/js/app.js' and path = '/app') as error_scrubbed from client_errors order by id desc limit 1;
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.super_errors() ->> 'error' = 'forbidden' as student_cannot_read_errors;
select public.school_seal_set('iVBORw0KGgoAAAA', 200, 200) ->> 'error' = 'forbidden' as student_cannot_set_seal;
-- печать: админ школы
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.school_seal_set('<script>alert(1)</script>', 200, 200) ->> 'error' = 'seal_format' as seal_rejects_non_png;
select public.school_seal_set('R0lGODlhAQABAAAAACw=', 200, 200) ->> 'error' = 'seal_format' as seal_rejects_gif;
select public.school_seal_set('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 5000, 200) ->> 'error' = 'seal_format' as seal_rejects_bad_size;
select public.school_seal_set('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 200, 200) ->> 'ok' = 'true' as seal_saved;
select public.school_seal_get() -> 'seal' ->> 'w' = '200' as seal_readable;
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.school_seal_get() -> 'seal' ->> 'w' = '200' as school_member_sees_seal;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.school_seal_delete() ->> 'ok' = 'true' as seal_deleted;
reset role; select count(*) = 0 as no_direct_grants from information_schema.role_table_grants where table_name in ('rate_hits','client_errors','school_seals','sabak_migrations') and grantee in ('anon','authenticated');
