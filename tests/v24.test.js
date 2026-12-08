// 2.3.0: загрузка печати школы — очистка снимка, предпросмотр, удостоверение, мобильная вёрстка
const {chromium}=require('playwright');let fails=0;const ok=(c,m)=>{console.log((c?'OK  ':'FAIL ')+m);if(!c)fails++};
(async()=>{const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(/Content Security/.test(m.text()))errs.push(m.text())});
await p.goto('http://localhost:8765/app.html?demo=1');await p.waitForTimeout(800);await p.evaluate(()=>__sabak.S.login('admin'));await p.waitForTimeout(400);
await p.evaluate(()=>{location.hash='#/admin/seal'});await p.waitForTimeout(700);
let tx=await p.textContent('body');ok(tx.includes('Как подготовить печать')&&tx.includes('Почему PNG'),'страница с инструкцией');
// синтетический «плохой» снимок: неровный свет, шум, пыль, синий оттиск
const png=await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=900;c.height=700;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,900,700);g.addColorStop(0,'#f4f2ea');g.addColorStop(1,'#b9b7ae');x.fillStyle=g;x.fillRect(0,0,900,700);
 x.strokeStyle='#1d3fa0';x.lineWidth=7;x.beginPath();x.arc(450,350,220,0,7);x.stroke();x.lineWidth=3;x.beginPath();x.arc(450,350,170,0,7);x.stroke();x.fillStyle='#1d3fa0';x.font='bold 54px serif';x.textAlign='center';x.fillText('ШКОЛА №7',450,365);
 const id=x.getImageData(0,0,900,700),d=id.data;for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*26;d[i]+=n;d[i+1]+=n;d[i+2]+=n}
 for(let k=0;k<40;k++){const px=Math.random()*900|0,py=Math.random()*700|0;if(Math.hypot(px-450,py-350)>260){for(let a=0;a<2;a++)for(let b2=0;b2<2;b2++){const j=((py+b2)*900+px+a)*4;d[j]=d[j+1]=d[j+2]=40}}}
 x.putImageData(id,0,0);return c.toDataURL('image/jpeg',.8).split(',')[1]});
require('fs').writeFileSync('/tmp/seal_test.jpg',Buffer.from(png,'base64'));
await p.setInputFiles('[data-seal=file]','/tmp/seal_test.jpg');await p.waitForSelector('#seal-prev',{timeout:15000});
const r=await p.evaluate(()=>new Promise(ok=>{const i=document.getElementById('seal-prev'),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let tr=0,ink=0;for(let k=3;k<d.length;k+=4){if(d[k]<10)tr++;else if(d[k]>200)ink++}ok({w:c.width,h:c.height,tr:tr/(d.length/4),ink:ink/(d.length/4),c0:[d[0],d[1],d[2],d[3]]})}));
console.log(JSON.stringify(r));
ok(r.w===r.h&&r.w>=300,'результат квадратный '+r.w+'px');
ok(r.tr>.5&&r.tr<.97,'фон прозрачный ('+(r.tr*100|0)+'%)');
ok(r.ink>.02&&r.ink<.4,'чернила сохранены ('+(r.ink*100|0)+'%)');
ok(r.c0[3]<10,'угол прозрачный: тень и градиент убраны');
// нет пылинок вне печати: считаем компоненты грубо — в углах пусто
tx=await p.textContent('body');ok(/Печать получилась|подойдёт|переснять/.test(tx),'есть отчёт качества');
// без галочки сохранить нельзя
ok(await p.$eval('[data-act=seal-save]',e=>e.disabled),'без подтверждения прав сохранить нельзя');
await p.check('[data-seal=ok]');await p.waitForTimeout(200);
// мобильная вёрстка
ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'нет горизонтальной прокрутки на 360px');
await p.click('[data-act=seal-save]');await p.waitForTimeout(800);
const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('sabak.demo.seal')||'null'));
ok(saved&&saved.png.startsWith('iVBORw0KGgo'),'PNG сохранён (iVBORw0KGgo)');
ok(saved&&saved.png.length*.75<400*1024,'размер меньше 400 КБ: '+(saved?Math.round(saved.png.length*.75/1024):0)+' КБ');
// сервер-подобные проверки демо
const bad=await p.evaluate(async()=>{const V=await import('/js/v9data.js');return [await V.call('school_seal_set',{p_png_b64:'PHN2Zz4=',p_w:200,p_h:200}),await V.call('school_seal_set',{p_png_b64:'iVBORw0KGgoAAAA',p_w:5000,p_h:200})]});
ok(bad.every(x=>x.ok===false&&x.error==='seal_format'),'не-PNG и неверный размер отклоняются');
// удостоверение
await p.evaluate(()=>__sabak.S.login('student'));await p.waitForTimeout(500);await p.evaluate(()=>{location.hash='#/student/id'});await p.waitForTimeout(1500);
let has=await p.evaluate(()=>!!document.querySelector('#idc-card image[href^="data:image/png"]'));
if(!has){await p.evaluate(()=>{location.hash='#/dossier'});}
ok(has,'на удостоверении — загруженная печать');
// удаление
await p.evaluate(()=>__sabak.S.login('admin'));await p.waitForTimeout(400);await p.evaluate(()=>{location.hash='#/admin/seal'});await p.waitForTimeout(700);
await p.click('[data-act=seal-del]');await p.waitForTimeout(500);
ok(await p.evaluate(()=>localStorage.getItem('sabak.demo.seal')===null),'удаление возвращает автоматическую печать');
// ученик не может
await p.evaluate(()=>__sabak.S.login('student'));await p.waitForTimeout(400);
const f=await p.evaluate(async()=>{const V=await import('/js/v9data.js');return V.call('school_seal_delete')});ok(f.ok===false&&f.error==='forbidden','ученик не меняет печать');
ok(errs.length===0,'нет ошибок консоли/CSP '+errs.join('|'));
await b.close();console.log(fails?'FAILS '+fails:'ALL OK');process.exit(fails?1:0)})();
