// Vercel Function: примерное место по сетевому адресу — город, область, страна.
// IP-адрес не читается, не сохраняется и не возвращается: Vercel сам кладёт результат в заголовки запроса.
// Точность городская, не адрес дома. Вне Vercel (локально) вернёт пустой ответ — приложение работает и так.
module.exports = function handler(req, res) {
  const h = req.headers || {};
  const dec = v => { try { return decodeURIComponent(String(v || '')); } catch { return String(v || ''); } };
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? Math.round(n * 100) / 100 : null; };
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.status(200).json({
    city: dec(h['x-vercel-ip-city']) || null,
    region: dec(h['x-vercel-ip-country-region']) || null,
    country: dec(h['x-vercel-ip-country']) || null,
    lat: num(h['x-vercel-ip-latitude']),
    lon: num(h['x-vercel-ip-longitude']),
  });
};
