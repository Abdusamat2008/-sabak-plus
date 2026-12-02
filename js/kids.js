// Родитель: переключатель детей и привязка ещё одного ребёнка по ключу, который школа выдала на этого ребёнка.
import * as S from './store.js';
import * as V2 from './v2data.js';
import { esc, ui, first, toast } from './common.js';

const rerender = () => window.__render && window.__render();
export function panel() {
  const u = S.state().session; if (!u || u.role !== 'parent') return '';
  const kids = u.children || [], open = !!ui.kl;
  const tags = kids.length > 1 ? kids.map(id => { const k = S.student(id); return k ? `<button class="tag ${id === u.child ? 'on' : ''}" data-act="kid" data-id="${esc(id)}" aria-pressed="${id === u.child}">${esc(first(k.name))}</button>` : ''; }).join('') : '';
  return `<div class="kids" role="group" aria-label="Дети">${tags}<button type="button" class="tag add" data-act="kid-link" aria-expanded="${open}">${open ? 'Скрыть' : '+ Привязать ребёнка'}</button></div>
  ${open ? `<form class="card kid-link" data-form="linkchild"><h3>Привязать ещё одного ребёнка</h3><p class="muted">Введите ключ родителя, который школа выдала на этого ребёнка. Привязка подтверждается самим ключом: он одноразовый и выдан администрацией школы.</p>
  <div class="vf-row"><label class="fld"><span>Ключ родителя</span><input name="code" required autocomplete="off" placeholder="ABCD-EFGH-JKLM" aria-label="Ключ родителя"></label><button class="btn blue" type="submit">Привязать</button></div>${ui.klErr ? `<p class="errmsg" role="alert">${esc(ui.klErr)}</p>` : ''}</form>` : ''}`;
}
export async function act(a) {
  if (a === 'kid-link') { ui.kl = !ui.kl; ui.klErr = ''; rerender(); return true; }
  return false;
}
export async function submit(f, fd) {
  if (f.dataset.form !== 'linkchild') return false;
  const r = await V2.call('link_child', { p_code: String(fd.get('code') || '').trim() });
  if (!r.ok) { ui.klErr = V2.ERR[r.error] || 'Не удалось привязать ребёнка'; rerender(); return true; }
  if (S.isLive()) { try { await S.restoreLive(); } catch {} }
  const u = S.state().session; if (u && r.student_id && (u.children || []).includes(r.student_id)) S.setChild(r.student_id);
  ui.kl = false; ui.klErr = ''; toast(`Ребёнок привязан: ${r.student_name}`, 'ok'); rerender(); return true;
}
