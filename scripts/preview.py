# builds preview.html: the homepage plus a simulated app, as one self-contained file
import re,base64
rd=lambda f:open('site/'+f).read()
html=rd('index.html'); css=rd('style.css'); js=rd('home.js')
css=re.sub(r"@font-face\{[^}]*\}\n?","",css)
css="@import url('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&family=IBM+Plex+Mono:wght@400;500&display=swap');\n"+css
logo='data:image/svg+xml;base64,'+base64.b64encode(rd('logo.svg').encode()).decode()
body=html.split('<main>')[1].split('<script')[0]
head=f'''<header><div class="w"><a class="brand" href="#top"><img src="{logo}" alt="">FILLS</a><nav><a href="#how">How it works</a><a href="#safety">Safety</a><a href="#faq">FAQ</a></nav><div class="btns"><a class="btn dark" href="#demo">Try the demo <b>→</b></a></div></div></header>'''
demo='''<section id="demo"><div class="w"><div class="eyebrow">Demo app · simulation</div><h2>Try lending and borrowing.</h2><p>BLUE is a made-up coin. No wallet, no blockchain, no real money. It follows the Standard tier rules.</p>
<div class="grid2" style="margin-top:24px"><div class="card"><div class="row" style="border:0;padding-top:0"><h3>BLUE → borrow USDC</h3><span class="pill">Standard · 55%</span></div><div id="stats"></div></div>
<div class="card"><label for="act">Action</label><select id="act"><option value="post">Post BLUE collateral</option><option value="borrow">Borrow USDC</option><option value="repay">Repay USDC</option><option value="take">Take back collateral</option><option value="lend">Lend USDC</option><option value="unlend">Withdraw lent USDC</option></select>
<label for="amt">Amount</label><input id="amt" type="number" min="0" value="100000"><div class="btns" style="margin-top:12px"><button class="btn dark" id="do">Submit</button><button class="btn" id="year">Skip 1 year</button><button class="btn" id="liq">Run liquidator</button><button class="btn" id="reset">Reset</button></div>
<label for="px">BLUE average price</label><input type="range" id="px" min="10" max="200" value="100"><div class="log" id="out" role="status">Start by posting collateral.</div></div></div></div></section>'''
a=body.index('<section><div class="w"><div class="eyebrow">The app</div>'); b=body.index('<section><div class="w"><div class="eyebrow">Markets</div>')
body=body[:a]+demo+body[b:]
body=body.replace('href="app.html"','href="#demo"').replace('Open the app','Try the demo').replace('<a class="btn" href="docs.html">Read the docs</a>','<a class="btn" href="#safety">Read the risks</a>')
body=body.replace('<a href="docs.html#risks"><u>Read every risk →</u></a>','Also: the cap is per market, token names can be faked, USDC can be frozen, and lending services may be regulated.')
body=re.sub(r'<div class="btns"><a href="#demo">App</a>.*?</div>','',body)
body=body.replace('logo.svg',logo).replace('GeckoTerminal</span>','sample data</span>').replace('Public data from GeckoTerminal.','Sample data in this preview, with made-up coins.').replace('Live pools on Ink.','Pools table.').replace('contracts not deployed yet','preview, not deployed')
# sample pools and coin checker (the preview cannot call outside services)
start=js.index('(async()=>{'); end=js.index('function well()')
sample='''const P=[['BLUE / USDC','Uniswap v3',0.01,4.2,200000],['SQUIDGE / WETH','v2 pair',0.00042,-7.9,61000],['BLOT / USDC','Uniswap v3',0.31,1.3,24000]];
const chg=v=>`<span class="${v<0?'dn':'up'}">${v>0?'+':''}${v}%</span>`;
$('#heroPools').innerHTML=P.map(p=>`<div class="row"><span><b>${p[0]}</b><br><small class="mut">${p[1]}</small></span><span class="num" style="text-align:right">$${p[2]}<br><small>${chg(p[3])}</small></span></div>`).join('');
const t=P.map(p=>`<span><b>${p[0]}</b> <i class="num">$${p[2]}</i> ${chg(p[3])}</span>`).join('');$('#ticker').innerHTML=t.repeat(6);
$('#mkts').innerHTML=P.map(p=>`<tr><td>${p[0]}</td><td>${p[1]}</td><td class="num">$${p[2]}</td><td class="num">${chg(p[3])}</td><td class="num">${usd(p[4])}</td></tr>`).join('');
$('#check-btn').onclick=()=>{$('#ans').textContent=usd(Math.min(Math.max(0,+$('#val').value)*0.55,10000));$('#ansNote').textContent='Preview estimate for a sample pool with $200,000 liquidity. The address is not looked up here.'};
'''
js=sample+js[end:]
sim='''
let S;const init=()=>S={w:5000,pw:1000000,lent:0,pool:5000,coll:0,debt:0};
const price=()=>0.01*$('#px').value/100, f=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const rate=()=>{const u=S.pool?Math.min(S.debt/S.pool,1):0;return u<=.8?.02+.10*u/.8:.12+1.38*(u-.8)/.2};
const hf=()=>S.debt?S.coll*price()*.68/S.debt:Infinity;
function show(msg){const v=S.coll*price(),h=hf();
 $('#stats').innerHTML=[['BLUE price','$'+price().toFixed(4)],['Total supplied',f(S.pool)+' USDC'],['Borrow rate',(rate()*100).toFixed(2)+'% a year'],['Your collateral',f(S.coll)+' BLUE ('+usd(v)+')'],['Your debt',f(S.debt)+' USDC'],['Can borrow now',f(Math.max(0,Math.min(v*.55-S.debt,S.pool-S.debt,10000-S.debt)))+' USDC'],['Health',S.debt?h.toFixed(2)+(h<1?' · liquidatable':''):'—'],['You lent',f(S.lent)+' USDC'],['Wallet',f(S.w)+' USDC · '+f(S.pw)+' BLUE']].map(r=>`<div class="row"><span class="mut">${r[0]}</span><b class="num ${r[0]==='Health'&&h<1?'dn':''}">${r[1]}</b></div>`).join('');
 if(msg)$('#out').textContent=msg}
$('#do').onclick=()=>{const k=$('#act').value,n=+$('#amt').value,no=m=>show('Refused: '+m);if(!(n>0))return no('enter an amount');
 if(k==='post'){if(n>S.pw)return no('not enough BLUE');S.pw-=n;S.coll+=n}
 if(k==='borrow'){if(S.debt+n>S.pool)return no('not enough to borrow');if(S.debt+n>10000)return no('market cap: 10% of the pool');if(S.debt+n>S.coll*price()*.55+1e-9)return no('over the 55% limit');S.debt+=n;S.w+=n}
 if(k==='repay'){const r=Math.min(n,S.debt);if(r>S.w)return no('not enough USDC');S.debt-=r;S.w-=r}
 if(k==='take'){if(n>S.coll)return no('more than you posted');if(S.debt>(S.coll-n)*price()*.55+1e-9)return no('your loan needs that collateral');S.coll-=n;S.pw+=n}
 if(k==='lend'){if(n>S.w)return no('not enough USDC');S.w-=n;S.lent+=n;S.pool+=n}
 if(k==='unlend'){const r=Math.min(n,S.lent);if(S.pool-r<S.debt)return no('that money is borrowed right now');S.lent-=r;S.pool-=r;S.w+=r}
 show('Done.')};
$('#year').onclick=()=>{const i=S.debt*rate();if(S.pool)S.lent+=i*S.lent/S.pool;S.debt+=i;S.pool+=i;show('One year passed. Interest added: '+f(i)+' USDC.')};
$('#liq').onclick=()=>{if(hf()>=1)return show('Nothing to liquidate: health is 1.00 or higher.');let r=S.debt,s=r*1.08/price();if(s>=S.coll){s=S.coll;r=Math.min(r,s*price()/1.08)}S.coll-=s;S.debt-=r;let bad=0;if(S.coll<=1e-9&&S.debt>0){bad=S.debt;if(S.pool)S.lent-=bad*S.lent/S.pool;S.pool-=bad;S.debt=0}show('Liquidator repaid '+f(r)+' USDC and took '+f(s)+' BLUE.'+(bad?' Lenders lost '+f(bad)+' USDC.':''))};
$('#reset').onclick=()=>{init();$('#px').value=100;show('Start by posting collateral.')};
$('#px').oninput=()=>show();$('#act').onchange=()=>$('#amt').value={post:100000,borrow:500,repay:300,take:100000,lend:1000,unlend:1000}[$('#act').value];
init();show();'''+rd('anim.js')
common=rd('common.js').split("document.querySelectorAll('[data-header]')")[0]
out=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FILLS preview</title>
<meta name="claude:search" content="Preview of FILLS, a website for lending and borrowing against coins on Ink. It has a homepage and a simulated app with made-up coins, in an off-white and violet style.">
<style>{css}
section,[id]{{scroll-margin-top:80px}}
@media (prefers-reduced-motion:reduce){{*{{animation:none!important;transition:none!important}}}}</style></head><body id="top">
<div class="warn w" style="border-radius:0;max-width:none;text-align:center">Development preview. Prices and coins are made up, and nothing here is live on Ink.</div>{head}<main>{body}
<script>const CFG={{factory:''}};{common}{js}{sim}</script></body></html>'''
open('preview.html','w').write(out)
