// Подготовка оттиска печати: фото или скан → чистый PNG с прозрачным фоном. Всё считается в браузере, файл никуда не отправляется до нажатия «Сохранить».
// Алгоритмы (без нейросетей: результат предсказуем, работает без интернета и не передаёт печать третьим лицам):
//  1) выравнивание освещения: цвет бумаги оценивается по сетке блоков и плавно интерполируется (убирает тени и неровный свет);
//  2) отделение чернил: расстояние цвета пикселя от цвета бумаги рядом → плавная прозрачность (края остаются мягкими, без «лесенки»);
//  3) очистка: убираются одиночные пылинки и крошечные пятна;
//  4) перекраска в единый цвет чернил (авто / синий / фиолетовый / чёрный / как на фото) — печать выглядит как векторная;
//  5) подрезка по печати, квадрат, масштаб до 1024 px; при малом исходнике — ступенчатое увеличение и повышение резкости краёв.
export const MAX_SIDE = 1500, OUT = 1024, MAX_BYTES = 400 * 1024;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

/** Загружает файл в canvas рабочего размера. Возвращает { canvas, srcW, srcH } */
export async function loadWork(file) {
  if (!file || !/^image\/(png|jpe?g|webp)$/i.test(file.type)) throw new Error('Подходят PNG, JPG и WEBP. Фото с iPhone в формате HEIC сначала сохраните как JPG.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Файл больше 15 МБ. Сделайте снимок в меньшем размере.');
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => no(new Error('Не удалось открыть изображение.')); i.src = u; }); }
  const srcW = bmp.width || bmp.naturalWidth, srcH = bmp.height || bmp.naturalHeight;
  if (Math.min(srcW, srcH) < 80) throw new Error('Изображение слишком маленькое (меньше 80 px).');
  // уменьшаем до рабочего размера; маленькие картинки растим ступенями ×2 (качественнее, чем сразу)
  let k = Math.min(1, MAX_SIDE / Math.max(srcW, srcH));
  if (Math.max(srcW, srcH) < 900) k = Math.min(2, 1200 / Math.max(srcW, srcH));
  let cv = document.createElement('canvas'); cv.width = srcW; cv.height = srcH;
  let cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0);
  let cur = cv, w = srcW, h = srcH; const tw = Math.round(srcW * k), th = Math.round(srcH * k);
  while (k < 1 ? (w > tw * 1.5) : false) { const nw = Math.max(tw, Math.round(w / 2)), nh = Math.max(th, Math.round(h / 2)); const n = document.createElement('canvas'); n.width = nw; n.height = nh; const c2 = n.getContext('2d'); c2.imageSmoothingQuality = 'high'; c2.drawImage(cur, 0, 0, nw, nh); cur = n; w = nw; h = nh; }
  const out = document.createElement('canvas'); out.width = tw; out.height = th; const oc = out.getContext('2d', { willReadFrequently: true }); oc.imageSmoothingQuality = 'high'; oc.drawImage(cur, 0, 0, tw, th);
  return { canvas: out, srcW, srcH };
}

