\set ON_ERROR_STOP 0
\pset pager off
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000001','dir@x'),('00000000-0000-0000-0000-000000000002','t1@x'),('00000000-0000-0000-0000-000000000003','par@x'),
 ('00000000-0000-0000-0000-000000000004','stu@x'),('00000000-0000-0000-0000-000000000005','dep@x'),('00000000-0000-0000-0000-000000000006','t2@x'),
 ('00000000-0000-0000-0000-000000000007','dir2@x');
select public.create_school_key('t') as k \gset
select public.create_school_key('t2') as k2 \gset
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.register_director(:'k','Школа 12','Бишкек','Директор',null,'m','+996700111222','ru') ->> 'ok' as dir_ok;
select pg_temp.as_user('00000000-0000-0000-0000-000000000007');
select public.register_director(:'k2','Школа Б','Ош','Директор Б',null,'m','+996700111333','ru') ->> 'ok' as dir2_ok;
reset role;
-- фикстуры (суперпользователь): завуч, 2 учителя, ученик с аккаунтом, родитель
insert into profiles(id,school_id,role,status,full_name) select '00000000-0000-0000-0000-000000000005', school_id,'deputy','active','Завуч З' from profiles where id='00000000-0000-0000-0000-000000000001';
insert into profiles(id,school_id,role,status,full_name) select '00000000-0000-0000-0000-000000000002', school_id,'teacher','active','Учитель Один' from profiles where id='00000000-0000-0000-0000-000000000001';
insert into profiles(id,school_id,role,status,full_name) select '00000000-0000-0000-0000-000000000006', school_id,'teacher','active','Учитель Два' from profiles where id='00000000-0000-0000-0000-000000000001';
insert into profiles(id,school_id,role,status,full_name) select '00000000-0000-0000-0000-000000000004', school_id,'student','active','Уч Ученик' from profiles where id='00000000-0000-0000-0000-000000000001';
insert into profiles(id,school_id,role,status,full_name) select '00000000-0000-0000-0000-000000000003', school_id,'parent','active','Родитель Р' from profiles where id='00000000-0000-0000-0000-000000000001';
insert into classes(school_id,name,grade,homeroom_id) select school_id,'9А',9,'00000000-0000-0000-0000-000000000002' from profiles where id='00000000-0000-0000-0000-000000000001';
insert into classes(school_id,name,grade) select school_id,'9Б',9 from profiles where id='00000000-0000-0000-0000-000000000001';
insert into students(id,school_id,class_id,full_name,profile_id) select '10000000-0000-0000-0000-000000000001', c.school_id, c.id,'Ученик А','00000000-0000-0000-0000-000000000004' from classes c where name='9А';
insert into students(id,school_id,class_id,full_name) select '10000000-0000-0000-0000-000000000002', c.school_id, c.id,'Ученик Б' from classes c where name='9Б';
insert into teacher_assignments(teacher_id,class_id,subject_id,school_id) select '00000000-0000-0000-0000-000000000002', id,'math',school_id from classes where name='9А';
insert into parent_students(parent_id,student_id,school_id) select '00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001',school_id from classes where name='9А';
\echo ===== v13: QR, проверка, поиск, привязка ребёнка, автодоступ
select count(*) = 0 as no_student_without_id from students where public_id is null;
select count(*) = (select count(*) from students) as every_student_has_secret from student_qr;
\set S1 '10000000-0000-0000-0000-000000000001'
\set S2 '10000000-0000-0000-0000-000000000002'
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select count(*) = 0 as student_cannot_read_secrets from student_qr;
select public.verify_id('AAAA-BBBB.00000000000000000000')->>'error' as student_verify_expect_forbidden;
select (public.id_card(:'S1'::uuid)->>'qr') as qr_student \gset
select :'qr_student' ~ '^[A-Z0-9-]{9}\.[0-9a-f]{20}$' as qr_format_ok, position(:'qr_student' in (select full_name from students where id = :'S1'::uuid)) = 0 as qr_has_no_name;
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select public.id_card(:'S1'::uuid)->>'qr' = :'qr_student' as parent_sees_same_qr;
select public.id_card(:'S2'::uuid)->>'error' as parent_other_child_expect_forbidden;
select public.verify_id(:'qr_student')->>'error' as parent_verify_expect_forbidden;
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select public.verify_id(:'qr_student')->'student'->>'name' as teacher_verify_name_expect_Ученик_А, public.verify_id(:'qr_student')->>'valid' as valid_true;
select public.verify_id(upper(:'qr_student'))->>'ok' as uppercase_token_ok;
select public.verify_id(substr(:'qr_student', 1, 9) || '.' || repeat('0', 20))->>'error' as forged_expect_forged;
select public.verify_id('garbage')->>'error' as garbage_expect_bad_token;
select public.verify_id('ZZZZ-ZZZZ.' || repeat('0', 20))->>'error' as unknown_expect_not_found;
select jsonb_array_length(public.search_students('Учен')->'items') as search_2_expect_2, jsonb_array_length(public.search_students('а')->'items') as short_q_expect_0;
select public.search_students('%')->'items' as percent_is_literal_expect_empty;
select pg_temp.as_user('00000000-0000-0000-0000-000000000007');
select public.verify_id(:'qr_student') as other_school_expect_error_without_data;
select jsonb_array_length(public.search_students('Учен')->'items') as other_school_search_expect_0;
select public.student_access(:'S1'::uuid)->>'error' as other_school_access_expect_forbidden;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.student_access(:'S2'::uuid) as acc1 \gset
select :'acc1'::jsonb->>'ok' as access_ok, (:'acc1'::jsonb->>'student_code') is not null as has_student_key, (:'acc1'::jsonb->>'parent_code') is not null as has_parent_key;
select public.student_access(:'S2'::uuid)->>'parent_code' = :'acc1'::jsonb->>'parent_code' as access_is_idempotent;
select count(*) = 1 as one_active_parent_key from invites where student_id = :'S2'::uuid and role = 'parent' and not revoked;
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select public.student_access(:'S2'::uuid)->>'error' as parent_cannot_get_keys_expect_forbidden;
select public.link_child('XXXX-XXXX-XXXX')->>'error' as bad_code_expect_bad_code;
select public.link_child(:'acc1'::jsonb->>'student_code')->>'error' as student_key_not_for_parent_expect_bad_code;
select public.link_child(:'acc1'::jsonb->>'parent_code') as linked \gset
select :'linked'::jsonb->>'ok' as link_ok, :'linked'::jsonb->>'student_name' as linked_name;
select count(*) = 2 as parent_has_two_children from parent_students where parent_id = '00000000-0000-0000-0000-000000000003';
select public.id_card(:'S2'::uuid)->>'ok' as parent_now_sees_second_child;
select public.link_child(:'acc1'::jsonb->>'parent_code')->>'error' as relink_expect_already_linked;
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.link_child(:'acc1'::jsonb->>'parent_code')->>'error' as student_link_expect_forbidden;
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select public.staff_student_card(:'S1'::uuid)->'student'->>'name' as card_name, public.staff_student_card(:'S1'::uuid) ? 'parents' as card_leaks_parents_expect_f, public.staff_student_card(:'S1'::uuid) ? 'qr' as card_leaks_qr_expect_f;
select pg_temp.as_user('00000000-0000-0000-0000-000000000007');
select public.staff_student_card(:'S1'::uuid)->>'error' as other_school_card_expect_forbidden;
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.staff_student_card(:'S1'::uuid)->>'error' as student_card_expect_forbidden;
\echo -- ротация QR
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.qr_rotate(:'S1'::uuid)->>'ok' as rotate_ok;
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select public.verify_id(:'qr_student')->>'error' as old_qr_expect_forged;
select pg_temp.as_user('00000000-0000-0000-0000-000000000007');
select public.qr_rotate(:'S1'::uuid)->>'error' as other_school_rotate_expect_forbidden;
reset role;
select count(*) as log_rows, count(*) filter (where ok) as ok_rows, count(*) filter (where reason = 'other_school') as other_school_rows from id_verify_log;
select count(*) >= 1 as audit_child_linked from audit_log where action = 'parent.child_linked';
\echo ===== v13: суперадмин
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000099','super@x.kg') on conflict do nothing;
insert into profiles(id,role,status,full_name) values ('00000000-0000-0000-0000-000000000099','superadmin','active','Супер') on conflict do nothing;
select school_id as sch from profiles where id = '00000000-0000-0000-0000-000000000001' \gset
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000099');
select jsonb_array_length(public.super_school_people(:'sch'::uuid)->'rows') >= 3 as super_sees_school_people;
select jsonb_array_length(public.super_school_people(:'sch'::uuid, 'student')->'rows') as super_sees_students_expect_2;
select jsonb_array_length(public.super_school_classes(:'sch'::uuid)->'rows') >= 1 as super_sees_classes;
select public.super_user_role('00000000-0000-0000-0000-000000000002', 'deputy')->>'ok' as role_change_ok;
select public.super_user_role('00000000-0000-0000-0000-000000000003', 'teacher')->>'error' as parent_role_expect_not_allowed;
select public.super_user_role('00000000-0000-0000-0000-000000000001', 'teacher')->>'error' as last_director_expect_last_director;
select public.super_invite(:'sch'::uuid, 'teacher')->>'ok' as super_invite_ok, public.super_invite(:'sch'::uuid, 'director')->>'error' as bad_role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.super_school_people(:'sch'::uuid) as director_blocked;
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.super_user_role('00000000-0000-0000-0000-000000000002', 'director') as student_blocked;
reset role;
select count(*) filter (where action = 'super.role_changed') as audited_role, count(*) filter (where action = 'super.invite_created') as audited_invite from audit_log;
