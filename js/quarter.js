// Четвертная оценка (версия 0.15 «Жаңы дем»).
// Идея: одна пятёрка в начале четверти не должна «закрепиться» до конца. Итог четверти считается твёрдым, только когда
// набрано достаточно оценок, а «достаточно» зависит от длины четверти по приказу министерства (по числу учебных дней).
// Модуль без обращений к странице: чистые функции. Те же числа считает сервер (supabase/schema_v12.sql) — держите их в одном месте.
import * as Term from './termcal.js';
import { wavg, roundHalfUp, isWeekend, addDays, TYPES } from './calc.js';

export const PACE_DAYS = 7;    // одна оценка в среднем на 7 учебных дней
export const MIN_POINTS = 3;   // но не меньше трёх (даже в самой короткой четверти)
export const MAX_POINTS = 9;   // и не больше девяти (чтобы порог оставался достижимым для предметов с одним уроком в неделю)

/** Учебные дни = будни между датами включительно. Праздничные дни приказом не учитываем: календарь задаёт только четверти и каникулы. */
export function schoolDays(a, b) { let n = 0, d = a; while (d <= b) { if (!isWeekend(d)) n++; d = addDays(d, 1); } return n; }
export const needFor = days => Math.min(MAX_POINTS, Math.max(MIN_POINTS, Math.ceil(days / PACE_DAYS)));
/** Вес оценки в «баллах набора»: контрольная засчитывается как две оценки */
export const pointsOf = g => (TYPES[g.type] ? TYPES[g.type].w : 1);
export const points = gs => gs.reduce((s, g) => s + pointsOf(g), 0);

/** Какая четверть «показывается» на дату: идущая; на каникулах — только что закончившаяся; до начала года — первая.
 *  assumed=true, если календарь школы не заполнен и взят образец дат. */
export function info(date = Term.today()) {
  const lb = Term.yearLabel(date);
  let qs = Term.termsOf(lb).filter(t => t.kind === 'quarter'), assumed = false;
  if (!qs.length) { qs = Term.defaultTerms(lb).filter(t => t.kind === 'quarter'); assumed = true; }
  let q = qs.find(t => date >= t.starts && date <= t.ends), phase = 'open';
  if (!q) { const past = qs.filter(t => t.ends < date); if (past.length) { q = past[past.length - 1]; phase = 'ended'; } else { q = qs[0]; phase = 'before'; } }
  const days = schoolDays(q.starts, q.ends);
  return { year: lb, num: q.num, starts: q.starts, ends: q.ends, days, need: needFor(days), assumed, phase, name: `${q.num}-я четверть` };
}
export const inRange = (g, inf) => g.date >= inf.starts && g.date <= inf.ends;

/** Оценка за четверть по списку оценок этой четверти.
 *  status: none (оценок нет) | collect (мало оценок) | ready (достаточно, четверть идёт) | final (достаточно, четверть закончилась) | insufficient (четверть закончилась, оценок мало) */
export function evaluate(gs, inf) {
  const pts = points(gs), avg = wavg(gs), prelim = avg == null ? null : roundHalfUp(avg), need = inf.need, missing = Math.max(0, need - pts), firm = pts >= need;
  const ended = inf.phase === 'ended';
  const status = !gs.length ? 'none' : firm ? (ended ? 'final' : 'ready') : (ended ? 'insufficient' : 'collect');
  return { n: gs.length, points: pts, need, missing, avg, prelim, firm, value: firm ? prelim : null, status, ended };
}

/** Сколько ещё оценок «value» (вес 1) нужно, чтобы итог был твёрдым и не ниже target. null — недостижимо (>20). */
export function neededFor(gs, target, value, inf) {
  if (!gs.length) return null;
  let sw = 0, s = 0; gs.forEach(g => { const w = pointsOf(g); sw += w; s += w * g.value; });
  for (let n = 0; n <= 20; n++) { const ok = sw + n >= inf.need && roundHalfUp((s + value * n) / (sw + n)) >= target; if (ok) return n; }
  return null;
}

export const STATUS_RU = {
  none: 'Оценок в четверти пока нет',
  collect: 'Итог пока не определён',
  ready: 'Оценок достаточно',
  final: 'Итог четверти',
  insufficient: 'Для итога не хватило оценок',
};
export function plural(n, a, b, c) { const m = n % 100, k = n % 10; return m > 10 && m < 15 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; }

export const RULES_Q = (inf) => `Итог четверти считается как среднее с весом: контрольная ×2, остальное ×1, округление от x,5 вверх. Он становится твёрдым, когда набрано ${inf.need} ${plural(inf.need, 'балл', 'балла', 'баллов')} оценок: в ${inf.num}-й четверти ${inf.days} учебных дней, одна оценка примерно на ${PACE_DAYS} дней, контрольная считается за две. Пока оценок мало, итог показывается как предварительный.`;
