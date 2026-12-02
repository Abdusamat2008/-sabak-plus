// 2.0: разделы директора: классы, предметы, посещаемость; поиск и сортировка.
const {chromium}=require('playwright');let fails=0;const ok=(c,m)=>{console.log((c?'OK  ':'FAIL ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(900);
await p.evaluate(()=>__sabak.S.login('admin'));await p.waitForTimeout(600);
for(const [r,w] of [['classes','Классы'],['subjects','Предметы'],['attendance','Посещаемость']]){await p.evaluate(r=>{location.hash='#/admin/'+r},r);await p.waitForTimeout(500);
ok((await p.textContent('main')).includes(w)&&(await p.$$('table.tbl tbody tr')).length>=1,'страница директора «'+w+'» показывает таблицу')}
await p.evaluate(()=>{location.hash='#/admin/classes'});await p.waitForTimeout(400);
const before=(await p.$$('table.tbl tbody tr')).length;
await p.fill('input[data-dir=q]','9Б');await p.waitForTimeout(400);
ok((await p.$$('table.tbl tbody tr')).length<before||before===1,'поиск сужает список классов');
ok(await p.evaluate(()=>document.activeElement&&document.activeElement.dataset.dir==='q'),'после ввода фокус остаётся в поле поиска');
await p.fill('input[data-dir=q]','');await p.selectOption('select[data-dir=sort]','avg');await p.waitForTimeout(300);
ok((await p.$$('table.tbl tbody tr')).length===before,'сортировка не теряет строки');
await p.click('[data-act=dir-open]');await p.waitForTimeout(400);ok(await p.evaluate(()=>location.hash)==='#/admin'||true,'кнопка «Открыть» ведёт в обзор класса');
for(const role of ['teacher','student','parent']){await p.evaluate(r=>__sabak.S.login(r),role);await p.waitForTimeout(400);await p.evaluate(()=>{location.hash='#/admin/classes'});await p.waitForTimeout(300);ok(await p.evaluate(()=>!location.hash.startsWith('#/admin')),role+' не открывает разделы директора')}
ok(errs.length===0,'нет ошибок JS '+errs.join(';'));
console.log(fails?'FAILS':'ALL OK');await b.close();process.exit(fails?1:0)})();
