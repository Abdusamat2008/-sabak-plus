// Печать школы: загрузка, очистка и сохранение. Админ школы загружает фото или скан оттиска, браузер делает из него чистый PNG с прозрачным фоном.
import * as S from './store.js';
import * as V from './v9data.js';
import * as FX from './sealfx.js';
import * as IdCard from './idcard.js';
import { esc, ui, head, toast } from './common.js';

const rerender = () => window.__render && window.__render();
const X = () => (ui.seal = ui.seal || { work: null, res: null, report: null, prev: '', sens: 0, sharp: 1, ink: 'auto', ok: false, busy: false, err: '', cur: undefined, loading: false, name: '' });
const isAdmin = () => (S.state().session || {}).role === 'admin';

async function loadCur() {
  const x = X(); if (x.cur !== undefined || x.loading) return; x.loading = true;
  try { const r = await V.call('school_seal_get'); x.cur = r && r.ok && r.seal ? r.seal : null; } catch { x.cur = null; }
  x.loading = false; rerender();
}
function run() {
  const x = X(); if (!x.work) return;
  try {
    const r = FX.processSeal(x.work, { sens: x.sens, sharp: x.sharp, ink: x.ink });
    x.res = r.canvas; x.report = r.report; x.prev = r.canvas ? r.canvas.toDataURL('image/png') : ''; x.err = '';
  } catch (e) { x.res = null; x.report = null; x.prev = ''; x.err = e.message || 'Не удалось обработать изображение'; }
}
const lvl = { good: ['ok', 'Печать получилась хорошо'], warn: ['warn', 'Печать подойдёт, но её можно улучшить'], bad: ['bad', 'Печать лучше переснять'] };
const mock = img => `<div class="sl-mock"><svg viewBox="0 0 330 210" aria-hidden="true"><rect width="330" height="210" rx="14" fill="#fff" stroke="#b9c3d2"/><rect x="14" y="16" width="64" height="80" rx="8" fill="#e6ebf2"/><rect x="92" y="20" width="130" height="9" rx="4" fill="#c9d1dc"/><rect x="92" y="40" width="96" height="7" rx="3" fill="#dde3ec"/><rect x="92" y="58" width="150" height="7" rx="3" fill="#dde3ec"/><rect x="92" y="76" width="110" height="7" rx="3" fill="#dde3ec"/><rect x="92" y="130" width="200" height="7" rx="3" fill="#dde3ec"/><rect x="92" y="148" width="170" height="7" rx="3" fill="#dde3ec"/><image href="${img}" x="22" y="106" width="86" height="86" transform="rotate(-5 65 149)" style="mix-blend-mode:multiply" opacity=".92"/></svg></div>`;

