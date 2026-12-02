-- SABAK+ 2.0 «Жаңы дем 2.0» — schema_v13 (после v12; повторный запуск безопасен)
--  * у каждого ученика постоянный публичный номер (public_id) и секрет QR (хранится отдельно, через API недоступен);
--  * QR несёт только подписанный токен, без персональных данных; проверяет сотрудник школы (verify_id);
--  * поиск учеников для сотрудников (search_students);
--  * родитель привязывает ещё одного ребёнка по ключу школы (link_child);
--  * автодоступ: student_access выдаёт/возвращает ключи ученика и родителя.

-- 1) Номера и секреты
alter table public.students add column if not exists public_id text;
create unique index if not exists students_public_id_key on public.students (public_id);

create table if not exists public.student_qr (
  student_id uuid primary key references public.students(id) on delete cascade,
  secret text not null,
  rotated_at timestamptz not null default now()
);
alter table public.student_qr enable row level security;      -- политик нет: таблица недоступна через API, только через функции

create table if not exists public.id_verify_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid,
  school_id uuid,
  student_id uuid,
  ok boolean not null,
  reason text
);
create index if not exists id_verify_log_actor on public.id_verify_log (actor, at);
alter table public.id_verify_log enable row level security;

create or replace function public._new_public_id() returns text language plpgsql volatile as $$
declare v text;
begin
  loop
    v := public._rand_code(4) || '-' || public._rand_code(4);
    exit when not exists (select 1 from public.students where public_id = v);
  end loop;
  return v;
end $$;
create or replace function public._new_qr_secret() returns text language sql volatile as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;

create or replace function public._students_ids() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.public_id is null then new.public_id := public._new_public_id(); end if;
  return new;
end $$;
drop trigger if exists students_ids_bi on public.students;
create trigger students_ids_bi before insert on public.students for each row execute function public._students_ids();

create or replace function public._students_qr() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.student_qr (student_id, secret) values (new.id, public._new_qr_secret()) on conflict do nothing;
  return new;
end $$;
drop trigger if exists students_qr_ai on public.students;
create trigger students_qr_ai after insert on public.students for each row execute function public._students_qr();

-- существующие ученики
do $$ declare r record; begin
  for r in select id from public.students where public_id is null loop
    update public.students set public_id = public._new_public_id() where id = r.id;
  end loop;
  insert into public.student_qr (student_id, secret) select s.id, public._new_qr_secret() from public.students s
    where not exists (select 1 from public.student_qr q where q.student_id = s.id);
end $$;

-- 2) Токен QR = номер + подпись (первые 20 hex sha256 от «номер:секрет»). Без секрета подделать нельзя.
create or replace function public._qr_token(p_sid uuid) returns text language sql stable security definer set search_path = public as $$
  select s.public_id || '.' || substr(encode(sha256(convert_to(s.public_id || ':' || q.secret, 'UTF8')), 'hex'), 1, 20)
  from public.students s join public.student_qr q on q.student_id = s.id where s.id = p_sid $$;
revoke execute on function public._qr_token(uuid) from public, anon, authenticated;

-- 3) Удостоверение: добавляем номер и токен QR (видит тот, кто видит ученика)
create or replace function public.id_card(p_sid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s students%rowtype; sc schools%rowtype; c classes%rowtype;
begin
  if not public.can_see_student(p_sid) then return public._err('forbidden'); end if;
  select * into s from students where id = p_sid; select * into sc from schools where id = s.school_id; select * into c from classes where id = s.class_id;
  return jsonb_build_object('ok', true,
    'school', jsonb_build_object('name', sc.name, 'city', sc.city, 'code', sc.code),
    'student', jsonb_build_object('id', s.id, 'name', s.full_name, 'birth', s.birth_date, 'gender', s.gender, 'class', c.name, 'grade', c.grade, 'photo_path', s.photo_path,
       'number', s.public_id),
    'qr', public._qr_token(s.id),
    'homeroom', (select jsonb_build_object('name', p.full_name, 'phone', p.phone) from profiles p where p.id = c.homeroom_id),
    'parents', (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'phone', p.phone, 'rel', ps.relation) order by p.full_name), '[]'::jsonb)
                from parent_students ps join profiles p on p.id = ps.parent_id where ps.student_id = s.id),
    'year', public._year_label_of(public._today()));
end $$;
revoke execute on function public.id_card(uuid) from public, anon;
grant execute on function public.id_card(uuid) to authenticated;

-- 4) Проверка удостоверения сотрудником своей школы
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
    'year', public._year_label_of(public._today()));
end $$;
revoke execute on function public.verify_id(text) from public, anon;
grant execute on function public.verify_id(text) to authenticated;