/** Цвет бумаги в каждой точке: 90-й процентиль канала в блоках, затем билинейная интерполяция */
function paperMap(d, w, h, grid = 14) {
  const gx = grid, gy = Math.max(6, Math.round(grid * h / w)), bw = w / gx, bh = h / gy, P = [new Float32Array(gx * gy), new Float32Array(gx * gy), new Float32Array(gx * gy)];
  for (let by = 0; by < gy; by++) for (let bx = 0; bx < gx; bx++) {
    const x0 = Math.floor(bx * bw), x1 = Math.floor((bx + 1) * bw), y0 = Math.floor(by * bh), y1 = Math.floor((by + 1) * bh), step = Math.max(1, Math.floor(Math.min(x1 - x0, y1 - y0) / 12));
    const L = [], R = [], G = [], B = [];
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) { const i = (y * w + x) * 4; L.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11); R.push(d[i]); G.push(d[i + 1]); B.push(d[i + 2]); }
    // бумага — самые светлые 25% точек блока: берём средний цвет этих точек
    const idx = L.map((v, i) => i).sort((a, b) => L[b] - L[a]).slice(0, Math.max(3, Math.round(L.length * .25)));
    let r = 0, g = 0, b = 0; idx.forEach(i => { r += R[i]; g += G[i]; b += B[i]; }); const n = idx.length;
    const o = by * gx + bx; P[0][o] = r / n; P[1][o] = g / n; P[2][o] = b / n;
  }
  return (x, y, c) => { const fx = clamp(x / bw - .5, 0, gx - 1), fy = clamp(y / bh - .5, 0, gy - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(gx - 1, x0 + 1), y1 = Math.min(gy - 1, y0 + 1), tx = fx - x0, ty = fy - y0, A = P[c]; return (A[y0 * gx + x0] * (1 - tx) + A[y0 * gx + x1] * tx) * (1 - ty) + (A[y1 * gx + x0] * (1 - tx) + A[y1 * gx + x1] * tx) * ty; };
}

function boxBlur(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; const row = y * w; for (let x = -r; x <= r; x++) s += a[row + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[row + x] = s / n; s += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return o;
}

/** Убирает мелкие связные пятна (пыль). Возвращает bbox оставшегося */
function despeckle(alpha, w, h, minArea) {
  const lab = new Int32Array(w * h), stack = new Int32Array(w * h); let next = 0; const keep = []; const boxes = [];
  for (let s = 0; s < w * h; s++) {
    if (alpha[s] < .35 || lab[s]) continue; next++; let sp = 0, area = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; stack[sp++] = s; lab[s] = next; const members = [];
    while (sp) { const p = stack[--sp]; members.push(p); area++; const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const q = ny * w + nx; if (!lab[q] && alpha[q] >= .35) { lab[q] = next; stack[sp++] = q; } } }
    keep.push(area >= minArea); boxes.push([x0, y0, x1, y1, area, members.length > 4000 ? null : members]);
    if (area < minArea) for (const p of members) alpha[p] = 0;
  }
  // слабые «хвосты» (альфа < .35) рядом с удалённой пылью не трогаем: они незаметны; обнуляем одиночные слабые пиксели далеко от чернил
  let bx0 = w, by0 = h, bx1 = 0, by1 = 0, tot = 0;
  boxes.forEach((b, i) => { if (!keep[i]) return; tot += b[4]; if (b[0] < bx0) bx0 = b[0]; if (b[1] < by0) by0 = b[1]; if (b[2] > bx1) bx1 = b[2]; if (b[3] > by1) by1 = b[3]; });
  return tot ? { x0: bx0, y0: by0, x1: bx1, y1: by1, area: tot } : null;
}

export const INKS = { auto: 'Как на оттиске (очищенный)', blue: 'Синий', violet: 'Фиолетовый', black: 'Чёрный', original: 'Исходные цвета' };
const INK_RGB = { blue: [28, 58, 160], violet: [78, 40, 150], black: [24, 24, 28] };

/**
 * Основная обработка. params: { sens: -3..3, sharp: 0..2, ink: 'auto'|'blue'|'violet'|'black'|'original' }
 * Возвращает { canvas (OUT×OUT, прозрачный), report }
 */
