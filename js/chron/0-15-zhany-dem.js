// 0.15 ЖАҢЫ ДЕМ: порог итога четверти по числу дней и причины оценок (вымышленные данные, демонстрация).
export default function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  /* порог: тот же расчёт, что в приложении: одна оценка на 7 учебных дней, не меньше 3 и не больше 9 */
  const need = d => Math.min(9, Math.max(3, Math.ceil(d / 7)));
  let gs = [];
  const render = () => {
    const d = +$('#days').value, n = need(d); $('#dv').textContent = d; $('#need').textContent = n;
    const pts = gs.reduce((s, g) => s + g.w, 0);
    $('#gr').replaceChildren(...gs.map(g => { const e = document.createElement('span'); e.className = 'g' + g.v + (g.w > 1 ? ' t' : ''); e.textContent = g.v + (g.w > 1 ? ' ×2' : ''); return e; }));
    const r = $('#qres');
    if (!gs.length) { r.className = 'res'; r.textContent = 'Добавьте оценки, чтобы увидеть итог.'; return; }
    const avg = gs.reduce((s, g) => s + g.v * g.w, 0) / pts, v = Math.floor(avg + .5 + 1e-9);
    if (pts >= n) { r.className = 'res ok'; r.textContent = 'Итог четверти «' + v + '» (среднее ' + avg.toFixed(2).replace('.', ',') + ', баллов ' + pts + ' из ' + n + ').'; }
    else { r.className = 'res wait'; r.textContent = 'Предварительно «' + v + '». Итог пока не твёрдый: баллов ' + pts + ' из ' + n + '.'; }
  };
  $$('[data-g]').forEach(b => b.onclick = () => { const k = b.dataset.g; gs.push(k === 't' ? { v: 5, w: 2 } : { v: +k, w: 1 }); render(); });
  $('#rst').onclick = () => { gs = []; render(); }; $('#days').oninput = render; render();
  /* причины */
  const R = ['Опоздал(а) на урок', 'Не выполнил(а) домашнее задание', 'Нарушение дисциплины', 'Пропуск урока без причины', 'Телефон на уроке', 'Нет школьной формы', 'Не готов(а) к уроку', 'Другое (опишите)'];
  let gv = 2, rs = null;
  const drender = () => {
    $$('#gsel button').forEach(b => { const on = +b.dataset.v === gv; b.setAttribute('aria-pressed', on); b.className = 'bt' + (on ? '' : ' ghost'); });
    const box = $('#rs'); box.replaceChildren();
    if (gv >= 4) { $('#rres').className = 'res ok'; $('#rres').textContent = 'К «' + gv + '» причина не нужна.'; return; }
    R.forEach(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', rs === t); b.onclick = () => { rs = rs === t ? null : t; drender(); }; box.appendChild(b); });
    const r = $('#rres');
    if (rs) { r.className = 'res ok'; r.textContent = 'Оценка «' + gv + '» сохранится с причиной: ' + rs.toLowerCase() + '.'; }
    else if (gv === 2) { r.className = 'res wait'; r.textContent = 'Для «2» нужно выбрать причину.'; }
    else { r.className = 'res ok'; r.textContent = 'Для «3» причина по желанию: можно поставить и без неё.'; }
  };
  $$('#gsel button').forEach(b => b.onclick = () => { gv = +b.dataset.v; drender(); }); drender();
}