-- 5) Поиск учеников сотрудниками своей школы
create or replace function public.search_students(p_q text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := trim(coalesce(p_q, ''));
begin
  if auth.uid() is null or not public.is_staff() then return public._err('forbidden'); end if;
  if length(q) < 2 then return jsonb_build_object('ok', true, 'items', '[]'::jsonb); end if;
  q := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  return jsonb_build_object('ok', true, 'items', (
    select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select jsonb_build_object('id', s.id, 'name', s.full_name, 'class', c.name, 'number', s.public_id) x
      from public.students s left join public.classes c on c.id = s.class_id
      where s.school_id = public.my_school() and (s.full_name ilike '%' || q || '%' or s.public_id ilike q || '%')
      order by s.full_name limit 20) t));
end $$;
revoke execute on function public.search_students(text) from public, anon;
grant execute on function public.search_students(text) to authenticated;

-- 6) Классный руководитель/директор перевыпускает QR (старый перестаёт работать)
create or replace function public.qr_rotate(p_sid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.student_school(p_sid) is distinct from public.my_school() or not (public.is_admin() or public.is_homeroom_of(p_sid)) then return public._err('forbidden'); end if;
  update public.student_qr set secret = public._new_qr_secret(), rotated_at = now() where student_id = p_sid;
  perform public.log_audit('qr.rotated', jsonb_build_object('student', p_sid));
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.qr_rotate(uuid) from public, anon;
grant execute on function public.qr_rotate(uuid) to authenticated;

-- 7) Родитель привязывает ещё одного ребёнка. Подтверждение связи — ключ, который школа выдала именно на этого ребёнка.
create or replace function public.link_child(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare i public.invites%rowtype; me public.profiles%rowtype; digits text; stu public.students%rowtype;
begin
  if auth.uid() is null then return public._err('auth'); end if;
  select * into me from public.profiles where id = auth.uid() and status = 'active';
  if not found or me.role <> 'parent' then return public._err('forbidden'); end if;
  if public._too_many() then return public._err('too_many'); end if;
  select * into i from public.invites where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found or i.revoked or i.role <> 'parent' then return public._fail('bad_code'); end if;
  if i.expires_at < now() then return public._fail('expired'); end if;
  if i.uses >= i.max_uses then return public._fail('used'); end if;
  if i.school_id <> me.school_id then return public._fail('other_school'); end if;
  if i.bind_tail is not null then
    digits := regexp_replace(coalesce(me.phone, ''), '\D', '', 'g');
    if right(digits, length(i.bind_tail)) <> i.bind_tail then return public._fail('phone_mismatch'); end if;
  end if;
  select * into stu from public.students where id = i.student_id;
  if not found then return public._fail('bad_code'); end if;
  if exists (select 1 from public.parent_students where parent_id = me.id and student_id = stu.id) then return public._err('already_linked'); end if;
  if (select count(*) from public.parent_students where parent_id = me.id) >= 8 then return public._err('too_many_children'); end if;
  insert into public.parent_students (parent_id, student_id, school_id, relation) values (me.id, stu.id, me.school_id, coalesce(me.extra ->> 'relation', 'parent'));
  update public.invites set uses = uses + 1 where id = i.id;
  insert into public.invite_attempts (user_id, ok) values (me.id, true);
  insert into public.audit_log (school_id, actor, action, details)
  values (me.school_id, me.id, 'parent.child_linked', jsonb_build_object('student', stu.id, 'by_invite', i.id));
  return jsonb_build_object('ok', true, 'student_id', stu.id, 'student_name', stu.full_name);
end $$;
revoke execute on function public.link_child(text) from public, anon;
grant execute on function public.link_child(text) to authenticated;

-- 8) Автодоступ: возвращает действующие ключи ученика и родителя, недостающие создаёт. Пароли никому не рассылаются:
--    ключ одноразовый, человек сам задаёт пароль при регистрации.
create or replace function public.student_access(p_sid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare sk text; pk text; sd jsonb; pd jsonb; r jsonb; sx timestamptz; px timestamptz;
begin
  if public.student_school(p_sid) is distinct from public.my_school() or not (public.is_admin() or public.is_homeroom_of(p_sid)) then return public._err('forbidden'); end if;
  select code, expires_at into sk, sx from public.invites where student_id = p_sid and role = 'student' and not revoked and uses < max_uses and expires_at > now() order by created_at desc limit 1;
  if sk is null then
    r := public.create_invite('student', null, p_sid);
    if not coalesce((r ->> 'ok')::boolean, false) then return r; end if;
    sk := r ->> 'code'; sx := now() + make_interval(days => (r ->> 'expires_in_days')::int);
  end if;
  select code, expires_at into pk, px from public.invites where student_id = p_sid and role = 'parent' and not revoked and uses < max_uses and expires_at > now() order by created_at desc limit 1;
  if pk is null then
    r := public.create_invite('parent', null, p_sid);
    if not coalesce((r ->> 'ok')::boolean, false) then return r; end if;
    pk := r ->> 'code'; px := now() + make_interval(days => (r ->> 'expires_in_days')::int);
  end if;
  return jsonb_build_object('ok', true, 'student_code', sk, 'student_expires', sx, 'parent_code', pk, 'parent_expires', px,
    'student_name', (select full_name from public.students where id = p_sid), 'number', (select public_id from public.students where id = p_sid));
end $$;
revoke execute on function public.student_access(uuid) from public, anon;
grant execute on function public.student_access(uuid) to authenticated;

-- 9) Карточка ученика для сотрудника школы (из результатов поиска): только разрешённые данные, без контактов родителей и без QR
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
    'year', public._year_label_of(public._today()));
