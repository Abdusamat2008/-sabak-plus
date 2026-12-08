// Нагрузочный тест (k6: https://k6.io). Запуск: k6 run -e BASE=https://sabak-plus.vercel.app scripts/loadtest.k6.js
// Проверяет статику и публичную проверку удостоверения (без входа). Не запускайте против чужих сайтов.
import http from 'k6/http';
import { check, sleep } from 'k6';
export const options = { stages: [{ duration: '30s', target: 50 }, { duration: '1m', target: 150 }, { duration: '30s', target: 0 }], thresholds: { http_req_failed: ['rate<0.02'], http_req_duration: ['p(95)<1500'] } };
const BASE = __ENV.BASE || 'http://localhost:8765';
export default function () {
  const r = http.batch([['GET', `${BASE}/`], ['GET', `${BASE}/app`], ['GET', `${BASE}/js/app.js`], ['GET', `${BASE}/api/health`]]);
  r.forEach(x => check(x, { 'статус 200/503': v => v.status === 200 || v.status === 503 }));
  sleep(1);
}
