// 2.0.1: страница по QR (контакты, посещаемость), определение устройства, «Трафик» с картой Кыргызстана
const {chromium}=require('playwright');let fails=0;const ok=(c,m)=>{console.log((c?'OK  ':'FAIL ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(900);
// --- определение устройства
const dv=await p.evaluate(async()=>{const m=await import('/js/devices.js');return [
 m.detect('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',null,5),
 m.detect('Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Version/17.2 Mobile/15E148 Safari/604.1',null,5),
 m.detect('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',null,0),
 m.detect('Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 Version/17.1 Mobile/15E148 Safari/604.1',null,5)]});
ok(dv[0].kind==='phone'&&dv[0].os==='Android 14'&&dv[0].browser==='Chrome 120','Android-телефон + Chrome');
ok(dv[1].kind==='tablet'&&dv[1].browser==='Safari 17','iPad = планшет');
ok(dv[2].kind==='desktop'&&dv[2].os==='Windows'&&dv[2].browser==='Edge 120','Windows + Edge');
ok(dv[3].kind==='phone'&&dv[3].os==='iOS 17','iPhone');
// --- QR-страница
const tok=await p.evaluate(async()=>{const m=await import('/js/v2data.js'),S=await import('/js/store.js');return m.demoToken(S.state().students[0])});
await p.evaluate(()=>__sabak.S.login('teacher'));await p.waitForTimeout(500);
await p.evaluate(t=>{location.hash='#/v/'+t},tok);await p.waitForTimeout(600);
const tx=await p.textContent('.vf-res');
ok(tx.includes('Удостоверение подлинное')&&tx.includes('Сегодня в школе')&&tx.includes('Связаться с родителями'),'QR-страница: подлинность, посещаемость, контакты родителей');
ok(await p.$('.vf-par a[href^="tel:"]')!==null,'у родителя есть кнопка звонка');
// родитель не видит служебную страницу
await p.evaluate(()=>__sabak.S.login('parent'));await p.waitForTimeout(500);
await p.evaluate(t=>{location.hash='#/v/'+t},tok);await p.waitForTimeout(500);
ok(!(await p.textContent('main')).includes('Связаться с родителями')&&(await p.textContent('main')).includes('только сотрудники'),'родитель не открывает карточку по QR');
// --- Трафик
await p.evaluate(()=>__sabak.S.login('super'));await p.waitForTimeout(600);
await p.evaluate(()=>{location.hash='#/super/traffic'});await p.waitForSelector('svg.kgmap',{timeout:5000});
ok((await p.$$('svg.kgmap path.land')).length===1,'карта Кыргызстана нарисована');
ok((await p.$$('svg.kgmap .kgdot')).length>=8,'на карте города с входами');
ok(await p.$('svg.kgmap .kgdot.live')!==null,'последнее место выделено');
ok((await p.textContent('main')).includes('Тип устройства')&&(await p.textContent('main')).includes('Последние входы'),'устройства и последние входы');
await p.selectOption('[data-sup=tr-days]','30');await p.waitForTimeout(500);
ok(await p.$('svg.kgmap')!==null,'смена периода работает');
for(const w of [360,768]){await p.setViewportSize({width:w,height:800});await p.waitForTimeout(300);ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,'трафик без горизонтальной прокрутки '+w);}
ok(errs.length===0,'нет ошибок JS '+errs.join('|'));
console.log(fails?'FAILS '+fails:'ALL OK');await b.close();process.exit(fails?1:0)})()
