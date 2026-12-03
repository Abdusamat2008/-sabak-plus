-- SABAK+ 2.0.2 — schema_v15: открытая проверка удостоверения по QR (без входа в систему). Запускать ПОСЛЕ schema_v14.sql. Повторный запуск безопасен.
-- Любой человек, отсканировавший QR, видит ТОЛЬКО: подлинность, ФИО, класс, школу, номер и учебный год.
-- Нет: фото, посещаемости, контактов родителей, оценок, даты рождения. Полная карточка остаётся для сотрудников школы (verify_id).
-- Защита от подбора: подпись 80 бит; не более 40 запросов на одного ученика и 600 на всех за 10 минут; каждый запрос в id_verify_log (actor = null).
create or replace function public.verify_public(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare pid text; sig text; s students%rowtype; c classes%rowtype; sc schools%rowtype;
begin
  if (select count(*) from public.id_verify_log where actor is null and at > now() - interval '10 minutes') >= 600 then return public._err('too_many'); end if;
  p_token := upper(trim(coalesce(p_token, '')));
  if p_token !~ '^[A-Z0-9-]{9}\.[0-9A-F]{20}$' then return public._err('bad_token'); end if;
  pid := split_part(p_token, '.', 1); sig := lower(split_part(p_token, '.', 2));
  select * into s from public.students where public_id = pid;
  if not found then
    insert into public.id_verify_log (actor, ok, reason) values (null, false, 'public_unknown');
    return public._err('not_found');
  end if;
  if (select count(*) from public.id_verify_log where actor is null and student_id = s.id and at > now() - interval '10 minutes') >= 40 then return public._err('too_many'); end if;
  if public._qr_token(s.id) <> pid || '.' || sig then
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
