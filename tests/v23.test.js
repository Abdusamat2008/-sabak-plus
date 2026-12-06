// 2.2: Алтын (PIN, лимиты, скрытие баланса кнопкой/встряхиванием, бонус), страница удостоверения, 404-страховка, функции «Үн»
const {chromium}=require('playwright');const fs=require('fs');
let fails=0;const ok=(c,m)=>{console.log((c?'OK  ':'FAIL ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:430,height:900},serviceWorkers:'block'});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const go=async h=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(600)};const T=()=>p.innerText('body');
await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(800);
await p.evaluate(()=>{__sabak.S.login('student')});await p.waitForTimeout(500);
// профиль в «Үн», чтобы можно было переводить
await p.evaluate(async()=>{const V=await import('/js/v8data.js');await V.call('th_profile_save',{p_username:'sender_one',p_name:'Отправитель',p_bio:'',p_emoji:'🙂',p_theme:'ocean',p_accent:'#2352D8'})});
await go('#/student/coins');
ok(await p.$('.mb-card .mb-guil')!==null&&await p.$('.mb-coin')!==null,'новая карточка Алтына');
const bal0=Number((await p.innerText('.mb-bal')).replace(/\D/g,''));ok(bal0>=90,'баланс виден: '+bal0);
// кнопка «Скрыть»
ok((await p.innerText('.mb-eye')).trim()==='Скрыть','кнопка называется «Скрыть»');
await p.click('.mb-eye');await p.waitForTimeout(300);
ok(!/\b\d{2,}\s*алт/.test(await p.innerText('.mb-card'))&&await p.$$eval('.mb-mask i',a=>a.length)>=6,'после «Скрыть» баланса не видно, вместо него точки');
ok((await p.innerText('.mb-eye')).trim()==='Показать','кнопка стала «Показать»');
await p.click('.mb-eye');await p.waitForTimeout(300);ok(Number((await p.innerText('.mb-bal')).replace(/\D/g,''))===bal0,'«Показать» возвращает баланс');
// встряхивание
await p.evaluate(()=>{localStorage.setItem('sabak.mb.shake','true')});await go('#/student/home');await go('#/student/coins');
await p.evaluate(()=>{let s=1;for(let i=0;i<5;i++){const e=new Event('devicemotion');e.accelerationIncludingGravity={x:s*30,y:0,z:9.8};window.dispatchEvent(e);s=-s}});
// события нужно разнести по времени (>60 мс)
for(let i=0;i<5;i++){await p.evaluate(i=>{const e=new Event('devicemotion');e.accelerationIncludingGravity={x:(i%2?-1:1)*30,y:0,z:9.8};window.dispatchEvent(e)},i);await p.waitForTimeout(90)}
await p.waitForTimeout(300);ok(await p.$('.mb-mask i')!==null,'встряхивание скрывает баланс (красивые точки)');
await p.waitForTimeout(1700);
for(let i=0;i<5;i++){await p.evaluate(i=>{const e=new Event('devicemotion');e.accelerationIncludingGravity={x:(i%2?-1:1)*30,y:0,z:9.8};window.dispatchEvent(e)},i);await p.waitForTimeout(90)}
await p.waitForTimeout(500);ok(!/•••/.test(await p.innerText('.mb-card'))&&await p.$('.mb-mask')===null&&Number((await p.innerText('.mb-bal')).replace(/\D/g,''))===bal0,'повторное встряхивание показывает баланс');
// переводы: PIN обязателен
await p.click('.mb-tabs button[data-v=send]');await p.waitForTimeout(400);
ok(/Придумайте PIN/.test(await T()),'без PIN сначала предлагают придумать PIN');
await p.fill('input[name=pin]','1111');await p.fill('input[name=pin2]','1111');await p.click('form[data-form=mb-pin] button[type=submit]');await p.waitForTimeout(400);
ok(/простой PIN/.test(await T()),'слабый PIN отклонён');
await p.fill('input[name=pin]','7391');await p.fill('input[name=pin2]','7391');await p.click('form[data-form=mb-pin] button[type=submit]');await p.waitForTimeout(500);
ok(await p.$('form[data-form=mb-tr]')!==null,'после PIN открыта форма перевода');
await p.fill('input[name=to]','volley_kg');await p.click('.amts button[data-v="10"]');await p.waitForTimeout(200);ok(await p.inputValue('input[name=to]')==='volley_kg','выбор суммы не стирает @username');await p.click('form[data-form=mb-tr] button[type=submit]');await p.waitForTimeout(400);
ok(/Проверьте перевод/.test(await T())&&await p.$('form[data-form=mb-tr-send] input[name=pin]')!==null,'подтверждение требует PIN');
await p.fill('input[name=pin]','0000');await p.click('form[data-form=mb-tr-send] button[type=submit]');await p.waitForTimeout(400);
ok(/Неверный PIN/.test(await T()),'неверный PIN не пропускает');
await p.fill('input[name=pin]','7391');await p.click('form[data-form=mb-tr-send] button[type=submit]');await p.waitForTimeout(500);
ok(/Перевод выполнен/.test(await T()),'верный PIN — перевод выполнен');
// повтор с тем же ключом не списывает дважды
const dbl=await p.evaluate(async()=>{const V=await import('/js/v8data.js');const a=await V.call('coin_transfer',{p_username:'volley_kg',p_amount:3,p_note:null,p_pin:'7391',p_key:'k-test-12345678'});const b=await V.call('coin_transfer',{p_username:'volley_kg',p_amount:3,p_note:null,p_pin:'7391',p_key:'k-test-12345678'});const st=await V.call('coin_state',{});return [a.balance,b.balance,b.replayed,st.balance]});
ok(dbl[0]===dbl[1]&&dbl[2]===true&&dbl[3]===dbl[0],'один ключ — одно списание');
const lim=await p.evaluate(async()=>{const V=await import('/js/v8data.js');const e=[];for(let i=0;i<5;i++){const r=await V.call('coin_transfer',{p_username:'volley_kg',p_amount:1,p_note:null,p_pin:'7391',p_key:'kk-'+i+'-abcdefgh'});e.push(r.error||'ok')}return e});
ok(lim.includes('same_user_limit')||lim.includes('too_fast'),'лимит переводов одному человеку/в час работает: '+lim.join(','));
const lk=await p.evaluate(async()=>{const V=await import('/js/v8data.js');let r;for(let i=0;i<6;i++)r=await V.call('coin_transfer',{p_username:'volley_kg',p_amount:1,p_note:null,p_pin:'0001'});return r.error});
ok(lk==='pin_locked','5 неверных PIN — блокировка');
// бонус
await go('#/student/home');await go('#/student/coins');await p.click('.mb-tabs button[data-v=home]');await p.waitForTimeout(300);ok(/Недельный бонус/.test(await T()),'карточка недельного бонуса');
// QR-страница
const tok='M7VF-8HW9.F1733E83F2734016F373';
await p.evaluate(t=>{location.hash='#/v/'+t},tok);await p.waitForTimeout(800);
ok(await p.$('.vfp')!==null,'страница проверки в новом дизайне');
// 404-страховка
const p2=await ctx.newPage();await p2.route('**/v/'+tok,r=>r.fulfill({status:404,contentType:'text/html',body:fs.readFileSync('404.html','utf8')}));
await p2.goto('http://localhost:8765/v/'+tok);await p2.waitForTimeout(900);
ok(p2.url().includes('/app')&&p2.url().includes('#/v/'+tok),'404-страница перенаправляет /v/<код> в приложение: '+p2.url());
// Үн
await go('#/student/un');await p.waitForTimeout(500);
ok(await p.$('.calm')!==null,'карточка «Мой покой»');
await p.evaluate(()=>{localStorage.setItem('sabak.un.calm',JSON.stringify({quiet:false,nocount:true}))});await go('#/student/home');await go('#/student/un');
ok(await p.$('.un-nocount')!==null,'режим без счётчиков включается');
ok(errs.length===0,'нет ошибок в консоли '+errs.join('|'));
await b.close();console.log(fails?'FAILS '+fails:'ALL OK');process.exit(fails?1:0)})();