export function page() {
  const x = X(), u = S.state().session || {};
  if (!isAdmin()) return `${head('Печать', 'школы', '')}<div class="card empty"><p>Печать школы загружает администратор школы.</p></div>`;
  loadCur();
  const cur = x.cur ? `data:image/png;base64,${x.cur.png}` : '';
  const rep = x.report, L = rep && rep.ok ? lvl[rep.level] : null;
  return `${head('Печать', 'школы', 'Она появится на электронных удостоверениях')}
  <section class="card sl-now"><h3>Сейчас на удостоверениях</h3>
    ${x.cur === undefined ? '<p class="muted">Загружаем…</p>' : x.cur ? `<div class="sl-row"><div class="sl-checker"><img src="${cur}" alt="Печать школы" width="120" height="120"></div><div><p>Загружена ваша печать.</p><button class="btn ghost" data-act="seal-del">Убрать и вернуть автоматическую</button></div></div>` : '<p class="muted">Своей печати нет: на удостоверении рисуется автоматическая с названием школы. Загрузите настоящую, чтобы документ выглядел как у вашей школы.</p>'}
  </section>
  <section class="card sl-how"><h3>Как подготовить печать</h3>
    <ol class="sl-steps">
      <li><b>Лист и чернила.</b> Чистый белый лист без линеек. Подушка со свежей краской: синей, фиолетовой или чёрной.</li>
      <li><b>Один чёткий оттиск.</b> Прижмите печать ровно, без качания. Подождите полминуты, пока краска высохнет, чтобы не смазалась.</li>
      <li><b>Фото при дневном свете.</b> Положите лист на стол у окна, без вспышки и без теней от руки или телефона. Держите телефон ровно над листом, параллельно ему.</li>
      <li><b>Крупно.</b> Печать должна занимать две трети кадра. Вокруг оставьте чистый белый фон. Снимите в самом высоком качестве камеры.</li>
      <li><b>Или отсканируйте.</b> Сканер даёт самый ровный результат: цветной режим, 600 dpi, формат PNG или JPG.</li>
      <li><b>Если печать есть в векторе</b> (файл из макета, CDR, AI, PDF), экспортируйте её в PNG шириной 2000 px с прозрачным фоном и загрузите файл как есть.</li>
    </ol>
    <p class="muted">Подходят PNG, JPG и WEBP до 15 МБ. На сервере хранится готовый PNG с прозрачным фоном, не больше 400 КБ. Загружайте печать только своей школы.</p>
    <details class="sl-why"><summary>Почему PNG, а не SVG</summary><p>Оттиск с бумаги нельзя превратить в точный вектор: края всегда немного неровные, и автоматическая трассировка портит мелкие буквы. PNG с прозрачным фоном сохраняет оттиск таким, какой он есть. SVG-файлы, кроме того, могут содержать скрипты, поэтому мы их не принимаем: это вопрос безопасности документа.</p></details>
  </section>
  <section class="card sl-up"><h3>Загрузка</h3>
    <label class="btn blue sl-file"><input type="file" data-seal="file" accept="image/png,image/jpeg,image/webp" ${x.busy ? 'disabled' : ''}>${x.work ? 'Выбрать другой файл' : 'Выбрать фото или скан'}</label>
    ${x.name ? `<span class="muted sl-fn">${esc(x.name)}</span>` : ''}
    ${x.busy ? '<p class="muted" role="status">Обрабатываем…</p>' : ''}
    ${x.err ? `<p class="sl-err" role="alert">${esc(x.err)}</p>` : ''}
    ${rep && !rep.ok ? `<p class="sl-err" role="alert">${esc(rep.problems[0])}</p>` : ''}
    ${x.work ? `<div class="sl-ctl">
      <label class="fld"><span>Чувствительность: ${x.sens > 0 ? '+' : ''}${x.sens}</span><input type="range" min="-3" max="3" step="1" value="${x.sens}" data-seal="sens"></label>
      <label class="fld"><span>Резкость краёв</span><input type="range" min="0" max="2" step="1" value="${x.sharp}" data-seal="sharp"></label>
      <label class="fld"><span>Цвет чернил</span><select data-seal="ink">${Object.entries(FX.INKS).map(([k, v]) => `<option value="${k}" ${k === x.ink ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    </div>` : ''}
    ${x.prev ? `<div class="sl-prev"><div><p class="muted">Результат на шахматном фоне</p><div class="sl-checker big"><img src="${x.prev}" alt="Обработанная печать" id="seal-prev"></div></div><div><p class="muted">Так будет на удостоверении</p>${mock(x.prev)}</div></div>
      ${L ? `<div class="sl-rep ${L[0]}" role="status"><b>${L[1]}</b>${rep.good.length ? `<ul>${rep.good.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}${rep.problems.length ? `<ul class="p">${rep.problems.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}</div>` : ''}
      <label class="sl-conf"><input type="checkbox" data-seal="ok" ${x.ok ? 'checked' : ''}> Подтверждаю, что имею право использовать печать этой школы</label>
      <div class="btns"><button class="btn blue" data-act="seal-save" ${x.ok && !x.busy ? '' : 'disabled'}>Сохранить печать</button></div>` : ''}
  </section>`;
}

export function onChange(el) {
  const k = el.dataset && el.dataset.seal; if (!k) return false; change(k, el); return true;
}
async function change(k, el) {
  const x = X();
  if (k === 'file') {
    const f = el.files && el.files[0]; if (!f) return;
    x.busy = true; x.err = ''; x.name = f.name; x.ok = false; rerender();
    try { x.work = await FX.loadWork(f); x.sens = 0; x.sharp = 1; x.ink = 'auto'; await new Promise(r => setTimeout(r, 20)); run(); }
    catch (e) { x.work = null; x.res = null; x.report = null; x.prev = ''; x.err = e.message || 'Не удалось открыть файл'; }
    x.busy = false; rerender(); return;
  }
  if (k === 'sens') x.sens = +el.value; else if (k === 'sharp') x.sharp = +el.value; else if (k === 'ink') x.ink = el.value; else if (k === 'ok') { x.ok = el.checked; rerender(); return; }
  x.busy = true; rerender(); await new Promise(r => setTimeout(r, 20)); run(); x.busy = false; rerender();
}
export const onInput = () => false;
export async function act(a) {
  if (a !== 'seal-save' && a !== 'seal-del') return false; const x = X();
  try {
    if (a === 'seal-save') {
      if (!x.res || !x.ok) return true;
      x.busy = true; rerender();
      const p = await FX.toBase64(x.res); const r = await V.call('school_seal_set', { p_png_b64: p.b64, p_w: p.w, p_h: p.h }); V.need(r);
      x.cur = { png: p.b64, w: p.w, h: p.h }; x.work = null; x.res = null; x.prev = ''; x.report = null; x.ok = false; x.name = ''; toast('Печать сохранена: она уже на удостоверениях', 'ok');
    } else { V.need(await V.call('school_seal_delete')); x.cur = null; toast('Своя печать убрана, снова автоматическая', 'ok'); }
    IdCard.refresh();
  } catch (e) { toast(e.message || 'Не удалось сохранить', 'err'); }
  x.busy = false; rerender(); return true;
}
export const refresh = () => { ui.seal = null; };
