-- SABAK+ 2.0 — schema_v14: страница по QR (куратор, посещаемость, родители), устройства и «Трафик» для суперадмина.
-- Запускать ПОСЛЕ schema_v13.sql. Безопасно запускать повторно.
--  * QR-страница видна только сотрудникам СВОЕЙ школы, каждая проверка пишется в журнал (v13), чужая школа — отказ.
--  * Устройства: хранятся ТОЛЬКО тип устройства, ОС, браузер, город/область/страна, время. Без IP, без точных координат
--    (координаты города округляются до 0.01°), без имён в сводке суперадмина.

create or replace function public._student_extra(p_sid uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'homeroom', (select h.full_name from public.students st join public.classes c on c.id = st.class_id join public.profiles h on h.id = c.homeroom_id where st.id = p_sid),
    'today', (select a.status from public.attendance a where a.student_id = p_sid and a.date = public._today()),
    'parents', (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'phone', p.phone, 'relation', ps.relation) order by p.full_name), '[]'::jsonb)
                from public.parent_students ps join public.profiles p on p.id = ps.parent_id where ps.student_id = p_sid)) $$;
revoke execute on function public._student_extra(uuid) from public, anon, authenticated;

create or replace function public.verify_id(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare pid text; sig text; s students%rowtype; c classes%rowtype; sc schools%rowtype; mysch uuid := public.my_school(); good boolean;
begin
  if auth.uid() is null then return public._err('auth'); end if;
  if not public.is_staff() then return public._err('forbidden'); end if;
  if (select count(*) from public.id_verify_log where actor = auth.uid() and at > now() - interval '10 minutes') >= 120 then return public._err('too_many'); end if;
  p_token := upper(trim(coalesce(p_token, '')));
  if p_token !~ '^[A-Z0-9-]{9}\.[0-9A-F]{20}$' then
    insert into public.id_verify_log (actor, school_id, ok, reason) values (auth.uid(), mysch, false, 'format');
    return public._err('bad_token');
  end if;
  pid := split_part(p_token, '.', 1); sig := lower(split_part(p_token, '.', 2));
  select * into s from public.students where public_id = pid;
  if not found then
    insert into public.id_verify_log (actor, school_id, ok, reason) values (auth.uid(), mysch, false, 'unknown');
    return public._err('not_found');
  end if;
  good := public._qr_token(s.id) = pid || '.' || sig;
  if not good then
    insert into public.id_verify_log (actor, school_id, student_id, ok, reason) values (auth.uid(), mysch, s.id, false, 'bad_signature');
    return public._err('forged');
  end if;
  if s.school_id <> mysch then
    insert into public.id_verify_log (actor, school_id, student_id, ok, reason) values (auth.uid(), mysch, s.id, false, 'other_school');
    return public._err('other_school');                       -- данных чужой школы не отдаём
  end if;
  select * into c from public.classes where id = s.class_id; select * into sc from public.schools where id = s.school_id;
  insert into public.id_verify_log (actor, school_id, student_id, ok, reason) values (auth.uid(), mysch, s.id, true, 'ok');
  return jsonb_build_object('ok', true, 'valid', true,
    'student', jsonb_build_object('id', s.id, 'name', s.full_name, 'class', c.name, 'number', s.public_id, 'photo_path', s.photo_path,
                                  'active', s.profile_id is not null),
    'school', jsonb_build_object('name', sc.name, 'city', sc.city),
    'year', public._year_label_of(public._today()),
    'extra', public._student_extra(s.id));
end $$;

create or replace function public.staff_student_card(p_sid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s students%rowtype; c classes%rowtype; sc schools%rowtype;
begin
  if auth.uid() is null or not public.is_staff() then return public._err('forbidden'); end if;
  select * into s from public.students where id = p_sid;
  if not found or s.school_id <> public.my_school() then return public._err('forbidden'); end if;
  select * into c from public.classes where id = s.class_id; select * into sc from public.schools where id = s.school_id;
  return jsonb_build_object('ok', true,
    'student', jsonb_build_object('id', s.id, 'name', s.full_name, 'class', c.name, 'number', s.public_id, 'photo_path', s.photo_path, 'active', s.profile_id is not null),
    'school', jsonb_build_object('name', sc.name, 'city', sc.city),
    'homeroom', (select p.full_name from public.profiles p where p.id = c.homeroom_id),
    'year', public._year_label_of(public._today()),
    'extra', public._student_extra(s.id));
end $$;

revoke execute on function public.verify_id(text) from public, anon;
grant execute on function public.verify_id(text) to authenticated;
revoke execute on function public.staff_student_card(uuid) from public, anon;
grant execute on function public.staff_student_card(uuid) to authenticated;

-- ===== Устройства =====
create table if not exists public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  school_id uuid references public.schools(id) on delete cascade,
  device_hash text not null,                    -- sha256 случайного идентификатора браузера (сам идентификатор не хранится)
  kind text not null default 'other' check (kind in ('phone','tablet','desktop','other')),
  os text, browser text,
  city text, region text, country text,
  lat numeric(5,2), lon numeric(5,2),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  visits int not null default 1,
  unique (user_id, device_hash));
create table if not exists public.device_events (
  id bigserial primary key,
  device_id uuid not null references public.user_devices(id) on delete cascade,
  user_id uuid not null, school_id uuid, role text,
  at timestamptz not null default now(),
  kind text, os text, browser text, city text, region text, country text,
  lat numeric(5,2), lon numeric(5,2), is_new boolean not null default false);
create index if not exists device_events_at on public.device_events (at desc);
alter table public.user_devices enable row level security;
alter table public.device_events enable row level security;       -- политик нет: читают и пишут только функции ниже
revoke all on public.user_devices, public.device_events from anon, authenticated;

create or replace function public._clean(t text, n int) returns text language sql immutable as $$
  select nullif(left(regexp_replace(coalesce(t, ''), '[^[:alnum:] .,/_()+-]', '', 'g'), n), '') $$;

create or replace function public.device_seen(p_device text, p_kind text, p_os text, p_browser text, p_city text, p_region text, p_country text, p_lat numeric, p_lon numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles%rowtype; h text; d public.user_devices%rowtype; k text; la numeric; lo numeric; isnew boolean := false; cn text;
begin
  if auth.uid() is null then return public._err('auth'); end if;
  select * into me from public.profiles where id = auth.uid() and status = 'active';
  if not found then return public._err('forbidden'); end if;
  if length(coalesce(p_device, '')) < 16 or length(p_device) > 80 then return public._err('bad_device'); end if;
  if (select count(*) from public.device_events where user_id = me.id and at > now() - interval '1 hour') >= 30 then return jsonb_build_object('ok', true, 'skipped', true); end if;
  h := encode(sha256(convert_to(p_device, 'UTF8')), 'hex');
  k := case when p_kind in ('phone','tablet','desktop') then p_kind else 'other' end;
  la := case when p_lat between -90 and 90 then round(p_lat, 2) end; lo := case when p_lon between -180 and 180 then round(p_lon, 2) end;
  cn := upper(public._clean(p_country, 2));
  select * into d from public.user_devices where user_id = me.id and device_hash = h;
  if not found then
    insert into public.user_devices (user_id, school_id, device_hash, kind, os, browser, city, region, country, lat, lon)
    values (me.id, me.school_id, h, k, public._clean(p_os, 30), public._clean(p_browser, 30), public._clean(p_city, 60), public._clean(p_region, 40), cn, la, lo) returning * into d;
    isnew := true;
  else
    if d.last_seen > now() - interval '10 minutes' then return jsonb_build_object('ok', true, 'skipped', true); end if;
    update public.user_devices set kind = k, os = public._clean(p_os, 30), browser = public._clean(p_browser, 30), city = public._clean(p_city, 60), region = public._clean(p_region, 40),
      country = cn, lat = la, lon = lo, last_seen = now(), visits = visits + 1 where id = d.id returning * into d;
  end if;
  insert into public.device_events (device_id, user_id, school_id, role, kind, os, browser, city, region, country, lat, lon, is_new)
  values (d.id, me.id, me.school_id, me.role, d.kind, d.os, d.browser, d.city, d.region, d.country, d.lat, d.lon, isnew);
  delete from public.device_events where at < now() - interval '90 days' and random() < 0.02;   -- хранится 90 дней
  return jsonb_build_object('ok', true, 'new_device', isnew);
end $$;
revoke execute on function public.device_seen(text, text, text, text, text, text, text, numeric, numeric) from public, anon;
grant execute on function public.device_seen(text, text, text, text, text, text, text, numeric, numeric) to authenticated;

-- Свои устройства (прозрачность для пользователя)
create or replace function public.my_devices() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ok', true, 'items', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'os', os, 'browser', browser, 'city', city, 'country', country, 'first', first_seen, 'last', last_seen, 'visits', visits) order by last_seen desc)
    from public.user_devices where user_id = auth.uid()), '[]'::jsonb)) $$;
