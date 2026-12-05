-- Запускать после tests_v14.sql (фикстуры v13)
\set ON_ERROR_STOP 0
\pset pager off
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
\echo ===== v16: Алтын — безопасность
reset role; select set_config('request.jwt.claim.sub','',false);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000008','stu2@x') on conflict do nothing;
insert into profiles(id,school_id,role,status,full_name) select '00000000-0000-0000-0000-000000000008', school_id,'student','active','Уч Второй' from profiles where id='00000000-0000-0000-0000-000000000001' on conflict do nothing;
insert into students(id,school_id,class_id,full_name,profile_id) select '10000000-0000-0000-0000-000000000003', school_id, class_id,'Второй','00000000-0000-0000-0000-000000000008' from students where id='10000000-0000-0000-0000-000000000001';
insert into thread_profiles(user_id,school_id,username,display_name) select id, school_id, 'sender_one','Один' from profiles where id='00000000-0000-0000-0000-000000000004';
insert into thread_profiles(user_id,school_id,username,display_name) select id, school_id, 'receiver_two','Два' from profiles where id='00000000-0000-0000-0000-000000000008';
select public._coin_add('10000000-0000-0000-0000-000000000001', 100, 'award', null, 'тест') as seeded;
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.coin_transfer('receiver_two', 5) ->> 'error' = 'need_pin' as no_pin_no_transfer;
select public.coin_pin_set('1111') ->> 'error' = 'pin_weak' as weak_pin_rejected;
select public.coin_pin_set('12ab') ->> 'error' = 'pin_format' as bad_format_rejected;
select public.coin_pin_set('7391') ->> 'ok' = 'true' as pin_set;
select public.coin_pin_set('8420', 'wrong') ->> 'error' = 'pin_wrong' as change_needs_old_pin;
select public.coin_transfer('receiver_two', 5, 'x', null) ->> 'error' = 'pin_wrong' as missing_pin_rejected;
select public.coin_transfer('receiver_two', 5, 'x', '0000') ->> 'left' as attempts_left_after_wrong;
select public.coin_transfer('receiver_two', 5, 'спасибо', '7391', 'key-aaaaaaaa-1') ->> 'ok' = 'true' as transfer_ok;
select public.coin_transfer('receiver_two', 5, 'спасибо', '7391', 'key-aaaaaaaa-1') ->> 'replayed' = 'true' as same_key_not_charged_twice;
reset role; select (select count(*) from coin_ledger where kind = 'transfer_out' and student_id='10000000-0000-0000-0000-000000000001') = 1 as one_debit_only; set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.coin_transfer('receiver_two', 31, null, '7391') ->> 'error' = 'amount' as per_transfer_cap;
select public.coin_transfer('receiver_two', 1, null, '7391', 'key-aaaaaaaa-2') ->> 'ok' = 'true' as transfer_2;
select public.coin_transfer('receiver_two', 1, null, '7391', 'key-aaaaaaaa-3') ->> 'ok' = 'true' as transfer_3;
select public.coin_transfer('receiver_two', 1, null, '7391', 'key-aaaaaaaa-4') ->> 'error' = 'same_user_limit' as same_recipient_daily_cap;
-- блокировка после 5 неверных попыток
select public.coin_transfer('receiver_two', 1, null, '0001') ->> 'error' as f1; select public.coin_transfer('receiver_two', 1, null, '0001') ->> 'error' as f2;
select public.coin_transfer('receiver_two', 1, null, '0001') ->> 'error' as f3; select public.coin_transfer('receiver_two', 1, null, '0001') ->> 'error' as f4;
select public.coin_transfer('receiver_two', 1, null, '0001') ->> 'error' as f5;
select public.coin_transfer('receiver_two', 1, null, '7391') ->> 'error' = 'pin_locked' as locked_even_with_right_pin;
select (public.coin_extra() ->> 'has_pin')::boolean as extra_has_pin;
-- бонус
reset role; update coin_security set locked_until = null, fails = 0;
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.coin_bonus_claim() ->> 'ok' = 'true' as bonus_claimed;
select public.coin_bonus_claim() ->> 'error' = 'bonus_early' as bonus_once_a_week;
-- закрытые таблицы
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
reset role; select count(*) = 0 as no_direct_grants from information_schema.role_table_grants where table_name in ('coin_security','coin_idem','coin_audit') and grantee in ('anon','authenticated');
-- цепочка
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.coin_verify_chain() ->> 'intact' = 'true' as chain_intact;
select (public.coin_economy() ->> 'supply')::int > 0 as economy_visible;
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select public.coin_verify_chain() ->> 'error' = 'forbidden' as student_cannot_verify;
select public.coin_economy() ->> 'error' = 'forbidden' as student_cannot_see_economy;
-- подделка проводки обнаруживается
reset role;
alter table coin_ledger disable trigger coin_immutable;
update coin_ledger set delta = delta + 1000 where id = (select id from coin_ledger where student_id = '10000000-0000-0000-0000-000000000001' order by seq limit 1);
alter table coin_ledger enable trigger coin_immutable;
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select (public.coin_verify_chain() ->> 'broken')::int >= 1 as tamper_detected;
reset role;
do $$ begin begin update coin_ledger set delta = 1 where id = (select id from coin_ledger limit 1); raise notice 'IMMUTABLE_FAIL'; exception when others then raise notice 'immutable_ok: %', sqlerrm; end; end $$;
