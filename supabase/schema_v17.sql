-- SABAK+ 2.3 · защита и эксплуатация. Выполнять после schema_v16.sql. Безопасно запускать повторно.
-- 1) Журнал применённых версий схемы  2) Лимит запросов по адресу клиента для публичной проверки QR
-- 3) Сбор ошибок интерфейса (без персональных данных) для суперадмина  4) Печать школы (изображение)

create table if not exists public.sabak_migrations (version text primary key, at timestamptz not null default now());
alter table public.sabak_migrations enable row level security;
insert into public.sabak_migrations(version) values ('v16'), ('v17') on conflict do nothing;
create or replace function public.sabak_version() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_super() then return _err('forbidden'); end if;
  return jsonb_build_object('ok', true, 'versions', (select coalesce(jsonb_agg(version order by version), '[]') from sabak_migrations));
end $$;
revoke execute on function public.sabak_version() from public, anon;
grant execute on function public.sabak_version() to authenticated;

-- ---- лимиты по адресу
create table if not exists public.rate_hits (key text not null, at timestamptz not null default now());
create index if not exists rate_hits_k on public.rate_hits (key, at desc);
alter table public.rate_hits enable row level security;

create or replace function public._client_ip() returns text language plpgsql stable as $$
declare h jsonb; x text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  x := coalesce(h ->> 'cf-connecting-ip', split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1), h ->> 'x-real-ip');
  return left(coalesce(nullif(trim(x), ''), 'unknown'), 64);
end $$;
revoke execute on function public._client_ip() from public, anon, authenticated;

-- true — можно; false — лимит исчерпан. Каждый вызов записывает обращение.
create or replace function public._rate_ok(p_key text, p_limit int, p_window interval) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if random() < 0.02 then delete from rate_hits where at < now() - interval '1 day'; end if;
  select count(*) into n from rate_hits where key = p_key and at > now() - p_window;
  if n >= p_limit then return false; end if;
  insert into rate_hits(key) values (p_key); return true;
end $$;
revoke execute on function public._rate_ok(text, int, interval) from public, anon, authenticated;

