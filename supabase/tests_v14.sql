-- Запускать сразу после tests_v13.sql (использует те же фикстуры)
\set ON_ERROR_STOP 0
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
\pset pager off
\echo ===== v14: QR-страница, устройства, трафик
reset role; select set_config('request.jwt.claim.sub','',false);
select public._qr_token('10000000-0000-0000-0000-000000000001') as tk \gset
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select (public.verify_id(:'tk') -> 'extra' -> 'parents' -> 0 ->> 'name') = 'Родитель Р' as verify_has_parent_contact;
select (public.verify_id(:'tk') -> 'extra') ? 'today' as verify_has_attendance_key;
select (public.staff_student_card('10000000-0000-0000-0000-000000000001') -> 'extra') is not null as card_has_extra;
-- родитель/ученик не видят служебную страницу
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select public.verify_id(:'tk') ->> 'error' = 'forbidden' as parent_denied;
-- устройства
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select public.device_seen('dev-aaaaaaaaaaaaaaaa-1', 'phone', 'Android 14', 'Chrome 120', 'Bishkek', 'Bishkek', 'kg', 42.8746, 74.5698) ->> 'new_device' = 'true' as first_visit_new;
select public.device_seen('dev-aaaaaaaaaaaaaaaa-1', 'phone', 'Android 14', 'Chrome 120', 'Bishkek', 'Bishkek', 'kg', 42.8746, 74.5698) ->> 'skipped' = 'true' as repeat_within_10min_skipped;
select public.device_seen('x', 'phone', null, null, null, null, null, null, null) ->> 'error' = 'bad_device' as short_id_rejected;
select public.device_seen('dev-bbbbbbbbbbbbbbbb-2', 'toaster<script>', '<b>Evil</b>', 'X', 'Osh', 'Osh', 'KG', 999, 74) ->> 'ok' = 'true' as hostile_input_accepted_and_cleaned;
select count(*) = 2 as two_devices, bool_and(kind in ('phone','tablet','desktop','other')) as kind_whitelisted, bool_and(os !~ '[<>]') as os_clean
  from jsonb_to_recordset(public.my_devices() -> 'items') as x(kind text, os text);
-- суперадмин
select public.super_traffic(7) ->> 'error' = 'forbidden' as teacher_cannot_see_traffic;
select pg_temp.as_user('00000000-0000-0000-0000-000000000099');
select (public.super_traffic(7) -> 'totals' ->> 'events')::int = 2 as super_sees_two_events;
select public.super_traffic(7) -> 'places' -> 0 ->> 'city' as top_city;
select not (public.super_traffic(7)::text ~* '(full_name|Учитель|Директор|@x|email|full_name|[0-9]{3} [0-9]{3})') as traffic_has_no_personal_data;
reset role;
select count(*) = 0 as no_direct_table_access from information_schema.role_table_grants where table_name in ('user_devices','device_events') and grantee in ('anon','authenticated');

\echo ===== v15: открытая проверка без входа
reset role; select public._qr_token('10000000-0000-0000-0000-000000000001') as tk2 \gset
set role anon;
select (public.verify_public(:'tk2') -> 'student' ->> 'name') is not null as anon_sees_name;
select not (public.verify_public(:'tk2')::text ~* 'photo|parents|today|phone|grade|extra|birth') as anon_gets_no_private_fields;
select public.verify_public('ABCD-EFGH.00000000000000000000') ->> 'error' as unknown_token;
select public.verify_public(split_part(:'tk2', '.', 1) || '.00000000000000000000') ->> 'error' = 'forged' as forged_rejected;
select public.verify_public('<script>') ->> 'error' = 'bad_token' as garbage_rejected;
do $$ begin perform 1 from public.students limit 1; raise notice 'FAIL anon_cannot_read_students'; exception when insufficient_privilege then raise notice 'ok anon_cannot_read_students'; end $$;
reset role;
select count(*) >= 2 as public_checks_logged from public.id_verify_log where actor is null;
