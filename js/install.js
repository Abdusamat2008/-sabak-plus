// Установка SABAK+ как приложения (PWA) на любом устройстве. Кнопка «Установить» стоит на месте индикатора «В сети» и пропадает после установки.
import { siteIcon } from './ui-icons.js';
const FLAG = 'sabak.installed';
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
let deferred = null;
const subs = new Set();
const notify = () => subs.forEach(f => { try { f(); } catch {} });
export const onChange = f => { subs.add(f); return () => subs.delete(f); };
const mm = q => { try { return window.matchMedia(q).matches; } catch { return false; } };
const standalone = () => mm('(display-mode: standalone)') || mm('(display-mode: minimal-ui)') || mm('(display-mode: window-controls-overlay)') || mm('(display-mode: fullscreen)') || navigator.standalone === true;
/** Открыто как установленное приложение, либо установка уже произошла на этом устройстве */
export function isInstalled() {
  if (standalone()) { lsSet(FLAG, '1'); return true; }
  return lsGet(FLAG) === '1' && !deferred;       // если браузер снова предлагает установку — значит, приложение удалили
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; lsSet(FLAG, null); notify(); });
  window.addEventListener('appinstalled', () => { deferred = null; lsSet(FLAG, '1'); closeGuide(); notify(); });
  try { window.matchMedia('(display-mode: standalone)').addEventListener('change', notify); } catch {}
  // Chrome умеет подсказать, стоит ли приложение уже на устройстве
  try { if (navigator.getInstalledRelatedApps) navigator.getInstalledRelatedApps().then(a => { if (a && a.length) { lsSet(FLAG, '1'); notify(); } }).catch(() => {}); } catch {}
}
const ua = () => navigator.userAgent || '';
function platform() {
  const u = ua(), ios = /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser/.test(u) ? 'ios-other' : 'ios';
  if (/Android/.test(u)) return /Firefox/.test(u) ? 'android-ff' : /SamsungBrowser/.test(u) ? 'android-sam' : 'android';
  if (/Firefox/.test(u)) return 'desktop-ff';
  if (/Edg\//.test(u)) return 'desktop-edge';
  if (/Chrome|Chromium/.test(u) && !/OPR\//.test(u)) return 'desktop-chrome';
  if (/Safari/.test(u)) return 'desktop-safari';
  return 'other';
}
const STEPS = {
  ios: ['Нажмите «Поделиться» внизу экрана Safari', 'Выберите «На экран “Домой”»', 'Нажмите «Добавить» — значок SABAK+ появится среди приложений'],
  'ios-other': ['Откройте этот адрес в Safari: на iPhone и iPad приложения можно ставить только оттуда', 'Нажмите «Поделиться» → «На экран “Домой”»', 'Нажмите «Добавить»'],
  android: ['Нажмите ⋮ (меню) в правом верхнем углу Chrome', 'Выберите «Установить приложение» или «Добавить на главный экран»', 'Подтвердите — значок SABAK+ появится среди приложений'],
  'android-sam': ['Нажмите меню ☰ в Samsung Internet', 'Выберите «Добавить страницу на» → «Главный экран»', 'Подтвердите установку'],
  'android-ff': ['Нажмите ⋮ в Firefox', 'Выберите «Установить»', 'Подтвердите установку'],
  'desktop-chrome': ['Справа в адресной строке нажмите значок установки (монитор со стрелкой)', 'Или откройте меню ⋮ → «Приложения» → «Установить SABAK+»', 'Подтвердите — приложение откроется в своём окне'],
  'desktop-edge': ['Справа в адресной строке нажмите значок установки', 'Или меню ⋯ → «Приложения» → «Установить этот сайт как приложение»', 'Подтвердите установку'],
  'desktop-safari': ['В меню «Файл» выберите «Добавить в Dock»', 'Подтвердите название SABAK+'],
  'desktop-ff': ['Firefox на компьютере не умеет устанавливать такие приложения', 'Откройте SABAK+ в Chrome или Edge и нажмите «Установить» там'],
  other: ['Откройте SABAK+ в Chrome, Edge или Safari', 'Нажмите «Установить» или в меню браузера выберите «Установить приложение»'],
};
const ICON = p => p.startsWith('ios') || p.startsWith('android') ? (p === 'ios' ? 'share' : 'phone') : 'desktop';
let dlg = null, lastFocus = null;
export function closeGuide() { if (!dlg) return; dlg.remove(); dlg = null; document.removeEventListener('keydown', onKey); try { lastFocus && lastFocus.focus(); } catch {} }
const onKey = e => { if (e.key === 'Escape') closeGuide(); };
export function openGuide() {
  closeGuide(); lastFocus = document.activeElement;
  const p = platform(), steps = STEPS[p] || STEPS.other;
  dlg = document.createElement('div'); dlg.className = 'pwa-bg';
  dlg.innerHTML = `<div class="pwa-dlg" role="dialog" aria-modal="true" aria-labelledby="pwa-t"><button class="pwa-x" aria-label="Закрыть" data-pwa-close>${siteIcon('landing', 'close', 20)}</button>
    <div class="pwa-ic">${siteIcon('install', ICON(p), 34)}</div><h2 id="pwa-t">Установите SABAK+</h2><p class="pwa-lead">Откроется как обычное приложение: свой значок, без адресной строки, работает и без интернета.</p>
    <ol>${steps.map(s => `<li>${s.replace(/[<>&]/g, '')}</li>`).join('')}</ol><button class="pwa-ok" data-pwa-close>Понятно</button></div>`;
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-pwa-close]')) closeGuide(); });
  document.body.appendChild(dlg); document.addEventListener('keydown', onKey);
  const b = dlg.querySelector('.pwa-ok'); if (b) b.focus();
}
export async function install() {
  if (deferred) {
    const d = deferred; deferred = null;
    try { d.prompt(); const r = await d.userChoice; if (r && r.outcome === 'accepted') { lsSet(FLAG, '1'); notify(); return; } } catch {}
    notify(); return;
  }
  openGuide();
}
export function act(a) { if (a === 'pwa-install') { install(); return true; } return false; }
