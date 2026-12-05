// Проверка удостоверений: страница по QR-ссылке (#/v/<код>), сканер камеры, ввод кода, поиск ученика. Для сотрудников школы.
import * as S from './store.js';
import * as Qr from './qr.js';
import * as V2 from './v2data.js';
import { esc, ui, head, toast, go, avatar } from './common.js';

const rerender = () => window.__render && window.__render();
const st = () => (ui.vf = ui.vf || { q: '', found: null, busy: false });
const cache = {};
const load = (key, fn) => { if (key in cache) return cache[key]; cache[key] = 'loading'; fn().then(v => { cache[key] = v; rerender(); }).catch(e => { cache[key] = { ok: false, error: 'network', msg: e.message }; rerender(); }); return 'loading'; };
export const isStaff = () => { const u = S.state().session; return !!u && (u.role === 'teacher' || u.role === 'admin' || u.role === 'super'); };

const photo = p => { const src = p ? S.photoSrc({ photo: { ok: true, path: p } }) : null; return src ? `<img class="vf-photo" src="${esc(src)}" alt="Фото ученика">` : ''; };
function resultCard(r, kind) {
  if (r === 'loading') return '<div class="card vf-res"><p class="muted">Проверяем…</p></div>';
  if (!r.ok) return `<div class="card vf-res bad" role="alert"><div class="vf-ic" aria-hidden="true">✕</div><div><b>${kind === 'card' ? 'Не удалось открыть карточку' : 'Удостоверение не подтверждено'}</b><p>${esc(r.msg || V2.ERR[r.error] || 'Ошибка проверки')}</p></div></div>`;
  const s = r.student, ok = kind !== 'card', ex = r.extra, hr = r.homeroom || (ex && ex.homeroom);
  const att = !ex || !ex.today ? '<span class="muted">отметки ещё нет</span>' : ({ p: '<b class="vf-in">в школе</b>', l: '<b class="vf-late">опоздал(а)</b>', n: '<b class="vf-out">отсутствует</b>' }[ex.today] || '—');
  return `<div class="card vf-res ${ok ? 'good' : 'info'}" role="status"><div class="vf-ic" aria-hidden="true">${ok ? '✓' : 'ℹ'}</div>
    <div class="vf-body"><b>${ok ? 'Удостоверение подлинное' : 'Карточка ученика'}</b>${ok ? '' : '<p class="muted">Это данные из школьной базы. Подлинность документа проверяется по QR-коду.</p>'}
    <div class="vf-who">${photo(s.photo_path) || avatar({ name: s.name }, 72)}<dl><dt>ФИО</dt><dd>${esc(s.name)}</dd><dt>Класс</dt><dd>${esc(s.class || '—')}</dd><dt>Школа</dt><dd>${esc(r.school.name)}${r.school.city ? ', ' + esc(r.school.city) : ''}</dd><dt>Номер</dt><dd><code>${esc(s.number)}</code></dd>${r.year ? `<dt>Учебный год</dt><dd>${esc(r.year)}</dd>` : ''}${hr ? `<dt>Классный руководитель</dt><dd>${esc(hr)}</dd>` : ''}${ex ? `<dt>Сегодня в школе</dt><dd>${att}</dd>` : ''}</dl></div>
    ${ex && ex.parents && ex.parents.length ? `<div class="vf-par"><h4>Связаться с родителями</h4><ul>${ex.parents.map(p => `<li><b>${esc(p.name)}</b>${p.relation ? ` <small class="muted">${esc(p.relation)}</small>` : ''}${p.phone ? ` <a class="btn sm" href="tel:${esc(String(p.phone).replace(/[^\d+]/g, ''))}">${esc(p.phone)}</a>` : ' <small class="muted">телефон не указан</small>'}</li>`).join('')}</ul><p class="muted small">Контакты видны только сотрудникам этой школы. Не передавайте их посторонним.</p></div>` : ''}
    ${ok ? '<p class="muted small">Проверка записана в журнал школы.</p>' : ''}</div></div>`;
}
function tools() {
  const x = st();
  const items = x.found ? (x.found.ok ? x.found.items : []) : null;
  return `<div class="card vf-tools"><h3>Проверить удостоверение</h3>
    <div class="btns"><button type="button" class="btn blue" data-act="vf-scan">Сканировать QR-код</button></div>
    <form data-form="vf-code" class="vf-row"><label class="fld"><span>Или введите код с удостоверения</span><input name="code" autocomplete="off" placeholder="ABCD-EFGH.0123456789ABCDEF0123" aria-label="Код удостоверения"></label><button class="btn" type="submit">Проверить</button></form>
    <h3 style="margin-top:22px">Найти ученика</h3>
    <form data-form="vf-find" class="vf-row"><label class="fld"><span>Фамилия, имя или номер</span><input name="q" value="${esc(x.q)}" autocomplete="off" minlength="2" aria-label="Поиск ученика"></label><button class="btn" type="submit" ${x.busy ? 'disabled' : ''}>Найти</button></form>
    ${items === null ? '' : x.found && !x.found.ok ? `<p class="errmsg" role="alert">${esc(V2.ERR[x.found.error] || 'Не удалось выполнить поиск')}</p>` : items.length ? `<ul class="vf-list">${items.map(i => `<li><a href="#/v/card/${esc(i.id)}"><b>${esc(i.name)}</b><small>${esc(i.class || '')} · ${esc(i.number)}</small></a></li>`).join('')}</ul>` : '<p class="muted">Никого не нашли. Проверьте написание.</p>'}</div>`;
}
/** Открытая страница по QR: видна всем, без входа. Только подлинность, ФИО, класс, школа, номер. Данные берутся с сервера по коду. */
const initials = n => String(n || '?').split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
let clockT = null;
function startClock() {
  if (clockT) return;
  const tick = () => { const el = document.querySelector('[data-vfclock]'); if (!el) { clearInterval(clockT); clockT = null; return; } el.textContent = new Date().toLocaleString('ru-RU', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
  clockT = setInterval(tick, 1000); tick();
}
export function publicPage(arg) {
  const tk = Qr.tokenFrom(arg), r = load('p:' + tk, () => V2.call('verify_public', { p_token: tk }));
  const u = S.state().session;
  let card;
  if (r === 'loading') card = '<div class="vfp-card vfp-load" role="status"><i class="vfp-spin" aria-hidden="true"></i><b>Проверяем удостоверение…</b><p>Сверяем подпись кода с базой школы</p></div>';
  else if (!r.ok) card = `<div class="vfp-card vfp-bad" role="alert"><div class="vfp-seal bad" aria-hidden="true">✕</div><h1>Удостоверение не подтверждено</h1><p>${esc(r.msg || V2.ERR[r.error] || 'Код не найден или повреждён.')}</p><p class="vfp-note">Не доверяйте этому документу, пока школа не подтвердит его.</p></div>`;
  else {
    const s = r.student, photoHtml = s.photo_path ? photo(s.photo_path) : '';
    card = `<div class="vfp-card vfp-ok" role="status"><div class="vfp-band"><span class="vfp-seal" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><div><b>Подлинное удостоверение</b><small>Подпись кода подтверждена сервером</small></div></div>
      <div class="vfp-who">${photoHtml || `<div class="vfp-ava" aria-hidden="true">${esc(initials(s.name))}</div>`}<div><h1>${esc(s.name)}</h1><p class="vfp-chip">${esc(s.class || 'класс не указан')}</p></div></div>
      <dl class="vfp-dl"><div><dt>Школа</dt><dd>${esc(r.school.name)}${r.school.city ? ', ' + esc(r.school.city) : ''}</dd></div><div><dt>Номер удостоверения</dt><dd><code>${esc(s.number)}</code></dd></div>${r.year ? `<div><dt>Учебный год</dt><dd>${esc(r.year)}</dd></div>` : ''}</dl>
      <div class="vfp-live"><span class="vfp-dot" aria-hidden="true"></span><div><small>Проверено сейчас</small><b data-vfclock>—</b></div></div>
      <p class="vfp-note">Время на странице идёт в реальном времени: так отличают живую проверку от скриншота. Сверьте лицо с фото на самом удостоверении.</p></div>`;
    setTimeout(startClock, 0);
  }
  const staff = u ? '' : `<p class="vfp-foot">Вы сотрудник школы? <button class="link" data-act="vf-login" data-tk="${esc(tk)}">Войдите</button>, чтобы увидеть полную карточку.</p>`;
  return `<main class="vfp"><header class="vfp-top"><a href="/" aria-label="SABAK+ — на главную"><img src="/img/logo-mark-96.png" alt="" width="32" height="32"><b>SABAK<i>+</i></b></a><span>Проверка школьного удостоверения</span></header>${card}<div class="vfp-actions"><button class="btn" data-act="vf-scan">Сканировать другой QR</button><a class="btn line" href="/">О SABAK+</a></div>${staff}<p class="vfp-foot small">Открытая проверка показывает только подлинность, ФИО, класс, школу и номер. Контакты и оценки здесь не видны.</p></main>`;
}
export function page(arg) {
  if (!isStaff()) return `${head('Проверка удостоверения', 'для сотрудников школы', '')}<div class="card empty"><p>Проверять удостоверения могут только сотрудники школы. Войдите в аккаунт учителя или администрации.</p></div>`;
  let res = '';
  if (arg && arg.startsWith('card/')) { const id = arg.slice(5); res = resultCard(load('card:' + id, () => V2.call('staff_student_card', { p_sid: id })), 'card'); }
  else if (arg) { const tk = Qr.tokenFrom(arg); res = resultCard(load('v:' + tk, () => V2.call('verify_id', { p_token: tk })), 'verify'); }
  return `${head('Проверка удостоверения', 'QR-код и поиск ученика', '')}${res}${tools()}`;
}
export async function act(a, el) {
  if (a === 'vf-login') { remember(el.dataset.tk); ui.vfAuth = true; rerender(); return true; }
  if (a === 'vf-scan') {
    try { await Qr.scan(tk => { delete cache['v:' + tk]; go('v/' + tk); }); } catch (e) { toast(e.message, 'warn'); }
    return true;
  }
  return false;
}
export async function submit(f, fd) {
  if (f.dataset.form === 'vf-code') {
    const tk = Qr.tokenFrom(fd.get('code')); if (!tk) { toast('Введите код с удостоверения', 'warn'); return true; }
    delete cache['v:' + tk]; go('v/' + tk); return true;
  }
  if (f.dataset.form === 'vf-find') {
    const x = st(); x.q = String(fd.get('q') || '').trim(); x.busy = true; rerender();
    x.found = await V2.call('search_students', { p_q: x.q }); x.busy = false; rerender(); return true;
  }
  return false;
}
/** Если человек открыл QR-ссылку до входа — после входа вернуть его на проверку */
export const PEND = 'sabak.pendv';
export function remember(token) { try { sessionStorage.setItem(PEND, token); } catch {} }
export function takePending() { try { const v = sessionStorage.getItem(PEND); if (v) { sessionStorage.removeItem(PEND); ui.vfAuth = false; } return v; } catch { return null; } }
