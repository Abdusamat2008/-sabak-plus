-- SABAK+ v0.15 «Жаңы дем». Запускать в Supabase → SQL Editor целиком, один раз (повторный запуск безопасен).

-- 1) Новые причины оценки: «опоздал», «пропуск», «телефон», «нет формы».
--    Для «2» причина обязательна (триггер из schema_v6), для «3» — по желанию учителя (триггер её сохраняет, для «4» и «5» очищает).
alter table public.grades drop constraint if exists grades_reason_chk;
alter table public.grades add constraint grades_reason_chk check (reason is null or reason in
  ('no_hw','discipline','unprepared','weak_answer','test_fail','cheating','no_supplies','not_submitted','other',
   'late','skipped','phone','no_uniform'));

-- 2) Порог для итога четверти.
--    need = от 3 до 9 баллов: ceil(учебных дней в четверти / 7). Контрольная = 2 балла, остальные оценки = 1.
--    Те же числа считает js/quarter.js (PACE_DAYS = 7, MIN = 3, MAX = 9). Меняете там — меняйте здесь.
create or replace function public._q_need(p_start date, p_end date) returns int language sql immutable as $$
  select least(9, greatest(3, ceil(
    (select count(*) from generate_series(p_start, p_end, interval '1 day') d where extract(isodow from d) < 6) / 7.0)::int));
$$;

-- 3) Архив четверти: итог (final) выставляется, только если набрано достаточно баллов. Иначе final = NULL («итог не выставлен»),
--    среднее (avg) при этом сохраняется. Учитель/директор может выставить итог вручную в табеле.
create or replace function public._quarter_archive_do(p_school uuid, p_year text, p_q int) returns jsonb language plpgsql security definer set search_path = public as $$
declare t academic_terms%rowtype; cnt int; need int;
begin
  select * into t from academic_terms where year_label = p_year and kind = 'quarter' and num = p_q;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_term'); end if;
  if exists (select 1 from quarter_runs where school_id = p_school and year_label = p_year and quarter = p_q) then return jsonb_build_object('ok', true, 'skipped', 'exists'); end if;
  need := public._q_need(t.starts, t.ends);
  insert into quarter_archive (school_id, year_label, quarter, class_id, class_name, student_id, student_name, subject_id, grades, n, avg, final)
  select p_school, p_year, p_q, s.class_id, c.name, s.id, s.full_name, g.subject_id,
         jsonb_agg(jsonb_build_array(g.value, g.type, g.date, g.topic) order by g.date, g.created_at), count(*),
         round(sum(g.value * (case when g.type = 'test' then 2 else 1 end))::numeric / sum(case when g.type = 'test' then 2 else 1 end), 2),
         case when sum(case when g.type = 'test' then 2 else 1 end) >= need
              then floor(sum(g.value * (case when g.type = 'test' then 2 else 1 end))::numeric / sum(case when g.type = 'test' then 2 else 1 end) + 0.5 + 1e-9)::smallint
              else null end
  from grades g join students s on s.id = g.student_id left join classes c on c.id = s.class_id
  where g.school_id = p_school and g.date between t.starts and t.ends
  group by s.class_id, c.name, s.id, s.full_name, g.subject_id
  on conflict do nothing;
  get diagnostics cnt = row_count;
  update quarter_archive q set att = (select jsonb_build_object('p', count(*) filter (where a.status = 'p'), 'n', count(*) filter (where a.status = 'n'), 'l', count(*) filter (where a.status = 'l'))
      from attendance a where a.student_id = q.student_id and a.date between t.starts and t.ends)
    where q.school_id = p_school and q.year_label = p_year and q.quarter = p_q;
  insert into quarter_runs (school_id, year_label, quarter, stats) values (p_school, p_year, p_q, jsonb_build_object('rows', cnt, 'need', need));
  insert into audit_log (school_id, actor, action, details) values (p_school, auth.uid(), 'quarter.archived', jsonb_build_object('year', p_year, 'quarter', p_q, 'rows', cnt, 'need', need));
  return jsonb_build_object('ok', true, 'rows', cnt, 'need', need);
end $$;
revoke execute on function public._quarter_archive_do(uuid, text, int) from public, anon, authenticated;
