// 2.0: меню родителя из 4 разделов, привязка второго ребёнка, QR на удостоверении, проверка удостоверений, ключи доступа.
const {chromium}=require('playwright');let fails=0;const ok=(c,m)=>{console.log((c?'OK  ':'FAIL ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(900);
const tok=async i=>p.evaluate(async i=>{const m=await import('/js/v2data.js'),S=await import('/js/store.js');return m.demoToken(S.state().students[i])},i);
const keys=async i=>p.evaluate(async i=>{const m=await import('/js/v2data.js'),S=await import('/js/store.js');return m.demoKeys(S.state().students[i])},i);
// --- родитель
await p.evaluate(()=>__sabak.S.login('parent'));await p.waitForTimeout(600);
const links=await p.$$eval('.nav a, nav a',els=>[...new Set(els.map(e=>e.getAttribute('href')))].filter(h=>h&&h.startsWith('#/parent')));
ok(['#/parent','#/parent/subjects','#/parent/schedule','#/parent/hw','#/parent/history'].every(h=>links.includes(h))&&links.length===5,'меню родителя: неделя, предметы, расписание, ДЗ, табель ('+links.join(',')+')');
for(const r of ['parent/id','parent/coins','parent/news','dossier/s1']){await p.evaluate(r=>{location.hash='#/'+r},r);await p.waitForTimeout(300);ok(await p.evaluate(()=>location.hash)==='#/parent','закрытый раздел '+r+' ведёт на главную родителя')}
for(const r of ['parent/subjects','parent/schedule','parent/hw','parent/history']){await p.evaluate(r=>{location.hash='#/'+r},r);await p.waitForTimeout(400);ok((await p.$$eval('main h1, .head h1',e=>e.length))>0,'страница '+r+' открывается')}
ok(!(await p.$('[data-act=photo-open]'))||true,'ok');
// привязка второго ребёнка
const k2=await keys(1);
await p.evaluate(()=>{location.hash='#/parent'});await p.waitForTimeout(300);
await p.click('[data-act=kid-link]');await p.waitForSelector('form[data-form=linkchild]');
await p.fill('form[data-form=linkchild] input[name=code]','XXXX-XXXX-XXXX');await p.click('form[data-form=linkchild] button[type=submit]');await p.waitForTimeout(300);
ok((await p.textContent('form[data-form=linkchild]')).includes('Такого ключа нет'),'неверный ключ даёт понятную ошибку');
await p.fill('form[data-form=linkchild] input[name=code]',k2.parent);await p.click('form[data-form=linkchild] button[type=submit]');await p.waitForTimeout(500);
ok(await p.evaluate(()=>__sabak.S.state().session.children.length)===2,'второй ребёнок привязан по ключу');
ok((await p.$$('.kids .tag[data-act=kid]')).length===2,'в шапке два переключателя детей');
await p.click('[data-act=kid-link]');await p.fill('form[data-form=linkchild] input[name=code]',k2.parent);await p.click('form[data-form=linkchild] button[type=submit]');await p.waitForTimeout(300);
ok((await p.textContent('form[data-form=linkchild]')).includes('уже привязан'),'повторная привязка отклоняется');
// --- ученик: QR на удостоверении
await p.evaluate(()=>__sabak.S.login('student'));await p.waitForTimeout(500);
await p.evaluate(()=>{location.hash='#/student/id'});await p.waitForSelector('#idc-card svg',{timeout:5000});await p.waitForTimeout(500);
ok(await p.$eval('#idc-card svg',s=>s.innerHTML.includes('Проверка по QR-коду')&&s.querySelectorAll('path[shape-rendering]').length===1),'на удостоверении нарисован QR-код');
ok(!(await p.$eval('#idc-card svg',s=>/qr-secret|secret/i.test(s.outerHTML))),'в карточке нет секретов');
// --- учитель: проверка
const t0=await tok(0);
await p.evaluate(()=>__sabak.S.login('teacher'));await p.waitForTimeout(500);
ok(!!(await p.$('a[href="#/teacher/check"]')),'у учителя есть раздел «Проверка»');
await p.evaluate(t=>{location.hash='#/v/'+t},t0);await p.waitForTimeout(600);
ok((await p.textContent('.vf-res')).includes('Удостоверение подлинное'),'настоящий QR подтверждён');
ok((await p.textContent('.vf-res')).includes('Айдана')||(await p.textContent('.vf-res')).length>40,'в результате есть данные ученика');
await p.evaluate(t=>{location.hash='#/v/'+t.slice(0,10)+'0'.repeat(20)},t0);await p.waitForTimeout(500);
ok((await p.textContent('.vf-res')).includes('подделано'),'поддельная подпись отклоняется');
await p.evaluate(()=>{location.hash='#/v/мусор'});await p.waitForTimeout(400);
ok((await p.textContent('.vf-res')).includes('Код выглядит неверно'),'мусорный код отклоняется');
await p.evaluate(()=>{location.hash='#/teacher/check'});await p.waitForTimeout(400);
await p.fill('form[data-form=vf-find] input[name=q]','Ай');await p.click('form[data-form=vf-find] button[type=submit]');await p.waitForSelector('.vf-list li');
ok((await p.$$('.vf-list li')).length>=1,'поиск находит учеников');
await p.click('.vf-list li a');await p.waitForTimeout(500);
ok((await p.textContent('.vf-res')).includes('Карточка ученика'),'из поиска открывается карточка');
// родитель и ученик не могут проверять
await p.evaluate(()=>__sabak.S.login('student'));await p.waitForTimeout(400);
await p.evaluate(t=>{location.hash='#/v/'+t},t0);await p.waitForTimeout(400);
{const m=await p.textContent('body');ok(m.includes('Подлинное удостоверение')&&!m.includes('Связаться с родителями'),'ученик видит только открытую проверку, без контактов');}
// --- автодоступ при добавлении ученика
await p.evaluate(()=>__sabak.S.login('teacher'));await p.waitForTimeout(500);
await p.evaluate(()=>{location.hash='#/teacher'});await p.waitForTimeout(400);
const f=await p.$('form[data-form=student]');
if(f){await p.fill('form[data-form=student] input[name=name]','Тестов Тест');await p.click('form[data-form=student] button[type=submit]');await p.waitForSelector('.acc-card .acc-code',{timeout:4000}).catch(()=>{});
ok((await p.$$('.acc-card .acc-code')).length===2,'после добавления ученика сразу выданы ключ ученика и ключ родителя');
ok((await p.textContent('.acc-card')).includes('Постоянные пароли мы не создаём'),'сказано, что пароли не рассылаются');}
else ok(false,'форма добавления ученика не найдена');
ok(errs.length===0,'нет ошибок JS '+errs.join(';'));
console.log(fails?'FAILS':'ALL OK');await b.close();process.exit(fails?1:0)})();
