// Директор (2.0): разделы «Классы», «Предметы», «Посещаемость» с поиском, фильтром и сортировкой. Считает по тем же данным, что и «Обзор».
import * as S from './store.js';
import * as An from './analytics.js';
import { esc, ui, head, go } from './common.js';
import { fmt1 } from './calc.js';

const rerender = () => window.__render && window.__render();
const X = () => (ui.dir = ui.dir || { q: '', sort: 'name', cls: '' });
const pc = v => v == null ? '—' : Math.round(v * 100) + '%';
const num = v => v == null ? '—' : fmt1(v);
const tone = (v, good, bad) => v == null ? '' : v >= good ? 'okc' : v < bad ? 'badc' : '';
const ctl = (opts, key, extra = '') => { const x = X(); return `<div class="card"><div class="frow2"><label class="fld"><span>Поиск</span><input data-dir="q" value="${esc(x.q)}" placeholder="Начните вводить" autocomplete="off" aria-label="Поиск"></label>
  <label class="fld"><span>Сортировка</span><select data-dir="sort">${opts.map(([v, n]) => `<option value="${v}" ${x.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${extra}</div></div>`; };
const sortBy = (rows, key, dir = 1) => rows.sort((a, b) => { const A = a[key], B = b[key]; if (A == null && B == null) return 0; if (A == null) return 1; if (B == null) return -1; return typeof A === 'string' ? A.localeCompare(B, 'ru') * dir : (A - B) * dir; });

export function classesPage() {
  const st = S.state(), x = X(), q = x.q.trim().toLowerCase();
  if (!['name', 'avg', 'att', 'risk', 'n'].includes(x.sort)) x.sort = 'name';
  let rows = st.classes.map(c => { const a = An.scope({ cls: c.name }), hr = st.staff.find(z => z.id === c.homeroom); return { name: c.name, hr: hr ? hr.name : 'не назначен', n: a.nStudents, avg: a.avg, att: a.att, quality: a.quality, risk: a.risk.length }; });
  rows = rows.filter(r => !q || (r.name + ' ' + r.hr).toLowerCase().includes(q));
  sortBy(rows, x.sort, x.sort === 'name' ? 1 : -1);
  return `${head('Классы', `${rows.length} из ${st.classes.length}`, 'Успеваемость и посещаемость по классам')}
  ${ctl([['name', 'По названию'], ['avg', 'По среднему баллу'], ['att', 'По посещаемости'], ['risk', 'По группе внимания'], ['n', 'По числу учеников']], 'sort')}
  <div class="card">${rows.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Класс</th><th>Кл. руководитель</th><th>Учеников</th><th>Ср. балл</th><th>Качество</th><th>Посещаемость</th><th>Внимание</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.name)}</b></td><td>${esc(r.hr)}</td><td>${r.n}</td><td class="${tone(r.avg, 4, 3.4)}">${num(r.avg)}</td><td>${r.quality == null ? '—' : r.quality + '%'}</td><td class="${tone(r.att, .92, .85)}">${pc(r.att)}</td><td>${r.risk ? `<b class="badc">${r.risk}</b>` : '0'}</td><td><button class="btn sm ghost" data-act="dir-open" data-cls="${esc(r.name)}">Открыть</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Классов не найдено.</p>'}</div>`;
}
export function subjectsPage() {
  const x = X(), q = x.q.trim().toLowerCase(), a = An.scope({ cls: x.cls || null });
  if (!['name', 'avg', 'quality', 'n'].includes(x.sort)) x.sort = 'name';
  let rows = a.bySubject.map(s => ({ name: s.name, avg: s.avg, quality: s.quality, success: s.success, n: s.n })).filter(r => !q || r.name.toLowerCase().includes(q));
  sortBy(rows, x.sort, x.sort === 'name' ? 1 : -1);
  const cls = `<label class="fld"><span>Класс</span><select data-dir="cls"><option value="">Вся школа</option>${S.state().classes.map(c => `<option ${x.cls === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`;
  return `${head('Предметы', x.cls || 'вся школа', 'Средний балл и качество знаний по предметам')}
  ${ctl([['name', 'По названию'], ['avg', 'По среднему баллу'], ['quality', 'По качеству знаний'], ['n', 'По числу итогов']], 'sort', cls)}
  <div class="card">${rows.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Предмет</th><th>Итогов</th><th>Ср. балл</th><th>Качество знаний</th><th>Успеваемость</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.name)}</b></td><td>${r.n}</td><td class="${tone(r.avg, 4, 3.4)}">${num(r.avg)}</td><td>${r.quality == null ? '—' : r.quality + '%'}</td><td>${r.success == null ? '—' : r.success + '%'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">По выбранным условиям данных нет.</p>'}</div>`;
}
export function attendancePage() {
  const x = X(), q = x.q.trim().toLowerCase(), st = S.state();
  if (!['name', 'att', 'cls'].includes(x.sort)) x.sort = 'att';
  const a = An.scope({ cls: x.cls || null });
  let rows = a.perStudent.map(p => ({ id: p.id, name: p.name, cls: p.cls, att: p.att })).filter(r => r.att != null && (!q || (r.name + ' ' + r.cls).toLowerCase().includes(q)));
  sortBy(rows, x.sort, x.sort === 'att' ? 1 : 1);
  const byCls = st.classes.map(c => { const s = An.scope({ cls: c.name }); return { name: c.name, att: s.att }; }).filter(r => r.att != null);
  const cls = `<label class="fld"><span>Класс</span><select data-dir="cls"><option value="">Вся школа</option>${st.classes.map(c => `<option ${x.cls === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`;
  return `${head('Посещаемость', x.cls || 'вся школа', 'За последние 14 учебных дней')}
  <div class="kpis"><div class="kpi"><small>Средняя по выбору</small><b>${pc(a.att)}</b></div>${byCls.map(r => `<div class="kpi"><small>${esc(r.name)}</small><b class="${tone(r.att, .92, .85)}">${pc(r.att)}</b></div>`).join('')}</div>
  ${ctl([['att', 'Сначала с низкой'], ['name', 'По фамилии'], ['cls', 'По классу']], 'sort', cls)}
  <div class="card">${rows.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Ученик</th><th>Класс</th><th>Посещаемость</th><th>Статус</th></tr></thead><tbody>${rows.slice(0, 60).map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.cls)}</td><td class="${tone(r.att, .92, .85)}">${pc(r.att)}</td><td>${r.att < .8 ? '<b class="badc">Нужна беседа</b>' : r.att < .9 ? 'Следить' : 'Норма'}</td></tr>`).join('')}</tbody></table></div>${rows.length > 60 ? `<p class="muted">Показаны первые 60 из ${rows.length}. Уточните поиск или класс.</p>` : ''}` : '<p class="muted">Отметок посещаемости пока нет.</p>'}</div>`;
}
export function onChange(el) {
  const k = el.dataset && el.dataset.dir; if (!k) return false;
  X()[k] = el.value; rerender(); return true;
}
export async function act(a, el) {
  if (a === 'dir-open') { ui.cls = el.dataset.cls; go('admin'); return true; }
  return false;
}
// поиск без потери фокуса: перерисовываем только при вводе, возвращая курсор
document.addEventListener('input', e => {
  const t = e.target; if (!t || !t.dataset || t.dataset.dir !== 'q') return;
  X().q = t.value; const pos = t.selectionStart; rerender();
  const n = document.querySelector('input[data-dir=q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch {} }
});
