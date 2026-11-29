/* Страницы сайта: калькулятор оценки (/how), вкладки ролей (/roles), счётчики и столбики опроса (/about). */
(()=>{const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* калькулятор: контрольная ×2; итог твёрдый, когда набрано 6 баллов (как для четверти в 40 учебных дней) */
if($('#calc')){const NEED=6,st={type:'hw',list:[]},chips=$('#chips');
 const round=x=>Math.floor(x+.5+1e-9),fmt=x=>x.toFixed(2).replace('.',',');
 function draw(){chips.replaceChildren(...st.list.map(o=>{const s=document.createElement('span');s.className='c g'+o.g+(o.w>1?' t':'');s.textContent=o.g;return s}));
  const L=st.list;if(!L.length){$('#cAvg').textContent='—';$('#cFin').textContent='—';$('#cNeed').textContent='Поставьте первую оценку';return}
  const pts=L.reduce((a,o)=>a+o.w,0),avg=L.reduce((a,o)=>a+o.g*o.w,0)/pts,fin=round(avg);
  $('#cAvg').textContent=fmt(avg);$('#cFin').textContent=fin;
  let msg;
  if(pts<NEED)msg='Пока предварительно: набрано '+pts+' из '+NEED+' баллов оценок. Итог станет твёрдым, когда оценок хватит.';
  else if(fin>=5)msg='Максимальный итог — отлично!';
  else{let n=0,s=L.reduce((a,o)=>a+o.g*o.w,0);while(n<20&&round((s+5*n)/(pts+n))<fin+1)n++;msg=n>=20?'До «'+(fin+1)+'» далеко':'До «'+(fin+1)+'» не хватает пятёрок: '+n}
  $('#cNeed').textContent=msg}
 $$('.seg button').forEach(b=>b.addEventListener('click',()=>{st.type=b.dataset.type;$$('.seg button').forEach(x=>x.classList.toggle('on',x===b))}));
 $$('.gbtns button').forEach(b=>b.addEventListener('click',()=>{if(st.list.length>=12)st.list.shift();st.list.push({g:+b.dataset.g,w:st.type==='test'?2:1});draw()}));
 $('#calcReset').addEventListener('click',()=>{st.list=[];draw()});draw()}
/* вкладки ролей */
if($('#rolebox')){const tabs=$$('.tabs [data-r]'),ps=$$('#rolebox .rp');
 tabs.forEach(t=>t.addEventListener('click',()=>{tabs.forEach(x=>x.setAttribute('aria-selected',x===t));ps.forEach((p,i)=>p.classList.toggle('on',i===+t.dataset.r))}))}
/* цифры и столбики опроса */
$$('[data-count]').forEach(e=>{const to=+e.dataset.count,suf=e.dataset.suf||'';if(RM){e.textContent=to+suf;return}
 const io=new IntersectionObserver(es=>{if(es[0].isIntersecting){io.disconnect();const t0=performance.now(),f=t=>{const k=Math.min(1,(t-t0)/900);e.textContent=Math.round(to*k)+suf;if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)}});io.observe(e)});
$$('.bar').forEach(b=>{const u=$('u',b);if(u)u.style.width=b.dataset.v+'%'});
})();