-- публичная проверка QR: 60 обращений и не более 12 неудачных за 10 минут с одного адреса
create or replace function public.verify_public(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare pid text; sig text; s students%rowtype; c classes%rowtype; sc schools%rowtype; ip text := md5(_client_ip());
begin
  if not _rate_ok('vp:' || ip, 60, interval '10 minutes') then return public._err('too_many'); end if;
  if (select count(*) from rate_hits where key = 'vpf:' || ip and at > now() - interval '10 minutes') >= 12 then return public._err('too_many'); end if;
  if (select count(*) from public.id_verify_log where actor is null and at > now() - interval '10 minutes') >= 2000 then return public._err('too_many'); end if;
  p_token := upper(trim(coalesce(p_token, '')));
  if p_token !~ '^[A-Z0-9-]{9}\.[0-9A-F]{20}$' then insert into rate_hits(key) values ('vpf:' || ip); return public._err('bad_token'); end if;
  pid := split_part(p_token, '.', 1); sig := lower(split_part(p_token, '.', 2));
  select * into s from public.students where public_id = pid;
  if not found then
    insert into rate_hits(key) values ('vpf:' || ip);
    insert into public.id_verify_log (actor, ok, reason) values (null, false, 'public_unknown');
    return public._err('not_found');
  end if;
  if (select count(*) from public.id_verify_log where actor is null and student_id = s.id and at > now() - interval '10 minutes') >= 40 then return public._err('too_many'); end if;
  if public._qr_token(s.id) <> pid || '.' || sig then
    insert into rate_hits(key) values ('vpf:' || ip);
    insert into public.id_verify_log (actor, school_id, student_id, ok, reason) values (null, s.school_id, s.id, false, 'public_bad_signature');
    return public._err('forged');
  end if;
  select * into c from public.classes where id = s.class_id; select * into sc from public.schools where id = s.school_id;
  insert into public.id_verify_log (actor, school_id, student_id, ok, reason) values (null, s.school_id, s.id, true, 'public_ok');
  return jsonb_build_object('ok', true, 'valid', true,
    'student', jsonb_build_object('name', s.full_name, 'class', c.name, 'number', s.public_id),
    'school', jsonb_build_object('name', sc.name, 'city', sc.city),
    'year', public._year_label_of(public._today()));
end $$;
revoke execute on function public.verify_public(text) from public;
grant execute on function public.verify_public(text) to anon, authenticated;

-- ---- ошибки интерфейса: только текст ошибки, страница и тип устройства. Ни имён, ни токенов.
create table if not exists public.client_errors (
  id bigserial primary key, at timestamptz not null default now(), kind text not null, msg text not null, src text, path text, ua text, ver text
);
alter table public.client_errors enable row level security;
create index if not exists client_errors_at on public.client_errors (at desc);

create or replace function public.report_error(p_kind text, p_msg text, p_src text default null, p_path text default null, p_ua text default null, p_ver text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare clean text;
begin
  if not _rate_ok('err:' || md5(_client_ip()), 20, interval '10 minutes') then return jsonb_build_object('ok', false); end if;
  clean := left(regexp_replace(coalesce(p_msg, ''), '[A-Za-z0-9._-]{20,}', '…', 'g'), 300);        -- длинные «похожие на токены» строки вырезаются
  if length(clean) < 2 then return jsonb_build_object('ok', false); end if;
  if random() < 0.02 then delete from client_errors where at < now() - interval '30 days'; end if;
  insert into client_errors(kind, msg, src, path, ua, ver) values (left(coalesce(p_kind, 'error'), 20), clean, left(regexp_replace(coalesce(p_src, ''), '\?.*$', ''), 160),
    left(regexp_replace(coalesce(p_path, ''), '#.*$|\?.*$', ''), 80), left(coalesce(p_ua, ''), 100), left(coalesce(p_ver, ''), 20));
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.report_error(text, text, text, text, text, text) from public;
grant execute on function public.report_error(text, text, text, text, text, text) to anon, authenticated;

create or replace function public.super_errors() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_super() then return _err('forbidden'); end if;
  return jsonb_build_object('ok', true,
    'day', (select count(*) from client_errors where at > now() - interval '1 day'),
    'groups', (select coalesce(jsonb_agg(g order by (g ->> 'n')::int desc), '[]') from (select jsonb_build_object('msg', msg, 'src', src, 'n', count(*), 'last', max(at), 'ver', max(ver)) g from client_errors where at > now() - interval '7 days' group by msg, src order by count(*) desc limit 30) x));
end $$;
revoke execute on function public.super_errors() from public, anon;
grant execute on function public.super_errors() to authenticated;

-- ---- печать школы: прозрачный PNG, подготовленный в браузере (до 400 КБ)
create table if not exists public.school_seals (
  school_id uuid primary key references public.schools(id) on delete cascade,
  png_b64 text not null, w int not null, h int not null, updated_by uuid, updated_at timestamptz not null default now()
);
alter table public.school_seals enable row level security;

create or replace function public.school_seal_get() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r school_seals%rowtype;
begin
  if my_school() is null then return _err('forbidden'); end if;
  select * into r from school_seals where school_id = my_school();
  if not found then return jsonb_build_object('ok', true, 'seal', null); end if;
  return jsonb_build_object('ok', true, 'seal', jsonb_build_object('png', r.png_b64, 'w', r.w, 'h', r.h, 'at', r.updated_at));
end $$;
revoke execute on function public.school_seal_get() from public, anon;
grant execute on function public.school_seal_get() to authenticated;

create or replace function public.school_seal_set(p_png_b64 text, p_w int, p_h int) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() or my_school() is null then return _err('forbidden'); end if;
  if p_png_b64 is null or length(p_png_b64) > 560000 then return _err('seal_big'); end if;
  if p_png_b64 !~ '^[A-Za-z0-9+/]+=*$' or left(p_png_b64, 11) <> 'iVBORw0KGgo' then return _err('seal_format'); end if;   -- подпись файла PNG
  if p_w not between 64 and 2048 or p_h not between 64 and 2048 then return _err('seal_format'); end if;
  insert into school_seals(school_id, png_b64, w, h, updated_by) values (my_school(), p_png_b64, p_w, p_h, auth.uid())
    on conflict (school_id) do update set png_b64 = excluded.png_b64, w = excluded.w, h = excluded.h, updated_by = auth.uid(), updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.school_seal_set(text, int, int) from public, anon;
grant execute on function public.school_seal_set(text, int, int) to authenticated;

create or replace function public.school_seal_delete() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() or my_school() is null then return _err('forbidden'); end if;
  delete from school_seals where school_id = my_school(); return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.school_seal_delete() from public, anon;
grant execute on function public.school_seal_delete() to authenticated;
