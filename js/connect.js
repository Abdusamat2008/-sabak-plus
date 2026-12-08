import { SUPABASE_URL, SUPABASE_KEY } from '/js/config.js';
const f = document.getElementById('reqForm'), m = document.getElementById('reqMsg'), WA = 'https://wa.me/996709250243';
f.addEventListener('submit', async e => {
  e.preventDefault(); const d = Object.fromEntries(new FormData(f));
  if (d.website) return;                                   // ловушка для ботов
  if ((d.school || '').trim().length < 2 || (d.phone || '').trim().length < 5) { m.textContent = 'Укажите название школы и телефон.'; m.className = 'reqmsg err'; return; }
  const btn = f.querySelector('button'); btn.disabled = true; m.className = 'reqmsg'; m.textContent = 'Отправляем…';
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/submit_school_request', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
      body: JSON.stringify({ p_school: d.school, p_city: d.city, p_name: d.name, p_phone: d.phone, p_note: d.note }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { f.reset(); m.className = 'reqmsg ok'; m.textContent = 'Спасибо! Заявка принята — мы напишем вам в WhatsApp.'; }
    else if (j && j.error === 'busy') { m.className = 'reqmsg err'; m.innerHTML = 'Сейчас много заявок. Напишите нам в <a href="' + WA + '">WhatsApp</a>.'; }
    else throw new Error('fail');
  } catch { m.className = 'reqmsg err'; m.innerHTML = 'Не получилось отправить. Напишите нам в <a href="' + WA + '" target="_blank" rel="noopener">WhatsApp</a>: +996 709 250 243.'; }
  btn.disabled = false;
});
