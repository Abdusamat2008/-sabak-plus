// 0.15: причины оценок («3» по желанию, «2» обязательно), новый стиль по умолчанию, предварительный итог четверти в журнале.
const {chromium}=require('playwright');let fails=0;const ok=(c,m)=>{console.log((c?'OK  ':'FAIL ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(900);
ok(await p.evaluate(()=>document.documentElement.dataset.contrast)==='std','по умолчанию включён стиль «Жаңы дем» (std)');
await p.evaluate(()=>__sabak.S.login('teacher'));await p.waitForTimeout(600);
const btn=v=>`.jrow:nth-of-type(1) [data-act=grade][data-v="${v}"]`;
// «3»: окно причин, поставить можно и без причины
await p.click(btn(3));await p.waitForSelector('.gr-modal');
ok(await p.$eval('.gr-modal button[type=submit]',e=>!e.disabled),'для «3» кнопка доступна без причины');
const rs=await p.$$eval('.gr-modal .rs',els=>els.map(e=>e.textContent));
ok(['Опоздал','Телефон','формы','Пропуск'].every(w=>rs.some(t=>t.includes(w))),'в списке есть новые причины: опоздал, телефон, форма, пропуск');
await p.click('.gr-modal [data-v=late]');await p.click('.gr-modal button[type=submit]');await p.waitForTimeout(400);
ok(!(await p.$('.gr-modal')),'окно закрылось после сохранения');
const title=await p.$$eval('.jrow:nth-of-type(1) .jrecent .g',els=>els.map(e=>e.title).join('|'));
ok(/Опоздал/.test(title),'у оценки «3» видна причина «опоздал»');
// «2»: без причины нельзя
await p.click(btn(2));await p.waitForSelector('.gr-modal');
ok(await p.$eval('.gr-modal button[type=submit]',e=>e.disabled),'для «2» без причины кнопка выключена');
await p.click('.gr-modal [data-v=phone]');ok(await p.$eval('.gr-modal button[type=submit]',e=>!e.disabled),'после выбора причины кнопка включается');
await p.click('.gr-modal [data-act=gr-cancel] >> nth=-1').catch(()=>{});
ok(errs.length===0,'нет ошибок JS '+errs.join(';'));
console.log(fails?'FAILS':'ALL OK');await b.close();process.exit(fails?1:0)})();
