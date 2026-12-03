// Вызовы сервера для версии 2.0 (проверка удостоверений, поиск, привязка ребёнка, ключи доступа). В демо — локальные заглушки.
import * as S from './store.js';
import * as API from './api.js';

const err = error => ({ ok: false, error });
const sess = () => S.state().session || {};
const h32 = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code4 = (seed, k) => { let h = h32(seed + ':' + k), o = ''; for (let i = 0; i < 4; i++) { o += A[h % A.length]; h = Math.imul(h ^ (h >>> 7), 2654435761) >>> 0; } return o; };
/** Демо-номер и демо-QR ученика (стабильные, без секретов: в демо подпись не защищает ничего) */
export const demoNumber = s => code4(s.id + s.name, 'a') + '-' + code4(s.id + s.name, 'b');
export const demoToken = s => demoNumber(s) + '.' + [1, 2, 3, 4, 5].map(i => h32(s.id + '|sig' + i).toString(16).padStart(8, '0')).join('').toUpperCase().slice(0, 20);
export const demoKeys = s => ({ student: s.code ? String(s.code) : code4(s.id, 'sk') + '-' + code4(s.id, 'sl') + '-' + code4(s.id, 'sm'), parent: code4(s.id, 'pk') + '-' + code4(s.id, 'pl') + '-' + code4(s.id, 'pm') });

const isStaff = () => { const u = sess(); return u.role === 'teacher' || u.role === 'admin' || u.role === 'super'; };
const findByToken = tk => S.state().students.find(s => demoToken(s) === tk);

/** Демо-версия «служебных» данных для страницы по QR: посещаемость сегодня, куратор, родитель */
function extra(s) {
  const st = S.state(), today = new Date().toISOString().slice(0, 10), c = st.classes.find(x => x.name === s.cls) || {}, hr = (st.staff || []).find(x => x.id === c.homeroom);
  const par = (st.parents || []).filter(p => p.child === s.id || (p.children || []).includes(s.id));
  return { homeroom: hr ? hr.name : null, today: (st.att && st.att[today] && st.att[today][s.id]) || null, parents: (par.length ? par : [{ name: 'Родитель ученика', phone: '+996 700 000 000' }]).slice(0, 3).map(p => ({ name: p.name, phone: p.phone || '+996 700 000 000', relation: p.relation || null })) };
}
const DEMO = {
  verify_public: a => {
    const tk = String(a.p_token || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{9}\.[0-9A-F]{20}$/.test(tk)) return err('bad_token');
    const s = findByToken(tk);
    if (!s) return err(S.state().students.some(x => demoNumber(x) === tk.split('.')[0]) ? 'forged' : 'not_found');
    return { ok: true, valid: true, student: { name: s.name, class: s.cls, number: demoNumber(s) }, school: { name: S.state().school.name.replace(' (демо)', ''), city: S.state().school.city }, year: '2026/2027' };
  },
  verify_id: a => {
    if (!isStaff()) return err('forbidden');
    const tk = String(a.p_token || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{9}\.[0-9A-F]{20}$/.test(tk)) return err('bad_token');
    const s = findByToken(tk);
    if (!s) return err(S.state().students.some(x => demoNumber(x) === tk.split('.')[0]) ? 'forged' : 'not_found');
    const c = S.state().classes.find(x => x.name === s.cls) || {};
    return { ok: true, valid: true, student: { id: s.id, name: s.name, class: s.cls, number: demoNumber(s), photo_path: null, active: !!s.accId || true }, school: { name: S.state().school.name.replace(' (демо)', ''), city: S.state().school.city }, grade: c.grade, extra: extra(s) };
  },
  search_students: a => {
    if (!isStaff()) return err('forbidden');
    const q = String(a.p_q || '').trim().toLowerCase(); if (q.length < 2) return { ok: true, items: [] };
    return { ok: true, items: S.state().students.filter(s => s.name.toLowerCase().includes(q) || demoNumber(s).toLowerCase().startsWith(q)).slice(0, 20).map(s => ({ id: s.id, name: s.name, class: s.cls, number: demoNumber(s) })) };
  },
  staff_student_card: a => {
    if (!isStaff()) return err('forbidden');
    const s = S.state().students.find(x => x.id === a.p_sid); if (!s) return err('forbidden');
    const c = S.state().classes.find(x => x.name === s.cls) || {}, hr = S.state().staff.find(x => x.id === c.homeroom);
    return { ok: true, student: { id: s.id, name: s.name, class: s.cls, number: demoNumber(s), photo_path: null, active: true }, school: { name: S.state().school.name.replace(' (демо)', ''), city: S.state().school.city }, homeroom: hr ? hr.name : null, extra: extra(s) };
  },
  student_access: a => {
    if (sess().role !== 'teacher' && sess().role !== 'admin') return err('forbidden');
    const s = S.state().students.find(x => x.id === a.p_sid); if (!s) return err('forbidden');
    const k = demoKeys(s); return { ok: true, student_code: k.student, parent_code: k.parent, student_name: s.name, number: demoNumber(s), student_expires: Date.now() + 180 * 864e5, parent_expires: Date.now() + 14 * 864e5 };
  },
  link_child: a => {
    const u = sess(); if (u.role !== 'parent') return err('forbidden');
    const c = String(a.p_code || '').trim().toUpperCase();
    const s = S.state().students.find(x => demoKeys(x).parent === c); if (!s) return err('bad_code');
    u.children = u.children || [u.child];
    if (u.children.includes(s.id)) return err('already_linked');
    u.children.push(s.id); S.touch();
    return { ok: true, student_id: s.id, student_name: s.name };
  },
  qr_rotate: () => ({ ok: true }),
};
export async function call(name, args = {}) {
  if (S.isLive()) {
    try { return await API.rpc(name, args, name === 'verify_public'); }
    catch (e) {
      if (e.network) return err('network');
      if (/Could not find the function|PGRST202|404/.test(e.message + (e.body ? JSON.stringify(e.body) : ''))) return err('not_deployed');
      throw e;
    }
  }
  const f = DEMO[name]; if (!f) return err('not_found');
  return JSON.parse(JSON.stringify(f(args)));
}
export const ERR = {
  forbidden: 'Это действие доступно только сотрудникам школы.', bad_token: 'Код выглядит неверно. Он должен быть вида ABCD-EFGH.0123456789ABCDEF0123.', not_found: 'Такого удостоверения нет в системе.',
  forged: 'Подпись не совпала: удостоверение подделано или устарело (QR перевыпущен).', other_school: 'Это удостоверение другой школы. Данные ученика не показываются.', too_many: 'Слишком много проверок за короткое время. Подождите несколько минут.',
  network: 'Нет связи с сервером. Проверка работает только онлайн.', not_deployed: 'На сервере ещё нет schema_v15: выполните её в Supabase.', too_many: 'Слишком много проверок подряд. Подождите несколько минут.', auth: 'Войдите в аккаунт сотрудника школы.',
  bad_code: 'Такого ключа нет или он уже недействителен.', expired: 'Срок действия ключа истёк. Попросите школу выдать новый.', used: 'Этот ключ уже использован.', already_linked: 'Этот ребёнок уже привязан к вашему аккаунту.',
  phone_mismatch: 'Ключ привязан к другому номеру телефона.', too_many_children: 'К аккаунту можно привязать не больше 8 детей.',
};