end $$;
revoke execute on function public.staff_student_card(uuid) from public, anon;
grant execute on function public.staff_student_card(uuid) to authenticated;

-- 10) Суперадмин: управление школой изнутри. Все изменения пишутся в журнал.
create or replace function public.super_school_people(p_school uuid, p_role text default null, p_q text default null) returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare q text := '%' || lower(trim(coalesce(p_q, ''))) || '%';
begin
  perform public._need_super();
  if p_role = 'student' then
    return jsonb_build_object('ok', true, 'kind', 'students', 'rows', coalesce((
      select jsonb_agg(x) from (select jsonb_build_object('id', s.id, 'name', s.full_name, 'class', c.name, 'number', s.public_id, 'has_account', s.profile_id is not null) x
        from public.students s left join public.classes c on c.id = s.class_id
        where s.school_id = p_school and lower(s.full_name) like q order by c.name, s.full_name limit 300) t), '[]'::jsonb));
  end if;
  return jsonb_build_object('ok', true, 'kind', 'users', 'rows', coalesce((
    select jsonb_agg(x) from (select jsonb_build_object('id', p.id, 'name', p.full_name, 'role', p.role, 'status', p.status, 'phone', p.phone, 'email', u.email) x
      from public.profiles p left join auth.users u on u.id = p.id
      where p.school_id = p_school and p.role <> 'superadmin' and (p_role is null or p.role = p_role) and (lower(p.full_name) like q or lower(coalesce(u.email, '')) like q)
      order by p.role, p.full_name limit 300) t), '[]'::jsonb));
end $$;
grant execute on function public.super_school_people(uuid, text, text) to authenticated;

create or replace function public.super_school_classes(p_school uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_super();
  return jsonb_build_object('ok', true, 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'grade', c.grade, 'homeroom', (select full_name from public.profiles where id = c.homeroom_id),
     'students', (select count(*) from public.students s where s.class_id = c.id)) order by c.grade, c.name) from public.classes c where c.school_id = p_school), '[]'::jsonb));
end $$;
grant execute on function public.super_school_classes(uuid) to authenticated;

create or replace function public.super_user_role(p_user uuid, p_role text) returns jsonb language plpgsql security definer set search_path = public as $$
declare pr public.profiles%rowtype;
begin
  perform public._need_super();
  if p_role not in ('teacher', 'deputy', 'director') then return public._err('bad_role'); end if;
  select * into pr from public.profiles where id = p_user;
  if not found or pr.role not in ('teacher', 'deputy', 'director') then return public._err('not_allowed'); end if;   -- родителей и учеников роль менять нельзя
  if pr.role = 'director' and p_role <> 'director' and (select count(*) from public.profiles where school_id = pr.school_id and role = 'director' and status = 'active') < 2 then return public._err('last_director'); end if;
  update public.profiles set role = p_role where id = p_user;
  perform public._slog(pr.school_id, 'super.role_changed', jsonb_build_object('user', pr.full_name, 'from', pr.role, 'to', p_role));
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.super_user_role(uuid, text) to authenticated;

-- Восстановление доступа: отдаёт почту, на которую клиент отправит письмо для смены пароля (пароль суперадмин не видит и не задаёт)
create or replace function public.super_user_recover(p_user uuid) returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare em text; pr public.profiles%rowtype;
begin
  perform public._need_super();
  select * into pr from public.profiles where id = p_user; if not found or pr.role = 'superadmin' then return public._err('not_allowed'); end if;
  select email into em from auth.users where id = p_user; if em is null then return public._err('no_email'); end if;
  perform public._slog(pr.school_id, 'super.recovery_sent', jsonb_build_object('user', pr.full_name, 'role', pr.role));
  return jsonb_build_object('ok', true, 'email', em);
end $$;
grant execute on function public.super_user_recover(uuid) to authenticated;

-- Приглашение сотрудника в любую школу (учитель / завуч)
create or replace function public.super_invite(p_school uuid, p_role text, p_days int default 3) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  perform public._need_super();
  if p_role not in ('teacher', 'deputy') then return public._err('bad_role'); end if;
  if not exists (select 1 from public.schools where id = p_school) then return public._err('not_found'); end if;
  loop
    v_code := public._rand_code(4) || '-' || public._rand_code(4) || '-' || public._rand_code(4);
    exit when not exists (select 1 from public.invites i2 where i2.code = v_code);
  end loop;
  insert into public.invites (school_id, code, role, created_by, expires_at, max_uses) values (p_school, v_code, p_role, auth.uid(), now() + make_interval(days => greatest(1, least(coalesce(p_days, 3), 14))), 1);
  perform public._slog(p_school, 'super.invite_created', jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true, 'code', v_code);
end $$;
grant execute on function public.super_invite(uuid, text, int) to authenticated;