export function processSeal(work, params = {}) {
  const sens = +params.sens || 0, sharp = params.sharp == null ? 1 : +params.sharp, ink = params.ink || 'auto';
  const src = work.canvas, w = src.width, h = src.height, id = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h), d = id.data;
  // уже прозрачный PNG: альфа готова, цвета берём как есть
  let transparent = 0; for (let i = 3; i < d.length; i += 16) if (d[i] < 245) transparent++; const hasAlpha = transparent / (d.length / 16) > .04;
  const alpha = new Float32Array(w * h), dist = new Float32Array(w * h);
  if (hasAlpha) { for (let i = 0; i < w * h; i++) alpha[i] = d[i * 4 + 3] / 255; }
  else {
    const paper = paperMap(d, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x), j = i * 4, pr = paper(x, y, 0), pg = paper(x, y, 1), pb = paper(x, y, 2);
      const dr = (pr - d[j]) / 255, dg = (pg - d[j + 1]) / 255, db = (pb - d[j + 2]) / 255;
      // чернила темнее или заметно цветнее бумаги: учитываем и потемнение, и сдвиг цвета
      const dark = Math.max(0, (dr * .3 + dg * .59 + db * .11)), col = Math.sqrt(dr * dr + dg * dg + db * db) / 1.2;
      dist[i] = Math.max(dark * 1.25, col);
    }
    // автокалибровка: порог шума — по «бумажной» части, верхняя граница — по плотным чернилам
    const hist = new Uint32Array(256); for (let i = 0; i < dist.length; i += 3) hist[Math.min(255, (dist[i] * 255) | 0)]++;
    const total = hist.reduce((a, b) => a + b, 0); let acc = 0, p50 = 0, p98 = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (!p50 && acc >= total * .5) p50 = v / 255; if (!p98 && acc >= total * .985) p98 = v / 255; }
    const noise = Math.max(.03, p50 * 1.6 + .03), top = Math.max(noise + .15, Math.min(.7, p98 * .75));
    const shift = -sens * .035;                                              // чувствительность: вправо — больше слабых чернил
    const lo = clamp(noise + shift, .015, .5), hi = clamp(Math.max(lo + .12, top + shift), lo + .08, .95);
    for (let i = 0; i < alpha.length; i++) alpha[i] = smooth(lo, hi, dist[i]);
  }
  const minArea = Math.max(18, Math.round(w * h * 1.1e-5));
  const box = despeckle(alpha, w, h, minArea);
  if (!box) return { canvas: null, report: { ok: false, problems: ['Печать не найдена. Сфотографируйте оттиск на светлом ровном фоне или увеличьте «Чувствительность».'], level: 'bad' } };
  // цвет чернил
  let ir, ig, ib;
  if (ink === 'original') { ir = ig = ib = null; }
  else if (INK_RGB[ink]) [ir, ig, ib] = INK_RGB[ink];
  else {
    const R = [], G = [], B = []; for (let i = 0; i < w * h; i += 5) if (alpha[i] > .85) { R.push(d[i * 4]); G.push(d[i * 4 + 1]); B.push(d[i * 4 + 2]); }
    const med = a => { if (!a.length) return 30; a.sort((x, y) => x - y); return a[a.length >> 1]; };
    ir = med(R); ig = med(G); ib = med(B);
    const l = (ir * .3 + ig * .59 + ib * .11) / 255; if (l > .38) { const f = .38 / l; ir *= f; ig *= f; ib *= f; }   // слишком бледные чернила затемняем
  }
  // подрезка: квадрат вокруг печати с полями 6%
  const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1, side = Math.max(bw, bh), pad = Math.round(side * .06), S = side + pad * 2;
  const sx = Math.round((box.x0 + box.x1) / 2 - S / 2), sy = Math.round((box.y0 + box.y1) / 2 - S / 2);
  const crop = document.createElement('canvas'); crop.width = S; crop.height = S; const cc = crop.getContext('2d', { willReadFrequently: true }), cd = cc.createImageData(S, S), out = cd.data;
  // повышение резкости: усиление альфа-канала относительно размытого (unsharp mask)
  let A = alpha; if (sharp > 0) { const bl = boxBlur(alpha, w, h, Math.max(1, Math.round(Math.max(w, h) / 900))); A = new Float32Array(alpha.length); for (let i = 0; i < A.length; i++) A[i] = clamp(alpha[i] + sharp * .7 * (alpha[i] - bl[i])); }
  let ink_px = 0, edge = 0, edgeN = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const X = sx + x, Y = sy + y; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const i = Y * w + X, o = (y * S + x) * 4, a = A[i];
    if (a <= .004) continue; out[o + 3] = Math.round(a * 255);
    if (ir == null) { out[o] = d[i * 4]; out[o + 1] = d[i * 4 + 1]; out[o + 2] = d[i * 4 + 2]; } else { out[o] = ir; out[o + 1] = ig; out[o + 2] = ib; }
    if (a > .5) ink_px++; if (a > .2 && a < .8) edge++; if (a > .2) edgeN++;
  }
  cc.putImageData(cd, 0, 0);
  // итоговый размер: не больше OUT и не больше исходной подрезки ×1.6
  const T = Math.min(OUT, Math.round(S * 1.6)), res = document.createElement('canvas'); res.width = T; res.height = T; const rc = res.getContext('2d'); rc.imageSmoothingQuality = 'high'; rc.drawImage(crop, 0, 0, T, T);
  // отчёт качества
  const srcMin = Math.min(work.srcW, work.srcH), sealPx = Math.round(side * work.srcW / w), problems = [], good = [];
  if (sealPx < 350) problems.push(`Печать на снимке всего ${sealPx} px — мелко. Снимите ближе или отсканируйте (нужно от 600 px).`); else if (sealPx < 600) problems.push(`Печать ${sealPx} px: подойдёт, но края будут мягкими. Лучше от 800 px.`); else good.push(`Размер печати на снимке: ${sealPx} px`);
  const touches = box.x0 <= 2 || box.y0 <= 2 || box.x1 >= w - 3 || box.y1 >= h - 3; if (touches) problems.push('Печать упирается в край снимка или рядом есть посторонние тёмные пятна. Снимите на ровном светлом фоне, чтобы вокруг печати было свободное место.');
  const cover = ink_px / (bw * bh); if (cover < .02) problems.push('Чернил очень мало — оттиск бледный. Поставьте печать на свежей подушке или добавьте «Чувствительность».'); else if (cover > .6) problems.push('Слишком много закрашено — возможно, захвачен фон. Уменьшите «Чувствительность».');
  if (!hasAlpha) { const bgn = (() => { let s = 0, n = 0; for (let i = 0; i < dist.length; i += 29) if (alpha[i] < .02) { s += dist[i]; n++; } return n ? s / n : 0; })(); if (bgn > .06) problems.push('Фон неровный (тени, складки, линии). Положите лист на ровную поверхность и снимайте при рассеянном свете.'); else good.push('Фон ровный'); }
  const soft = edgeN ? edge / edgeN : 0; if (soft > .5) problems.push('Края размытые (снимок не в фокусе). Повторите снимок, держа телефон неподвижно, или повысьте «Резкость».'); else good.push('Края чёткие');
  const level = problems.some(p => /всего|не найдена/.test(p)) ? 'bad' : problems.length ? 'warn' : 'good';
  return { canvas: res, report: { ok: true, level, problems, good, sealPx, srcW: work.srcW, srcH: work.srcH, outPx: T, hasAlpha, ink: ir == null ? 'original' : `rgb(${ir | 0},${ig | 0},${ib | 0})` } };
}

/** PNG в base64 (без префикса). Если больше лимита — уменьшаем размер ступенями */
export async function toBase64(canvas) {
  let c = canvas, blob;
  for (let k = 0; k < 4; k++) {
    blob = await new Promise(ok => c.toBlob(ok, 'image/png')); if (blob && blob.size <= MAX_BYTES) break;
    const n = document.createElement('canvas'); n.width = Math.round(c.width * .8); n.height = Math.round(c.height * .8); const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.height); c = n;
  }
  if (!blob || blob.size > MAX_BYTES) throw new Error('Не удалось сжать печать до 400 КБ. Попробуйте снимок попроще.');
  const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { b64: btoa(s), w: c.width, h: c.height, bytes: blob.size };
}
