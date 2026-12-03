// 2.0.2: открытая проверка по QR без входа, путь /v/<код>, манифест PWA
const {chromium}=require('playwright');let fails=0;const ok=(c,m)=>{console.log((c?'OK  ':'FAIL ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();const errs=[];
const tok=await (async()=>{const p=await b.newPage();await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(800);const t=await p.evaluate(async()=>{const m=await import('/js/v2data.js'),S=await import('/js/store.js');return [m.demoToken(S.state().students[0]),S.state().students[0].name]});await p.close();return t})();
// 1) чистый браузер, нет входа
const ctx=await b.newContext({serviceWorkers:'block'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(800);await p.evaluate(t=>{location.hash='#/v/'+t},tok[0]);await p.waitForTimeout(1000);
let tx=await p.textContent('body');
ok(tx.includes('Удостоверение подлинное')&&tx.includes(tok[1]),'без входа видно подлинность и ФИО');
ok(!tx.includes('Связаться с родителями')&&!tx.includes('Сегодня в школе'),'без входа нет контактов и посещаемости');
ok(await p.$('[data-act=vf-login]')!==null,'есть кнопка входа для сотрудников');
// 2) подделка
await p.evaluate(()=>{location.hash='#/v/ABCD-EFGH.00000000000000000000'});await p.waitForTimeout(700);
ok((await p.textContent('body')).includes('не подтверждено'),'неверный код — не подтверждено');
// 3) путь /v/ превращается в хэш (как на Vercel после rewrite)
await p.route('**/v/**',r=>r.fulfill({status:200,contentType:'text/html',body:require('fs').readFileSync('app.html','utf8')}));
await p.goto('http://localhost:8765/v/'+tok[0]);await p.waitForTimeout(1200);
console.log(p.url());ok(p.url().includes('/app#/v/'),'/v/<код> переписан в #/v/');
ok((await p.textContent('body')).includes('Удостоверение подлинное'),'страница по /v/ открывается без входа');
// 4) staff после входа видит полную карточку
await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(800);await p.evaluate(()=>__sabak.S.login('teacher'));await p.waitForTimeout(400);
await p.evaluate(t=>{location.hash='#/v/'+t},tok[0]);await p.waitForTimeout(700);
ok((await p.textContent('body')).includes('Связаться с родителями'),'сотрудник видит полную карточку');
// 5) QR ведёт на /v/
const link=await p.evaluate(async t=>{const q=await import('/js/qr.js');return q.link(t)},tok[0]);
ok(/\/v\/[A-Z0-9-]{9}\./.test(link)&&!link.includes('#'),'QR-ссылка: короткий путь /v/');
// 6) манифест и vercel
const mf=JSON.parse(require('fs').readFileSync('manifest.webmanifest','utf8')),vc=JSON.parse(require('fs').readFileSync('vercel.json','utf8'));
ok(mf.handle_links==='preferred'&&mf.launch_handler&&mf.id==='/app','манифест: перехват ссылок PWA');
ok(vc.rewrites.some(r=>r.source==='/v/:token'&&r.destination==='/app.html'),'vercel: rewrite /v/:token');
ok(errs.length===0,'нет ошибок JS '+errs.join('|'));
console.log(fails?'FAILS '+fails:'ALL OK');await b.close();process.exit(fails?1:0)})()
