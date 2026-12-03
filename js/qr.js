// QR: генерация (vendor/qrcode-generator.js, MIT) и чтение с камеры (vendor/jsqr.js, Apache-2.0). Библиотеки грузятся только когда нужны.
const once = {};
const load = src => once[src] || (once[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete once[src]; no(new Error('Не удалось загрузить модуль QR')); }; document.head.appendChild(s); }));
export const ready = () => load('/vendor/qrcode-generator.js');
export const readyScan = () => load('/vendor/jsqr.js');

/** Матрица QR → путь SVG (1 модуль = 1 единица) */
export function path(text) {
  const q = window.qrcode(0, 'M'); q.addData(String(text), 'Byte'); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { n, d };
}
/** Готовая группа SVG для вставки в другой SVG: белая плашка с «тихой зоной» и сам код */
export function group(text, x, y, size) {
  const { n, d } = path(text), k = size / (n + 8);
  return `<g transform="translate(${x} ${y})"><rect width="${size}" height="${size}" rx="6" fill="#fff" stroke="#c9d1dc"/><path transform="translate(${(4 * k).toFixed(2)} ${(4 * k).toFixed(2)}) scale(${k.toFixed(4)})" d="${d}" fill="#10131c" shape-rendering="crispEdges"/></g>`;
}
/** Ссылка в QR: короткий путь /v/<код> (открывается без входа, а в установленном PWA — внутри приложения) */
export const link = token => `${location.origin}/v/${token}`;
/** Достаёт токен из ссылки или голого кода */
export function tokenFrom(raw) {
  let s = String(raw || '').trim();
  const m = s.match(/#\/v\/([A-Za-z0-9.\-]+)/) || s.match(/\/v\/([A-Za-z0-9.\-]+)/);
  if (m) s = m[1];
  return s.toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
}

/** Сканер: открывает видео поверх страницы, зовёт onToken(token) и закрывается. Возвращает stop(). */
export async function scan(onToken, onError) {
  await readyScan();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Камера недоступна в этом браузере. Введите код вручную.');
  const wrap = document.createElement('div');
  wrap.className = 'qr-scan'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'Сканер QR-кода');
  wrap.innerHTML = '<div class="qr-box"><video playsinline muted></video><i class="qr-frame" aria-hidden="true"></i></div><p class="qr-hint">Наведите камеру на QR-код удостоверения</p><button type="button" class="btn" data-qr-close>Закрыть</button>';
  document.body.appendChild(wrap);
  const video = wrap.querySelector('video'); let stream, stopped = false, raf = 0;
  const stop = () => { stopped = true; cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(t => t.stop()); wrap.remove(); };
  wrap.querySelector('[data-qr-close]').onclick = stop;
  wrap.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
  catch (e) { stop(); throw new Error(e && e.name === 'NotAllowedError' ? 'Нет доступа к камере. Разрешите камеру в настройках браузера или введите код вручную.' : 'Не удалось открыть камеру. Введите код вручную.'); }
  video.srcObject = stream; await video.play().catch(() => {});
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const tick = () => {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const w = Math.min(640, video.videoWidth), h = Math.round(w * video.videoHeight / video.videoWidth);
      cv.width = w; cv.height = h; cx.drawImage(video, 0, 0, w, h);
      const r = window.jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
      if (r && r.data) { const tk = tokenFrom(r.data); if (/^[A-Z0-9-]{9}\.[0-9A-F]{20}$/.test(tk)) { stop(); onToken(tk); return; } }
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  wrap.querySelector('[data-qr-close]').focus();
  return stop;
}
