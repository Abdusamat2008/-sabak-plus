-- SABAK+ 2.2 · Алтын: безопасность переводов и экономика. Выполнять после schema_v15.sql. Безопасно запускать повторно.
-- 1) PIN для переводов (хранится только соль+хэш, 5 неверных попыток — блокировка на 15 минут)
-- 2) Переводы: PIN, ключ повтора (защита от двойного списания), лимиты в час/день/на одного получателя
-- 3) Цепочка подписей проводок: каждая запись хранит хэш предыдущей; задним числом ничего не поправить незаметно
-- 4) Недельный бонус за сбережения и статистика экономики для администрации

create table if not exists public.coin_security (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  pin_salt text not null, pin_hash text not null,
  fails int not null default 0, locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.coin_security enable row level security;      -- политик нет: читать и писать можно только функциям ниже

create table if not exists public.coin_idem (
  user_id uuid not null, key text not null, result jsonb not null, at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.coin_idem enable row level security;

create table if not exists public.coin_audit (
  id bigserial primary key, school_id uuid, user_id uuid, event text not null, detail text, at timestamptz not null default now()
);
alter table public.coin_audit enable row level security;
create index if not exists coin_audit_school on public.coin_audit (school_id, at desc);

-- ---- цепочка подписей проводок
alter table public.coin_ledger add column if not exists seq bigint;
alter table public.coin_ledger add column if not exists prev_hash text;
alter table public.coin_ledger add column if not exists row_hash text;

drop function if exists public._coin_hash(text, bigint, public.coin_ledger);
create or replace function public._coin_hash(p_prev text, p_seq bigint, p_id uuid, p_sid uuid, p_delta int, p_kind text, p_ref uuid, p_at timestamptz) returns text language sql immutable as $$
  select encode(sha256(convert_to(coalesce(p_prev, 'genesis') || '|' || p_seq || '|' || p_id || '|' || p_sid || '|' || p_delta || '|' || p_kind || '|' || coalesce(p_ref::text, '') || '|' || p_at::text, 'UTF8')), 'hex') $$;

create or replace function public.trg_coin_chain() returns trigger language plpgsql security definer set search_path = public as $$
declare last_seq bigint; last_hash text;
begin
  perform pg_advisory_xact_lock(hashtext(new.student_id::text));
  select seq, row_hash into last_seq, last_hash from public.coin_ledger where student_id = new.student_id and seq is not null order by seq desc limit 1;
  new.seq := coalesce(last_seq, 0) + 1; new.prev_hash := last_hash; new.row_hash := public._coin_hash(last_hash, new.seq, new.id, new.student_id, new.delta, new.kind, new.ref, new.created_at);
  return new;
end $$;
drop trigger if exists coin_chain on public.coin_ledger;
create trigger coin_chain before insert on public.coin_ledger for each row execute function public.trg_coin_chain();

-- проводки не редактируются: ошибку исправляют встречной записью
create or replace function public.trg_coin_immutable() returns trigger language plpgsql as $$
begin
  if (new.delta, new.kind, new.student_id, new.school_id, new.ref, new.created_at, new.seq, new.row_hash) is distinct from (old.delta, old.kind, old.student_id, old.school_id, old.ref, old.created_at, old.seq, old.row_hash) then
    raise exception 'coin_ledger is append-only';
  end if; return new;
end $$;
drop trigger if exists coin_immutable on public.coin_ledger;
create trigger coin_immutable before update on public.coin_ledger for each row execute function public.trg_coin_immutable();

create or replace function public.coin_verify_chain() returns jsonb language plpgsql security definer set search_path = public as $$
declare sc uuid := my_school(); r record; prev text; n int := 0; bad int := 0; cur uuid := null; expect bigint := 0;
begin
  if not (is_admin() or my_role() = 'super') then return _err('forbidden'); end if;
  for r in select l.* from coin_ledger l where l.seq is not null and (my_role() = 'super' or l.school_id = sc) order by l.student_id, l.seq loop
    if cur is distinct from r.student_id then cur := r.student_id; prev := null; expect := 0; end if;
    expect := expect + 1; n := n + 1;
    if r.seq <> expect or r.prev_hash is distinct from prev or r.row_hash <> _coin_hash(prev, r.seq, r.id, r.student_id, r.delta, r.kind, r.ref, r.created_at) then bad := bad + 1; end if;
    prev := r.row_hash;
  end loop;
  return jsonb_build_object('ok', true, 'checked', n, 'broken', bad, 'intact', bad = 0);
end $$;
revoke execute on function public.coin_verify_chain() from public, anon;
grant execute on function public.coin_verify_chain() to authenticated;

-- ---- PIN
create or replace function public._pin_hash(p_salt text, p_pin text) returns text language plpgsql immutable as $$
declare h text := p_salt || ':' || p_pin; i int;
begin
  for i in 1..3000 loop h := encode(sha256(convert_to(h || p_salt, 'UTF8')), 'hex'); end loop;
  return h;
end $$;
revoke execute on function public._pin_hash(text, text) from public, anon, authenticated;

create or replace function public.coin_pin_set(p_pin text, p_old text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare cs record; salt text;
begin
  if my_role() <> 'student' then return _err('forbidden'); end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then return _err('pin_format'); end if;
  if p_pin ~ '^(.)\1+$' or p_pin in ('1234', '12345', '123456', '4321', '0123', '1212', '2580') then return _err('pin_weak'); end if;
  select * into cs from coin_security where user_id = auth.uid();
  if found then
    if cs.locked_until is not null and cs.locked_until > now() then return jsonb_build_object('ok', false, 'error', 'pin_locked', 'until', cs.locked_until); end if;
    if p_old is null or cs.pin_hash <> _pin_hash(cs.pin_salt, p_old) then
      update coin_security set fails = fails + 1, locked_until = case when fails + 1 >= 5 then now() + interval '15 minutes' else null end where user_id = auth.uid();
      insert into coin_audit(school_id, user_id, event) values (my_school(), auth.uid(), 'pin_change_failed');
      return _err('pin_wrong');
    end if;
  end if;
  salt := replace(gen_random_uuid()::text, '-', '');
  insert into coin_security(user_id, pin_salt, pin_hash) values (auth.uid(), salt, _pin_hash(salt, p_pin))
    on conflict (user_id) do update set pin_salt = excluded.pin_salt, pin_hash = excluded.pin_hash, fails = 0, locked_until = null, updated_at = now();
  insert into coin_audit(school_id, user_id, event) values (my_school(), auth.uid(), case when cs.user_id is null then 'pin_set' else 'pin_changed' end);
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.coin_pin_set(text, text) from public, anon;
grant execute on function public.coin_pin_set(text, text) to authenticated;

-- ---- переводы с PIN
drop function if exists public.coin_transfer(text, int, text);
create or replace function public.coin_transfer(p_username text, p_amount int, p_note text default null, p_pin text default null, p_key text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sid uuid := _my_sid(); sc uuid := my_school(); to_uid uuid; to_sid uuid; me_name text; to_name text; sent int; cs record; res jsonb; hour_n int; same_n int;
begin
  if my_role() <> 'student' or sid is null then return _err('forbidden'); end if;
  if p_key is not null then
    if p_key !~ '^[A-Za-z0-9_-]{8,64}$' then return _err('bad_key'); end if;
    select result into res from coin_idem where user_id = auth.uid() and key = p_key;
    if found then return res || jsonb_build_object('replayed', true); end if;
  end if;
  if _th_banned(auth.uid()) is not null then return _err('banned'); end if;
  select username into me_name from thread_profiles where user_id = auth.uid();
  if me_name is null then return _err('need_profile'); end if;
  if p_amount is null or p_amount < 1 or p_amount > 30 then return _err('amount'); end if;
  select * into cs from coin_security where user_id = auth.uid();
  if not found then return _err('need_pin'); end if;
  if cs.locked_until is not null and cs.locked_until > now() then return jsonb_build_object('ok', false, 'error', 'pin_locked', 'until', cs.locked_until); end if;
  if p_pin is null or cs.pin_hash <> _pin_hash(cs.pin_salt, p_pin) then
    update coin_security set fails = fails + 1, locked_until = case when fails + 1 >= 5 then now() + interval '15 minutes' else null end where user_id = auth.uid();
    insert into coin_audit(school_id, user_id, event, detail) values (sc, auth.uid(), 'pin_failed', 'transfer');
    return jsonb_build_object('ok', false, 'error', 'pin_wrong', 'left', greatest(0, 4 - cs.fails));
  end if;
  update coin_security set fails = 0, locked_until = null where user_id = auth.uid() and (fails <> 0 or locked_until is not null);
  select user_id, username into to_uid, to_name from thread_profiles where lower(username) = lower(trim(coalesce(p_username, ''))) and school_id = sc;
  if to_uid is null then return _err('no_user'); end if;
  if to_uid = auth.uid() then return _err('self'); end if;
  select id into to_sid from students where profile_id = to_uid;
  if to_sid is null then return _err('no_user'); end if;
  select count(*) into hour_n from coin_ledger where student_id = sid and kind = 'transfer_out' and created_at > now() - interval '1 hour';
  if hour_n >= 5 then return _err('too_fast'); end if;
  select count(*) into same_n from coin_ledger where student_id = sid and kind = 'transfer_out' and created_at >= date_trunc('day', now()) and note like '→ @' || to_name || '%';
  if same_n >= 3 then return _err('same_user_limit'); end if;
  select coalesce(-sum(delta), 0) into sent from coin_ledger where student_id = sid and kind = 'transfer_out' and created_at >= date_trunc('day', now());
  if sent + p_amount > 60 then return _err('day_limit'); end if;
  if coin_balance(sid) < p_amount then return _err('no_funds'); end if;
  perform _coin_add(sid, -p_amount, 'transfer_out', null, '→ @' || to_name || coalesce(' · ' || left(trim(p_note), 60), ''));
  perform _coin_add(to_sid, p_amount, 'transfer_in', null, '← @' || me_name || coalesce(' · ' || left(trim(p_note), 60), ''));
  res := jsonb_build_object('ok', true, 'balance', coin_balance(sid));
  if p_key is not null then insert into coin_idem(user_id, key, result) values (auth.uid(), p_key, res) on conflict do nothing; end if;
  return res;
end $$;
revoke execute on function public.coin_transfer(text, int, text, text, text) from public, anon;
grant execute on function public.coin_transfer(text, int, text, text, text) to authenticated;

-- ---- состояние безопасности и бонус
create or replace function public.coin_extra() returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := _my_sid(); cs record; bal int; last_b timestamptz; amt int; sent int;
begin
  if my_role() <> 'student' or sid is null then return _err('forbidden'); end if;
  select * into cs from coin_security where user_id = auth.uid();
  bal := coin_balance(sid);
  select max(created_at) into last_b from coin_ledger where student_id = sid and kind = 'bonus';
  amt := case when bal >= 20 then least(6, greatest(1, floor(bal * 0.05)::int)) else 0 end;
  select coalesce(-sum(delta), 0) into sent from coin_ledger where student_id = sid and kind = 'transfer_out' and created_at >= date_trunc('day', now());
  return jsonb_build_object('ok', true, 'has_pin', found, 'locked_until', case when cs.locked_until > now() then cs.locked_until end,
    'bonus', jsonb_build_object('amount', amt, 'available', amt > 0 and (last_b is null or last_b < now() - interval '7 days'), 'min_balance', 20, 'next_at', case when last_b is not null and last_b >= now() - interval '7 days' then last_b + interval '7 days' end),
    'sent_today', sent, 'day_limit', 60, 'per_transfer', 30);
end $$;
revoke execute on function public.coin_extra() from public, anon;
grant execute on function public.coin_extra() to authenticated;

create or replace function public.coin_bonus_claim() returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := _my_sid(); x jsonb; amt int;
begin
  if my_role() <> 'student' or sid is null then return _err('forbidden'); end if;
  perform pg_advisory_xact_lock(hashtext('bonus' || sid::text));
  x := coin_extra();
  if not (x -> 'bonus' ->> 'available')::boolean then return _err(case when (x -> 'bonus' ->> 'amount')::int = 0 then 'bonus_low' else 'bonus_early' end); end if;
  amt := (x -> 'bonus' ->> 'amount')::int;
  perform _coin_add(sid, amt, 'bonus', null, 'Бонус за сбережения');
  return jsonb_build_object('ok', true, 'amount', amt, 'balance', coin_balance(sid));
end $$;
revoke execute on function public.coin_bonus_claim() from public, anon;
grant execute on function public.coin_bonus_claim() to authenticated;

-- ---- экономика школы (для директора/завуча)
create or replace function public.coin_economy() returns jsonb language plpgsql security definer set search_path = public as $$
declare sc uuid := my_school(); minted int; burned int; supply int; holders int; top3 int; flagged int;
begin
  if not is_admin() then return _err('forbidden'); end if;
  select coalesce(sum(greatest(b, 0)), 0), count(*) filter (where b > 0) into supply, holders from (select sum(delta) b from coin_ledger where school_id = sc group by student_id) x;
  select coalesce(sum(delta) filter (where delta > 0 and kind not in ('transfer_in', 'refund')), 0), coalesce(-sum(delta) filter (where kind = 'spend'), 0) into minted, burned from coin_ledger where school_id = sc and created_at > now() - interval '7 days';
  select coalesce(sum(b), 0) into top3 from (select greatest(sum(delta), 0) b from coin_ledger where school_id = sc group by student_id order by 1 desc limit 3) t;
  select count(*) into flagged from coin_audit where school_id = sc and event = 'pin_failed' and at > now() - interval '1 day';
  return jsonb_build_object('ok', true, 'supply', supply, 'holders', holders, 'minted_7d', minted, 'burned_7d', burned,
    'transfers_7d', (select count(*) from coin_ledger where school_id = sc and kind = 'transfer_out' and created_at > now() - interval '7 days'),
    'top3_share', case when supply > 0 then round(top3 * 100.0 / supply) else 0 end, 'failed_pin_24h', flagged,
    'chain', (select count(*) from coin_ledger where school_id = sc and seq is not null));
end $$;
revoke execute on function public.coin_economy() from public, anon;
grant execute on function public.coin_economy() to authenticated;
