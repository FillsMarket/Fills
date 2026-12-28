const GT='https://api.geckoterminal.com/api/v2/networks/ink';
const chg=v=>`<span class="${v<0?'dn':'up'}">${v>0?'+':''}${Number(v||0).toFixed(2)}%</span>`;
if(/^0x[0-9a-fA-F]{40}$/.test(CFG.factory)){
  $('#status').textContent='Live on Ink · chain 57073';$('#status').classList.add('live');
}
(async()=>{
  try{
    const r=await fetch(GT+'/pools?include=dex&page=1');if(!r.ok)throw 0;
    const j=await r.json();
    const dex=Object.fromEntries((j.included||[]).map(d=>[d.id,d.attributes.name]));
    const rows=j.data.slice(0,12).map(p=>{const a=p.attributes;return{name:esc(a.name),dex:esc(dex[p.relationships?.dex?.data?.id]||''),price:usd(+a.base_token_price_usd),d:+a.price_change_percentage?.h24,liq:usd(+a.reserve_in_usd)}});
    $('#heroPools').innerHTML=rows.slice(0,3).map(p=>`<div class="row"><span><b>${p.name}</b><br><small class="mut">${p.dex}</small></span><span class="num" style="text-align:right">${p.price}<br><small>${chg(p.d)}</small></span></div>`).join('');
    const t=rows.map(p=>`<span><b>${p.name}</b> <i class="num">${p.price}</i> ${chg(p.d)}</span>`).join('');$('#ticker').innerHTML=t+t;
    $('#mkts').innerHTML=rows.map(p=>`<tr><td>${p.name}</td><td>${p.dex}</td><td class="num">${p.price}</td><td class="num">${chg(p.d)}</td><td class="num">${p.liq}</td></tr>`).join('');
  }catch{
    $('#heroPools').innerHTML='<div class="row mut">Live pool data is unavailable right now.</div>';
    $('#mkts').innerHTML='<tr><td colspan="5" class="mut">Live pool data is unavailable right now.</td></tr>';
  }
})();
// coins with a Beta market have no readable pool, so ask the market itself
async function betaCheck(a,v,say){
  const read=new ethers.JsonRpcProvider(CFG.rpc,CFG.chainId,{staticNetwork:true}),f0=bf=>new ethers.Contract(bf,ART.BetaFactory.abi,read);
  for(const bf of CFG.betaFactories||[])for(let f=f0(bf),i=0,n=Number(await f.marketsLength());i<n;i++){
    const m=new ethers.Contract(await f.markets(i),ART.BetaMarket.abi,read);
    if((await m.collateralToken()).toLowerCase()!==a)continue;
    const[ltv,cap]=await Promise.all([m.ltv(),m.borrowCap()]);
    let eth=0;try{eth=+(await(await fetch(`${GT}/tokens/${CFG.tokens.WETH.address}`)).json()).data.attributes.price_usd}catch{}
    const limit=v*Number(ltv)/10000,assumed=10; // WETH, an assumption for the estimate, not the market's balance
    say(usd(eth?Math.min(limit,assumed*eth):limit),`${Number(ltv)/100}% of your coin's value, paid in WETH. Beta market, price posted by FILLS.`);
    $('#ansSmall').textContent=`Estimate only, assuming ${assumed} WETH is available. You can only borrow WETH that has really been lent, and this market lends at most ${ethers.formatEther(cap)} WETH in total.`;
    return true;
  }
  return false;
}
$('#check-btn').onclick=async()=>{
  const a=$('#tok').value.trim().toLowerCase(),v=Math.max(0,+$('#val').value),say=(x,n)=>{$('#ans').textContent=x;$('#ansNote').textContent=n;$('#ansSmall').textContent=''};
  if(!/^0x[0-9a-f]{40}$/.test(a))return say('$—','Enter a token address (0x followed by 40 characters).');
  say('…','Looking up pools');
  try{
    if(await betaCheck(a,v,say))return;
  }catch{return say('$—','Could not read the FILLS market from Ink. Try again shortly.')}
  try{
    const r=await fetch(`${GT}/tokens/${a}/pools`);if(!r.ok)throw 0;
    const quotes=Object.values(CFG.tokens).map(t=>t.address);
    const ok=(await r.json()).data.filter(p=>{
      const ids=[p.relationships.base_token.data.id,p.relationships.quote_token.data.id].map(i=>i.split('_')[1].toLowerCase());
      return ids.includes(a)&&ids.some(i=>i!==a&&quotes.includes(i))&&/uniswap.*v[23]|uniswap_v[23]/i.test(p.relationships.dex.data.id)&&!/v4/i.test(p.relationships.dex.data.id);
    }).sort((x,y)=>y.attributes.reserve_in_usd-x.attributes.reserve_in_usd);
    if(!ok.length)return say('$0','No supported pool against USDC, USDT0 or WETH was found for this token.');
    const liq=+ok[0].attributes.reserve_in_usd,side=liq/2; // estimate: half the pool is the quote side
    const name=ok[0].attributes.name;
    if(side<10000)return say('$0',`Best pool (${name}) is too thin: about ${usd(side)} on the quote side, about $10,000 needed.`);
    const std=side>=50000;
    say(usd(Math.min(v*(std?0.55:0.3),side*0.1)),`Estimate on the ${std?'Standard':'Meme'} tier from ${name} (${usd(liq)} liquidity), assuming half is the quote asset. The contract checks the real balance.`);
  }catch{say('$—','Pool data is unavailable right now. Try again shortly.')}
};
function well(){
  const m=+$('#move').value,c=1000*(1+m/100),h=c*0.45/300;
  const level=Math.min(170,c/2000*170),line=300/0.45/2000*170;
  $('#well').innerHTML=`<rect x="10" y="10" width="400" height="170" rx="16" fill="#f6f5f2"/>
  <path d="M10 ${180-level} q50 -9 100 0 t100 0 t100 0 t100 0 V180 H10Z" fill="${h<1?'#c93b4b':'#6d43f5'}" opacity=".8"/>
  <line x1="10" x2="410" y1="${180-line}" y2="${180-line}" stroke="#141219" stroke-width="1.5" stroke-dasharray="6 5"/>
  <text x="18" y="${174-line}" font-size="11" font-family="monospace">liquidation line</text>`;
  $('#mv').textContent=(m>0?'+':'')+m+'%';$('#cv').textContent=usd(c);$('#bl').textContent=usd(c*0.3);
  $('#hf').textContent=h<1?h.toFixed(2)+' · liquidatable':h.toFixed(2);$('#hf').className='num '+(h<1?'dn':'up');
}
$('#move').oninput=well;well();
