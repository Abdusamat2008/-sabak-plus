// Проверка заголовков безопасности: ни одна страница и ни один сценарий не должны нарушать CSP. Нужен сервер: node scripts/serve-headers.js 8766
const {chromium}=require('playwright');let fails=0;const ok=(c,m)=>{console.log((c?'OK  ':'FAIL ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:430,height:900},serviceWorkers:'block'});const p=await c.newPage();const viol=[];
p.on('console',m=>{if(/Content Security Policy|Refused to/i.test(m.text()))viol.push(m.text().slice(0,160))});p.on('pageerror',e=>viol.push('ERR '+e.message));
await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>console.log('Content Security Policy '+e.violatedDirective+' '+e.blockedURI+' @'+location.pathname+location.hash+' '+(e.sample||'').slice(0,50))));
const H='http://localhost:8766';
const r=await p.goto(H+'/app');const h=r.headers();
ok(/default-src 'self'/.test(h['content-security-policy']||''),'CSP отдаётся');ok(h['x-frame-options']==='DENY','запрет вставки в iframe');ok(/max-age/.test(h['strict-transport-security']||''),'HSTS');ok(/camera=\(self\)/.test(h['permissions-policy']||''),'камера разрешена только своему сайту');
for(const u of ['/','/about','/features','/faq','/safety','/privacy','/how','/roles','/connect']){await p.goto(H+u);await p.waitForTimeout(250)}
await p.goto(H+'/app?demo=1');await p.waitForTimeout(700);
for(const role of ['student','teacher','admin','super','parent']){await p.evaluate(r=>__sabak.S.login(r),role);await p.waitForTimeout(400);
 const hs=await p.evaluate(()=>[...new Set([...document.querySelectorAll('a[href^="#/"]')].map(a=>a.getAttribute('href')))].slice(0,40));for(const x of hs){await p.evaluate(x=>location.hash=x,x);await p.waitForTimeout(150)}}
await p.evaluate(()=>__sabak.S.login('student'));await p.waitForTimeout(300);await p.evaluate(()=>location.hash='#/student/coins');await p.waitForTimeout(500);await p.evaluate(()=>location.hash='#/student/id');await p.waitForTimeout(600);
const p2=await c.newPage();p2.on('console',m=>{if(/Content Security Policy|Refused to/i.test(m.text()))viol.push(m.text().slice(0,160))});await p2.goto(H+'/v/ABCD-EFGH.00000000000000000000');await p2.waitForTimeout(900);
ok(p2.url().includes('/app')&&p2.url().includes('#/v/ABCD'),'адрес /v/<код> открывается через 404-страховку: '+p2.url());
ok(viol.length===0,'нарушений CSP нет '+viol.slice(0,4).join(' | '));
await b.close();console.log(fails?'FAILS '+fails:'ALL OK');process.exit(fails?1:0)})();
