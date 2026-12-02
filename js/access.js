// Автодоступ: после добавления ученика сразу показываем ключ ученика, ключ родителя и ссылки для входа. Пароли никому не отправляются:
// ключ одноразовый, пароль человек задаёт сам при регистрации.
import * as S from './store.js';
import * as V2 from './v2data.js';
import { esc, ui, toast } from './common.js';

const rerender = () => window.__render && window.__render();
const store = () => (ui.acc = ui.acc || {});
const fmtDate = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); };
const join = (role, code) => `${location.origin}/#/join/${role}/${code}`;

export async function fetchKeys(sid, tries = 1) {
  const x = store(); x[sid] = { ...(x[sid] || {}), busy: true }; rerender();
  for (let i = 0; i < tries; i++) {
    const r = await V2.call('student_access', { p_sid: sid });
    if (r.ok) { x[sid] = { busy: false, r }; rerender(); return r; }
    if (r.error !== 'forbidden' || i === tries - 1) { x[sid] = { busy: false, err: r.error }; rerender(); return r; }
    await new Promise(ok => setTimeout(ok, 2500));       // ученик ещё не дошёл до сервера (очередь синхронизации)
  }
}
export function panel(sid) {
  if (!sid) return '';
  const st = S.state().students.find(s => s.id === sid), x = store()[sid] || {};
  const name = st ? st.name : 'ученик';
  if (x.busy) return `<div class="card acc-card"><p class="muted">Готовим доступ для ${esc(name)}…</p></div>`;
  if (x.err) return `<div class="card acc-card"><b>Доступ: ${esc(name)}</b><p class="errmsg" role="alert">${esc(x.err === 'forbidden' ? 'Ученик ещё не синхронизирован с сервером или у вас нет прав. Подождите минуту и повторите.' : (V2.ERR[x.err] || 'Не удалось выдать доступ'))}</p><div class="btns"><button class="btn" data-act="acc-get" data-sid="${esc(sid)}">Повторить</button></div></div>`;
  if (!x.r) return `<div class="card acc-card"><b>Доступ: ${esc(name)}</b><p class="muted">Ключи ученика и родителя, а также ссылки для входа.</p><div class="btns"><button class="btn blue" data-act="acc-get" data-sid="${esc(sid)}">Показать ключи</button></div></div>`;
  const r = x.r, row = (who, code, exp, role) => `<div class="acc-row"><div><small>${who}</small><b class="acc-code">${esc(code)}</b><small>Действует до ${esc(fmtDate(exp))}, использовать можно один раз</small></div>
    <div class="btns"><button class="btn sm" data-act="acc-copy" data-text="${esc(code)}">Скопировать ключ</button><button class="btn sm ghost" data-act="acc-copy" data-text="${esc(join(role, code))}">Скопировать ссылку</button></div></div>`;
  return `<div class="card acc-card"><div class="acc-h"><b>Доступ для ${esc(r.student_name || name)}</b>${r.number ? `<small>Номер удостоверения: <code>${esc(r.number)}</code></small>` : ''}</div>
    ${row('Ключ ученика', r.student_code, r.student_expires, 'student')}${row('Ключ родителя', r.parent_code, r.parent_expires, 'parent')}
    <p class="muted small">Передайте ключ лично или ссылкой. Человек откроет ссылку, задаст свой пароль и получит доступ. Постоянные пароли мы не создаём и не отправляем. QR-удостоверение ученика появится у него в разделе «Удостоверение».</p></div>`;
}
export async function act(a, el) {
  if (a === 'acc-get') { await fetchKeys(el.dataset.sid); return true; }
  if (a === 'acc-open') { ui.accOpen = ui.accOpen === el.dataset.sid ? null : el.dataset.sid; if (ui.accOpen && !(store()[ui.accOpen] || {}).r) fetchKeys(ui.accOpen); else rerender(); return true; }
  if (a === 'acc-copy') { try { await navigator.clipboard.writeText(el.dataset.text); toast('Скопировано', 'ok'); } catch { toast('Не удалось скопировать: выделите текст вручную', 'warn'); } return true; }
  return false;
}
