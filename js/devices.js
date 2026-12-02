// Запоминание устройств: тип, ОС, браузер, город/страна и время входа. Больше ничего (ни IP, ни точных координат).
import * as S from './store.js';
import * as API from './api.js';

const KEY = 'sabak.dev';
function deviceId() {
  try {
    let v = localStorage.getItem(KEY);
    if (!v || v.length < 16) { const a = new Uint8Array(16); crypto.getRandomValues(a); v = 'dv-' + [...a].map(x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem(KEY, v); }
    return v;
  } catch { return 'dv-session-' + (window.__dvs = window.__dvs || Math.random().toString(16).slice(2).padEnd(16, '0')); }
}
const ver = (ua, re) => { const m = ua.match(re); return m ? m[1].split('.')[0] : ''; };
/** Определение устройства: Client Hints (если есть) + разбор User-Agent */
export function detect(ua = navigator.userAgent || '', uad = navigator.userAgentData, touch = navigator.maxTouchPoints || 0) {
  let os = 'Другая ОС';
  if (/Windows NT 10/.test(ua)) os = 'Windows'; else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Android/.test(ua)) os = 'Android ' + ver(ua, /Android (\d+)/);
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS ' + ver(ua, /OS (\d+)/);
  else if (/Mac OS X/.test(ua)) os = touch > 1 ? 'iPadOS' : 'macOS';
  else if (/CrOS/.test(ua)) os = 'ChromeOS'; else if (/Linux/.test(ua)) os = 'Linux';
  if (uad && uad.platform && os === 'Другая ОС') os = uad.platform;
  let br = 'Другой браузер', v = '';
  if (/Edg\//.test(ua)) { br = 'Edge'; v = ver(ua, /Edg\/([\d.]+)/); }
  else if (/OPR\/|Opera/.test(ua)) { br = 'Opera'; v = ver(ua, /OPR\/([\d.]+)/); }
  else if (/SamsungBrowser/.test(ua)) { br = 'Samsung Internet'; v = ver(ua, /SamsungBrowser\/([\d.]+)/); }
  else if (/Firefox|FxiOS/.test(ua)) { br = 'Firefox'; v = ver(ua, /(?:Firefox|FxiOS)\/([\d.]+)/); }
  else if (/Chrome|CriOS/.test(ua)) { br = 'Chrome'; v = ver(ua, /(?:Chrome|CriOS)\/([\d.]+)/); }
  else if (/Safari/.test(ua)) { br = 'Safari'; v = ver(ua, /Version\/([\d.]+)/); }
  let kind = 'desktop';
  if (/iPad|Tablet/.test(ua) || os === 'iPadOS' || (/Android/.test(ua) && !/Mobile/.test(ua))) kind = 'tablet';
  else if (/Mobi|iPhone|iPod/.test(ua) || (uad && uad.mobile)) kind = 'phone';
  return { kind, os, browser: v ? br + ' ' + v : br };
}
let done = null;
async function place() {
  try { const c = new AbortController(), t = setTimeout(() => c.abort(), 4000); const r = await fetch('/api/geo', { cache: 'no-store', signal: c.signal }); clearTimeout(t); if (r.ok) return await r.json(); } catch {}
  return {};
}
/** Вызывается при каждом изменении состояния: один раз на пользователя за загрузку страницы (сервер ещё и склеивает повторы за 10 минут) */
export async function maybeReport() {
  if (!S.isLive()) return;
  const uid = API.userId(); if (!uid || done === uid || !S.state().session) return;
  done = uid;
  try {
    const d = detect(), g = await place();
    await API.rpc('device_seen', { p_device: deviceId(), p_kind: d.kind, p_os: d.os, p_browser: d.browser, p_city: g.city || null, p_region: g.region || null, p_country: g.country || null, p_lat: g.lat, p_lon: g.lon });
  } catch { done = null; }
}
