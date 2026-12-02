// 2.0 ЖАҢЫ ДЕМ 2.0: проверка QR-удостоверения и выдача ключей (вымышленные данные, демонстрация).
export default function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const OUT = {
    ok: ['ok', 'Удостоверение подлинное: Айдана Т., 9А. Проверка записана в журнал школы.'],
    forged: ['bad', 'Подпись не совпала: удостоверение подделано. Данные ученика не показываются.'],
    other: ['bad', 'Это удостоверение другой школы. Данные ученика не показываются.'],
    old: ['bad', 'QR перевыпущен: старый код больше не действует. Попросите у ученика новое удостоверение.'],
    student: ['bad', 'Проверять удостоверения могут только сотрудники школы.']
  };
  let k = 'ok';
  const vr = () => {
    $$('#vsel button').forEach(b => { const on = b.dataset.k === k; b.setAttribute('aria-pressed', on); b.className = 'bt' + (on ? '' : ' ghost'); });
    const r = $('#vres'), [c, t] = OUT[k]; r.className = 'res ' + (c === 'ok' ? 'ok' : 'wait'); r.textContent = t;
  };
  $$('#vsel button').forEach(b => b.onclick = () => { k = b.dataset.k; vr(); }); vr();
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', rnd = n => Array.from({ length: n }, () => A[Math.floor(Math.random() * A.length)]).join('');
  $('#addst').onclick = () => {
    const r = $('#ares'); r.className = 'res ok';
    r.textContent = 'Номер ' + rnd(4) + '-' + rnd(4) + ' · ключ ученика ' + rnd(4) + '-' + rnd(4) + '-' + rnd(4) + ' · ключ родителя ' + rnd(4) + '-' + rnd(4) + '-' + rnd(4) + '. Ключи одноразовые.';
  };
}
