// motion layer: decorative only, the page works without it
(()=>{
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const all=s=>[...document.querySelectorAll(s)];
const head=document.querySelector('header'), bar=document.createElement('i');bar.id='progress';document.body.append(bar);
const links=all('nav a').map(a=>[a,document.getElementById((a.getAttribute('href')||'').split('#')[1])]).filter(x=>x[1]);
const scroll=()=>{const max=document.documentElement.scrollHeight-innerHeight;bar.style.transform=`scaleX(${max>0?scrollY/max:0})`;head?.classList.toggle('small',scrollY>30);
  links.forEach(([a,s])=>{const r=s.getBoundingClientRect();a.classList.toggle('on',r.top<innerHeight*.45&&r.bottom>innerHeight*.45)})};
addEventListener('scroll',scroll,{passive:true});scroll();
if(calm)return;

// wordmark letters rise one by one
all('.giant').forEach(g=>{const parts=[...g.childNodes].flatMap(n=>n.nodeType===3?[...n.textContent.trim()]:[n.outerHTML]);g.innerHTML=parts.map((c,i)=>`<span style="--i:${i}">${c}</span>`).join('');g.classList.add('split')});

// reveal on scroll, with a stagger inside each group
const items=all('main section h2, main section .eyebrow, main section h2 + p, .card, .row, .scroll, details, .warn, .strip>div').filter(e=>!e.closest('#stats,#heroPools,.card .card')&&!(e.matches('.row')&&e.closest('.card')));
const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;const t=e.target;t.classList.add('in');io.unobserve(t);
  setTimeout(()=>{t.classList.remove('rv','in');t.style.removeProperty('--d')},1400)}),{threshold:.08});
items.forEach(e=>{const i=[...e.parentElement.children].indexOf(e);e.style.setProperty('--d',Math.min(i,5)*90+'ms');e.classList.add('rv');io.observe(e)});

// numbers in the example position count up
const count=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;count.unobserve(e.target);const el=e.target,m=el.textContent.match(/^(\$?)([\d,.]+)$/);if(!m)return;
  const to=+m[2].replace(/,/g,''),dec=(m[2].split('.')[1]||'').length,t0=performance.now();
  const step=t=>{const k=Math.min((t-t0)/1200,1),v=to*(1-Math.pow(1-k,3));el.textContent=m[1]+v.toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec});if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)}));
all('.mock .grid4 b').forEach(b=>count.observe(b));

// how-it-works: highlight one step after another
const steps=all('#how .step');let n=0;if(steps.length){const tick=()=>{steps.forEach((s,i)=>s.classList.toggle('lit',i===n%steps.length));n++};tick();setInterval(tick,2200)}

// flash demo values that change
const stats=document.getElementById('stats');
if(stats){let old=all('#stats b').map(b=>b.textContent);new MutationObserver(()=>{const now=all('#stats b');now.forEach((b,i)=>{if(old[i]!==undefined&&old[i]!==b.textContent)b.classList.add('flash')});old=now.map(b=>b.textContent)}).observe(stats,{childList:true})}

// soft light that follows the pointer over cards
addEventListener('pointermove',e=>{const c=e.target.closest?.('.card');if(!c)return;const r=c.getBoundingClientRect();c.style.setProperty('--x',e.clientX-r.left+'px');c.style.setProperty('--y',e.clientY-r.top+'px')},{passive:true});

// flowing ink strands behind the hero
const cv=document.createElement('canvas');cv.id='ink';cv.setAttribute('aria-hidden','true');document.body.prepend(cv);
const g=cv.getContext('2d');let W,H,mx=.5,my=.4,sx=.5,sy=.4,drops=[];
const size=()=>{const d=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0);
  drops=Array.from({length:Math.round(W/45)},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.8+.6,v:Math.random()*.25+.08}))};
size();addEventListener('resize',size);addEventListener('pointermove',e=>{mx=e.clientX/W;my=e.clientY/H},{passive:true});
// aurora on water: soft ribbons with fine moving lines, in the Violet Break colours
const bands=[['239,216,242',.30,1.0,150,0],['131,82,207',.44,.42,150,1.7],['100,48,186',.60,.36,165,3.1],['64,24,136',.76,.24,130,4.6],['9,7,15',.88,.07,70,5.9]];
const draw=t=>{requestAnimationFrame(draw);if(document.hidden)return;sx+=(mx-sx)*.03;sy+=(my-sy)*.03;g.clearRect(0,0,W,H);
  bands.forEach(([c,base,al,thick,ph],n)=>{
    const wave=(x,o)=>{const u=x/W;return H*(base-(u-.5)*.22)
      +Math.sin(u*4.2+t*.00045+ph+o*.9)*(46+sy*40)
      +Math.sin(u*9.5-t*.0007+ph*2+o*1.7)*17
      +Math.sin(u*23+t*.0012+o*3)*4
      +(sy-.5)*80*Math.exp(-Math.pow((u-sx)*4,2))};
    const path=(o,dy)=>{for(let x=0;x<=W+16;x+=16){const y=wave(x,o)+dy;x?g.lineTo(x,y):g.moveTo(x,y)}};
    // glow: stacked translucent sheets give a soft edge without a costly blur
    for(let k=0;k<4;k++){const h=thick*(1-k*.22);g.beginPath();path(0,-h/2);
      for(let x=W+16;x>=0;x-=16)g.lineTo(x,wave(x,.6)+h/2);g.closePath();g.fillStyle=`rgba(${c},${al*.2})`;g.fill()}
    for(let l=0;l<7;l++){g.beginPath();path(l*.11,(l-3)*thick/8);
      g.strokeStyle=`rgba(${n?c:'131,82,207'},${(.48-.11*Math.abs(l-3))*(n==4?.4:1)})`;g.lineWidth=l==3?1.6:.9;g.stroke()}
  });
  g.fillStyle='rgba(131,82,207,.3)';drops.forEach(p=>{p.y-=p.v;if(p.y<-4){p.y=H+4;p.x=Math.random()*W}g.beginPath();g.arc(p.x+Math.sin(t*.0006+p.y*.02)*6,p.y,p.r,0,7);g.fill()})};
requestAnimationFrame(draw);

// liquid surface in the price drawing keeps moving
const well=document.getElementById('well');
if(well){const wave=t=>{requestAnimationFrame(wave);const p=well.querySelector('path');if(!p)return;p.dataset.y||=p.getAttribute('d').match(/M10 ([\d.]+)/)[1];const y=+p.dataset.y,a=Math.sin(t*.0022)*9;
  p.setAttribute('d',`M10 ${y} q50 ${-a} 100 0 t100 0 t100 0 t100 0 V180 H10Z`)};requestAnimationFrame(wave)}
})();