revoke execute on function public.my_devices() from public, anon;
grant execute on function public.my_devices() to authenticated;

-- Сводка для суперадмина: без имён и без почты — только устройство, место, время
create or replace function public.super_traffic(p_days int default 7) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n int := greatest(1, least(coalesce(p_days, 7), 90)); since timestamptz;
begin
  if not public.is_super() then return public._err('forbidden'); end if;
  since := now() - make_interval(days => n);
  return jsonb_build_object('ok', true, 'days', n,
    'totals', (select jsonb_build_object('events', count(*), 'devices', count(distinct device_id), 'new_devices', count(*) filter (where is_new),
                'in_kg', count(*) filter (where country = 'KG'), 'abroad', count(*) filter (where country is distinct from 'KG')) from public.device_events where at >= since),
    'places', (select coalesce(jsonb_agg(x order by (x ->> 'events')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('city', coalesce(city, '—'), 'region', region, 'country', country, 'lat', lat, 'lon', lon, 'events', count(*), 'devices', count(distinct device_id), 'last', max(at)) x
        from public.device_events where at >= since group by city, region, country, lat, lon order by count(*) desc limit 60) t),
    'by_hour', (select coalesce(jsonb_agg(c order by h), '[]'::jsonb) from (select g.h, (select count(*) from public.device_events e where e.at >= since and extract(hour from e.at at time zone 'Asia/Bishkek') = g.h) c from generate_series(0, 23) g(h)) q),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_array(d, c) order by d), '[]'::jsonb) from (select (e.at at time zone 'Asia/Bishkek')::date d, count(*) c from public.device_events e where e.at >= since group by 1) q),
    'kinds', (select coalesce(jsonb_object_agg(coalesce(kind, 'other'), c), '{}'::jsonb) from (select kind, count(distinct device_id) c from public.device_events where at >= since group by kind) q),
    'os', (select coalesce(jsonb_agg(jsonb_build_array(coalesce(os, '—'), c) order by c desc), '[]'::jsonb) from (select os, count(distinct device_id) c from public.device_events where at >= since group by os order by c desc limit 8) q),
    'browsers', (select coalesce(jsonb_agg(jsonb_build_array(coalesce(browser, '—'), c) order by c desc), '[]'::jsonb) from (select browser, count(distinct device_id) c from public.device_events where at >= since group by browser order by c desc limit 8) q),
    'recent', (select coalesce(jsonb_agg(x order by (x ->> 'at') desc), '[]'::jsonb) from (
        select jsonb_build_object('at', e.at, 'role', e.role, 'school', s.name, 'kind', e.kind, 'os', e.os, 'browser', e.browser, 'city', e.city, 'country', e.country, 'is_new', e.is_new) x
        from public.device_events e left join public.schools s on s.id = e.school_id where e.at >= since order by e.at desc limit 40) t));
end $$;
revoke execute on function public.super_traffic(int) from public, anon;
grant execute on function public.super_traffic(int) to authenticated;
