// Сбор ошибок интерфейса: чтобы узнавать о поломках раньше пользователей. Отправляются только текст ошибки, файл, страница (без параметров) и тип браузера.
// Имён, оценок, токенов и содержимого страниц здесь нет. Не работает в демо и без сети. Не больше 5 сообщений за визит.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
export const VERSION = '2.3.0';
const seen = new Set(); let sent = 0;
const IGNORE = /ResizeObserver loop|Script error\.?$|Non-Error promise rejection|chrome-extension:|moz-extension:|safari-extension:|AbortError|Load failed|Failed to fetch|NetworkError|The operation was aborted/i;
function live() { try { return !new URLSearchParams(location.search).has('demo') && /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(SUPABASE_URL) && SUPABASE_KEY.length > 40 && !localStorage.getItem('sabak.demo'); } catch { return false; } }
export function report(kind, msg, src) {
  try {
    msg = String(msg || '').slice(0, 300); if (!msg || IGNORE.test(msg) || IGNORE.test(String(src || ''))) return;
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return;
    if (!live() || !navigator.onLine || sent >= 5) return;
    const key = kind + msg; if (seen.has(key)) return; seen.add(key); sent++;
    fetch(SUPABASE_URL + '/rest/v1/rpc/report_error', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
      body: JSON.stringify({ p_kind: kind, p_msg: msg, p_src: String(src || '').replace(location.origin, ''), p_path: location.pathname, p_ua: (navigator.userAgent || '').replace(/\(.*?\)/g, '').slice(0, 100), p_ver: VERSION }) }).catch(() => {});
  } catch {}
}
if (typeof window !== 'undefined') {
  window.addEventListener('error', e => { if (e.target && e.target !== window) return; report('error', e.message, (e.filename || '') + ':' + (e.lineno || 0)); });
  window.addEventListener('unhandledrejection', e => { const r = e.reason; report('promise', (r && r.message) || r, (r && r.stack && String(r.stack).split('\n')[1]) || ''); });
  document.addEventListener('securitypolicyviolation', e => report('csp', e.violatedDirective + ' ' + String(e.blockedURI).replace(/\?.*$/, ''), e.sourceFile || ''));
}
