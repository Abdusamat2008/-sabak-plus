// Подсказка при первом запуске на телефоне: где что находится. Один раз на устройство и роль.
import { siteIcon } from './ui-icons.js';
const SLIDES = {
  student: [['book', 'Всё внизу', 'Нижняя панель — главное меню: «Главная», «Учёба», «Үн», «Награды». Пальцем до неё достать проще всего.'], ['chart', 'Что делать сегодня', 'На «Главной» — задания и предметы, где оценки стоит подтянуть. Нажмите на предмет — увидите, как получена каждая оценка.'], ['users', 'Үн и Алтын', 'В «Үн» общается вся школа. За учёбу вы получаете алтыны — баланс можно скрыть кнопкой «Скрыть» или встряхнуть телефон.'], ['phone', 'Установите приложение', 'Кнопка «Установить» вверху поместит SABAK+ на экран телефона — без магазина приложений и без интернета тоже откроется.']],
  parent: [['chart', 'Оценки ребёнка', 'На «Главной» — оценки, пропуски и домашние задания. Ничего лишнего.'], ['calendar', 'Расписание', 'Вкладка «Учёба»: уроки на неделю и что задано.'], ['phone', 'Установите приложение', 'Кнопка «Установить» вверху поместит SABAK+ на экран телефона.']],
  teacher: [['check', 'Оценка за два касания', 'Выберите класс, предмет и тип работы, затем нажмите на ученика и поставьте оценку. Сохраняется само.'], ['calendar', 'Расписание и ДЗ', 'Задания и посещаемость — во вкладках внизу.'], ['phone', 'Установите приложение', 'Кнопка «Установить» вверху поместит SABAK+ на экран телефона.']],
  admin: [['users', 'Школа в одном месте', 'Внизу — люди, доступ, объявления и отчёты.'], ['phone', 'Установите приложение', 'Кнопка «Установить» вверху поместит SABAK+ на экран телефона.']],
};
let el = null;
const key = r => 'sabak.welcome.' + r;
const seen = r => { try { return localStorage.getItem(key(r)) === '1'; } catch { return true; } };
export function maybe(role) {
  if (el || !SLIDES[role] || seen(role)) return;
  const force = (() => { try { return localStorage.getItem('sabak.welcome.force') === '1'; } catch { return false; } })();
  if (navigator.webdriver && !force) return;
  if (!window.matchMedia('(max-width:700px)').matches) return;
  const S = SLIDES[role]; let i = 0;
  el = document.createElement('div'); el.className = 'wl-bg';
  const close = () => { try { localStorage.setItem(key(role), '1'); } catch {} el && el.remove(); el = null; };
  const paint = () => {
    const [ic, t, d] = S[i];
    el.innerHTML = `<div class="wl" role="dialog" aria-modal="true" aria-labelledby="wl-t"><button class="wl-skip" data-wl="x">Пропустить</button>
      <div class="wl-ic">${siteIcon(ic === 'phone' ? 'install' : 'ui', ic, 34)}</div><h2 id="wl-t">${t}</h2><p>${d}</p>
      <div class="wl-dots" aria-hidden="true">${S.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <button class="wl-next" data-wl="n">${i === S.length - 1 ? 'Понятно, начать' : 'Дальше'}</button></div>`;
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-wl]'); if (!b) return; if (b.dataset.wl === 'x') return close(); if (i < S.length - 1) { i++; paint(); } else close(); });
  paint(); document.body.appendChild(el);
  const n = el.querySelector('.wl-next'); if (n) n.focus();
}
