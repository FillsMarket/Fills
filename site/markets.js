// read-only list of lending markets; uses CFG, ART, $, esc, short from the other scripts
const overview=async()=>{
const E=ethers,read=new E.JsonRpcProvider(CFG.rpc,CFG.chainId,{staticNetwork:true});
const row=t=>$('#rows').innerHTML=`<tr><td colspan="7">${t}</td></tr>`;
if(!E.isAddress(CFG.factory))return row('No markets yet.');
const link=(a,t)=>`<a href="${CFG.explorer}/address/${a}" target="_blank" rel="noopener"><u>${t}</u></a>`;
const token=async a=>{const c=new E.Contract(a,['function symbol() view returns (string)','function decimals() view returns (uint8)'],read);
  const[s,d]=await Promise.all([c.symbol().catch(()=>'???'),c.decimals()]);return{a,s:esc(String(s).slice(0,14)),d:Number(d)}};
try{
  const f=new E.Contract(CFG.factory,ART.Factory.abi,read),n=Number(await f.marketsLength()),out=[];
  const betas=[];
  for(const bf of CFG.betaFactories||[]){const b=new E.Contract(bf,ART.BetaFactory.abi,read),bn=Number(await b.marketsLength());for(let i=0;i<bn;i++)betas.push(await b.markets(i))}
  if(!n&&!betas.length)return row('No markets yet. <a href="/app"><u>Open the first one</u></a>.');
  const all=[];
  for(let i=n-1;i>=Math.max(0,n-30);i--)all.push([await f.markets(i),false]);
  betas.forEach(a=>all.push([a,true]));
  for(const[addr,beta]of all){
    const m=new E.Contract(addr,ART.Market.abi,read);
    const[c,l,tier,sa,ba,rate,ltv]=await Promise.all([m.collateralToken(),m.loanToken(),m.tier(),m.totalSupplyAssets(),m.totalBorrowAssets(),m.borrowRate(),m.ltv()]);
    const C=await token(c),L=await token(l),amt=v=>Number(E.formatUnits(v,L.d)).toLocaleString('en-US',{maximumFractionDigits:4})+' '+L.s;
    out.push(`<tr><td><b class="pair">${coinIcon(c,C.s)}${coinIcon(l,L.s)}<span>${C.s} → borrow ${L.s}</span></b>${beta?'<br><span class="pill">Beta · price posted by FILLS</span>':''}<br><small class="mono mut">${link(c,C.s+' '+short(c))} · ${link(l,L.s+' '+short(l))} · ${link(addr,'market '+short(addr))}</small></td><td>${['Meme','Standard','Major'][Number(tier)]}</td><td class="num">${Number(ltv)/100}%</td><td class="num">${amt(sa)}</td><td class="num">${amt(ba)}</td><td class="num">${amt(sa>ba?sa-ba:0n)}</td><td class="num">${(Number(rate)/1e16).toFixed(2)}%</td></tr>`);
  }
  $('#rows').innerHTML=out.join('');
}catch(e){row('Could not read Ink. Reload to try again.')}
};
overview();
// redraw the overview after a transaction reloads the cards above it
if($('#list'))new MutationObserver(overview).observe($('#list'),{childList:true});

// other Ink coins people ask about; they are listed for information, not as lending markets
(async()=>{
const list=[['HKT','HOOKIT','0xcf010ba185fd6ee6027b141e2c32614d673f8258','Its pools are on Uniswap v4, which FILLS cannot read yet.'],
 ['SENTRY','Sentry','0x33Fff28D963ecD1aF7BFcfFD271B688a137D46B8','Its main pool is on Calamari, which FILLS cannot read yet.'],
 ['QUOTRON','QUOTRONS','0xfe858a0Dd13DB45Cc11E89902B44e139865e2012','Its main pool is on Calamari, which FILLS cannot read yet.'],
 ['WIRED','WIRED','0xC7d264d906B488ef6660005af5450c979F58006c','Its main pool is on Uniswap v4, which FILLS cannot read yet.'],
 ['SIPHON','Siphons','0xecfef29306bfc7b8d4ce714a289a54f251e06338','Its main pool is on Uniswap v4, paired with HKT, which FILLS cannot read yet.'],
 ['PRIM','Primordia','0x7747667409567632a95a3b09f860966d0ed6b92e','Its main pool is on Uniswap v4, which FILLS cannot read yet.']];
let live=[];
const draw=p=>$('#coins').innerHTML=list.map(([s,n,a,why])=>`<div class="card"><div class="pair">${coinIcon(a,s)}<h3>$${s} <small class="mut">${n}</small></h3></div>
<div class="row"><span class="mut">Price</span><span class="num">${p[a.toLowerCase()]?usd(+p[a.toLowerCase()]):'—'}</span></div>
<div class="row"><span class="mut">Token</span><a class="mono" href="${CFG.explorer}/address/${a}" target="_blank" rel="noopener"><u>${short(a)}</u></a></div>
<p>${live.includes(a.toLowerCase())?'<b>Beta market open.</b> Price posted by FILLS. Lend or borrow at the top of this page.':'<b>No lending market yet.</b> '+why}</p></div>`).join('');
draw({});
if(window.ethers)try{
 const read=new ethers.JsonRpcProvider(CFG.rpc,CFG.chainId,{staticNetwork:true});
 for(const bf of CFG.betaFactories||[]){const b=new ethers.Contract(bf,ART.BetaFactory.abi,read);
 for(let i=0,n=Number(await b.marketsLength());i<n;i++)live.push((await new ethers.Contract(await b.markets(i),ART.BetaMarket.abi,read).collateralToken()).toLowerCase());}
 draw({});
}catch{}
const prices={},siphon='0xecfef29306bfc7b8d4ce714a289a54f251e06338';
try{const j=await(await fetch('https://api.geckoterminal.com/api/v2/networks/ink/tokens/multi/'+list.map(c=>c[2]).join(','))).json();
 for(const d of j.data)prices[d.attributes.address.toLowerCase()]=d.attributes.price_usd}catch{}
// these two have many near-empty pools with stray prices, so take the price of the deepest pool only
for(const coin of [siphon,'0x7747667409567632a95a3b09f860966d0ed6b92e']){
 delete prices[coin];
 try{const j=await(await fetch('https://api.dexscreener.com/latest/dex/tokens/'+coin)).json();
  const deep=j.pairs.filter(x=>x.baseToken.address.toLowerCase()===coin&&x.liquidity?.usd>10000).sort((a,b)=>b.liquidity.usd-a.liquidity.usd)[0];
  if(deep)prices[coin]=deep.priceUsd}catch{}
}
draw(prices);
})();
