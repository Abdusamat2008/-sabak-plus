// Проверка доступности для UptimeRobot / BetterStack: https://ВАШ-САЙТ/api/health
// 200 — сайт и база отвечают; 503 — база не отвечает. Ничего секретного не возвращает и не пишет в базу.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
  const t0 = Date.now(); let db = false, why = '';
  try {
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const cfg = await (await fetch(`https://${host}/js/config.js`)).text();
    const url = (cfg.match(/SUPABASE_URL\s*=\s*'([^']+)'/) || [])[1], key = (cfg.match(/SUPABASE_KEY\s*=\s*'([^']+)'/) || [])[1];
    if (!url || !key) throw new Error('config');
    const r = await fetch(url + '/rest/v1/', { headers: { apikey: key, Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(6000) });
    db = r.ok; if (!r.ok) why = 'db ' + r.status;
  } catch (e) { why = String(e && e.name || 'error'); }
  res.status(db ? 200 : 503).json({ ok: db, db, ms: Date.now() - t0, ...(db ? {} : { why }), at: new Date().toISOString() });
};
