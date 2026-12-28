const E=ethers;
$('#cQuote').innerHTML=Object.keys(CFG.tokens).map(n=>`<option>${n}</option>`).join('');
const ERC=['function symbol() view returns (string)','function decimals() view returns (uint8)','function balanceOf(address) view returns (uint256)','function allowance(address,address) view returns (uint256)','function approve(address,uint256)'];
let read=new E.JsonRpcProvider(CFG.rpc,CFG.chainId,{staticNetwork:true}),signer=null,me=null,factory;
const say=t=>$('#msg').textContent=t;
const errText=e=>e?.reason||e?.shortMessage||e?.message||String(e);
async function send(contract,fn,args){
  // dry run on the public RPC first: it returns the contract's own reason for a refusal
  await contract.connect(read)[fn].staticCall(...args,{from:me});
  const c=contract.connect(signer),gas=await c[fn].estimateGas(...args);
  say('Confirm in your wallet…');const tx=await c[fn](...args,{gasLimit:gas*13n/10n});
  say('Waiting for '+tx.hash);await tx.wait();say('Done: '+tx.hash);
}
async function connect(){
  if(!window.ethereum)return say('No browser wallet found. Install one, then reload.');
  const hex='0x'+CFG.chainId.toString(16);
  try{await ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]})}
  catch(e){if(e.code!==4902&&e.data?.originalError?.code!==4902)throw e;
    await ethereum.request({method:'wallet_addEthereumChain',params:[{chainId:hex,chainName:'Ink',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:[CFG.rpc],blockExplorerUrls:[CFG.explorer]}]})}
  const bp=new E.BrowserProvider(ethereum);await bp.send('eth_requestAccounts',[]);signer=await bp.getSigner();me=await signer.getAddress();
  if(Number((await bp.getNetwork()).chainId)!==CFG.chainId){signer=me=null;return say('Switch your wallet to Ink, then connect again.')}
  $('#connect').textContent=short(me);await load();
}
const meta={};
async function info(a){
  if(!meta[a]){const t=new E.Contract(a,ERC,read);const[s,d]=await Promise.all([t.symbol().catch(()=>'???'),t.decimals()]);meta[a]={a,s:String(s).slice(0,14),d:Number(d),t};}
  return meta[a];
}
const fmt=(v,t)=>Number(E.formatUnits(v,t.d)).toLocaleString('en-US',{maximumFractionDigits:6});
const link=a=>`<a class="mono mut" href="${CFG.explorer}/address/${a}" target="_blank" rel="noopener"><u>${short(a)}</u></a>`;
const TIER=['Meme','Standard','Major'];
async function card(addr,beta){
  const m=new E.Contract(addr,(beta?ART.BetaMarket:ART.Market).abi,read);
  const[c,l,tier,sa,ba,rate,pool,oracle,lltv,ltv]=await Promise.all([m.collateralToken(),m.loanToken(),m.tier(),m.totalSupplyAssets(),m.totalBorrowAssets(),m.borrowRate(),m.pool(),m.oracle(),m.lltv(),m.ltv()]);
  const C=await info(c),L=await info(l);
  let pos='';
  if(me){
    const[sup,coll,debt,wc,wl]=await Promise.all([m.supplyOf(me),m.collateralOf(me),m.debtOf(me),C.t.balanceOf(me),L.t.balanceOf(me)]);
    let health='—';
    if(debt>0n)try{const o=new E.Contract(oracle,ART.UniV3TwapOracle.abi,read);const q=await o.quote(pool,c,coll);health=(Number(q[1]*lltv/10000n*1000n/debt)/1000).toFixed(2)}catch{health='price not ready'}
    pos=`<div class="row"><span>You lent</span><span class="num">${fmt(sup,L)} ${esc(L.s)}</span></div><div class="row"><span>Your collateral</span><span class="num">${fmt(coll,C)} ${esc(C.s)}</span></div>
    <div class="row"><span>Your debt</span><span class="num">${fmt(debt,L)} ${esc(L.s)}</span></div><div class="row"><span>Health</span><b class="num">${health}</b></div>
    <div class="row"><span class="mut">Wallet</span><span class="num mut">${fmt(wc,C)} ${esc(C.s)} · ${fmt(wl,L)} ${esc(L.s)}</span></div>
    <label>Action</label><select class="act"><option value="supply">Lend ${esc(L.s)}</option><option value="withdraw">Withdraw everything I lent</option><option value="supplyCollateral">Post ${esc(C.s)} collateral</option><option value="withdrawCollateral">Take back collateral</option><option value="borrow">Borrow ${esc(L.s)}</option><option value="repay">Repay (amount)</option><option value="repayAll">Repay all</option><option value="liquidate">Liquidate a borrower</option></select>
    <input class="who" placeholder="Borrower address (liquidation only)" style="margin-top:8px" hidden><input class="amt" placeholder="Amount" inputmode="decimal" style="margin-top:8px">
    <div class="btns" style="margin-top:10px"><button class="btn dark sm go">Submit</button>${beta?'':'<button class="btn sm poke">Update price</button>'}</div>`;
  }
  const el=document.createElement('div');el.className='card';
  el.innerHTML=`<div class="row" style="border:0;padding-top:0"><h3 class="pair">${coinIcon(c,C.s)}${coinIcon(l,L.s)}<span>${esc(C.s)} → borrow ${esc(L.s)}</span></h3><span class="pill">${TIER[Number(tier)]} · ${Number(ltv)/100}%</span></div>
  ${beta?'<div class="row"><b class="pill">Beta · price posted by FILLS</b><span class="mut">Total borrowing capped at '+fmt(await m.borrowCap(),L)+' '+esc(L.s)+'</span></div>':''}
  <div class="row"><span class="mut">Collateral ${link(c)} · Loan ${link(l)}</span><span>${link(addr)}</span></div>
  <div class="row"><span>Supplied</span><span class="num">${fmt(sa,L)}</span></div><div class="row"><span>Borrowed</span><span class="num">${fmt(ba,L)}</span></div>
  <div class="row"><span>Borrow rate</span><span class="num">${(Number(rate)/1e16).toFixed(2)}% a year</span></div>${pos||'<div class="row mut">Connect a wallet to lend or borrow.</div>'}`;
  if(me){
    const act=el.querySelector('.act'),amt=el.querySelector('.amt'),who=el.querySelector('.who');
    act.onchange=()=>{who.hidden=act.value!=='liquidate';amt.hidden=['withdraw','repayAll'].includes(act.value)};
    const run=fn=>async e=>{e.target.disabled=true;try{await fn();await load()}catch(x){say(errText(x))}e.target.disabled=false};
    el.querySelector('.go').onclick=run(async()=>{
      const k=act.value,token=['supplyCollateral','withdrawCollateral'].includes(k)?C:L;
      let v=0n;if(!amt.hidden){v=E.parseUnits(amt.value.trim()||'0',token.d);if(v<=0n)throw new Error('Enter an amount')}
      let pull=['supply','supplyCollateral','repay','liquidate'].includes(k)?v:0n;
      if(k==='repayAll'){const d=await m.debtOf(me);if(d===0n)throw new Error('You have no debt');pull=d+d/1000n+1n}
      if(k==='liquidate'){if(!E.isAddress(who.value))throw new Error('Enter the borrower address')}
      if(pull>0n&&await token.t.allowance(me,addr)<pull){
        if(await token.t.allowance(me,addr)>0n)await send(token.t,'approve',[addr,0n]);
        await send(token.t,'approve',[addr,pull]); // exact amount, never unlimited
      }
      const args={withdraw:[E.MaxUint256],repayAll:[E.MaxUint256],liquidate:[who.value,v]}[k]||[v];
      await send(m,k==='repayAll'?'repay':k,args);
    });
    if(!beta)el.querySelector('.poke').onclick=run(()=>send(m,'accrue',[]));
  }
  return el;
}
let loading=0;
async function load(){
  const run=++loading,list=$('#list');
  if(!E.isAddress(CFG.factory)){list.innerHTML='<div class="card"><h3>Not live yet</h3><p>The contracts have not been deployed to Ink. Lending and borrowing open once they are.</p></div>';$('#create').disabled=true;return}
  factory=new E.Contract(CFG.factory,ART.Factory.abi,read);
  try{
    const n=Number(await factory.marketsLength()),cards=[];
    for(let i=n-1;i>=Math.max(0,n-30);i--)cards.push(await card(await factory.markets(i)));
    for(const bf of CFG.betaFactories||[]){
      const b=new E.Contract(bf,ART.BetaFactory.abi,read),bn=Number(await b.marketsLength());
      for(let i=0;i<bn;i++)cards.push(await card(await b.markets(i),true));
    }
    if(run!==loading)return;
    list.replaceChildren(...cards);if(!n)list.innerHTML='<div class="card"><p>No markets yet. Open the first one below.</p></div>';
    await sources();
  }catch(e){say('Could not read Ink: '+errText(e))}
}
let srcs=[];
async function sources(){
  if(srcs.length)return;
  for(let i=0;;i++){
    let a;try{a=await factory.oracles(i)}catch{break}
    const o=new E.Contract(a,ART.UniV3TwapOracle.abi,read),f=(await o.factory()).toLowerCase();
    if(f===CFG.uniV3Factory.toLowerCase())for(const[fee,n]of[[10000,'1%'],[3000,'0.3%'],[500,'0.05%'],[100,'0.01%']])srcs.push({a,f,fee,name:`Uniswap v3 · ${n} fee`});
    else srcs.push({a,f,name:(f===CFG.uniV2Factory.toLowerCase()?'Uniswap v2':'v2 pairs ('+short(f)+')')});
  }
  $('#cSrc').innerHTML=srcs.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');
}
let thinPool=null;
$('#create').onclick=async()=>{
  try{
    if(!signer)await connect();if(!signer)return;
    const t=$('#cToken').value.trim(),q=CFG.tokens[$('#cQuote').value].address,s=srcs[$('#cSrc').value];
    if(!E.isAddress(t))throw new Error('Enter the coin address');
    const dex=new E.Contract(s.f,s.fee?['function getPool(address,address,uint24) view returns (address)']:['function getPair(address,address) view returns (address)'],read);
    const pool=s.fee?await dex.getPool(t,q,s.fee):await dex.getPair(t,q);
    if(pool===E.ZeroAddress)throw new Error('No pool for this pair on that source. Try another source or fee.');
    if(s.fee){
      const p=new E.Contract(pool,['function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)','function increaseObservationCardinalityNext(uint16)'],read);
      const next=Number((await p.slot0())[4]);
      if(next<1800){thinPool={p,next};$('#grow').hidden=false;throw new Error(`This pool keeps only ${next} price points; 1800 are needed. Extend it (costs gas), wait 30 minutes of trading, then create.`)}
    }
    const[coll,loan]=$('#cDir').value==='coll'?[t,q]:[q,t];
    await send(factory,'createMarket',[coll,loan,s.a,pool,Number($('#cTier').value)]);await load();
  }catch(e){say(errText(e))}
};
$('#grow').onclick=async()=>{
  try{ // in steps so each transaction fits in a block
    while(thinPool.next<1800){const to=Math.min(1800,thinPool.next+450);await send(thinPool.p,'increaseObservationCardinalityNext',[to]);thinPool.next=to}
    $('#grow').hidden=true;say('Price history extended. Give it 30 minutes, then create the market.');
  }catch(e){say(errText(e))}
};
// messages stay on screen wherever you have scrolled
$('#msg').style.cssText='position:fixed;left:16px;right:16px;bottom:16px;z-index:60;pointer-events:none;box-shadow:0 8px 30px #0003';
new MutationObserver(()=>$('#msg').hidden=!$('#msg').textContent).observe($('#msg'),{childList:true});$('#msg').hidden=true;
// look for the pool before the wallet is involved
let checking=0;
async function check(auto){
  const n=++checking,t=$('#cToken').value.trim();$('#grow').hidden=true;
  if(!E.isAddress(t)||!srcs.length)return say('');
  try{
    const qn=$('#cQuote').value,q=CFG.tokens[qn].address;
    if(t.toLowerCase()===q.toLowerCase())return say('The coin and "Paired with" must be different.');
    say('Checking pools…');
    const[coll,loan]=$('#cDir').value==='coll'?[t,q]:[q,t];
    const side=(await factory.minDepth(loan))>0n?loan:coll,min=await factory.minDepth(side);
    if(min===0n)return say('One side must be USDC, USDT0 or WETH.');
    const need=min*[1n,5n,50n][Number($('#cTier').value)],S=await info(side),found=[];
    for(const i of auto?srcs.keys():[Number($('#cSrc').value)]){
      const s=srcs[i],dex=new E.Contract(s.f,s.fee?['function getPool(address,address,uint24) view returns (address)']:['function getPair(address,address) view returns (address)'],read);
      const pool=s.fee?await dex.getPool(t,q,s.fee):await dex.getPair(t,q);
      if(pool===E.ZeroAddress)continue;
      const p=s.fee?new E.Contract(pool,['function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)','function increaseObservationCardinalityNext(uint16)'],read):null;
      found.push({i,s,p,bal:await S.t.balanceOf(pool),next:p?Number((await p.slot0())[4]):1800});
    }
    if(n!==checking)return;
    if(!found.length)return say(`No supported Uniswap pool pairs this coin with ${qn}. Try another "Paired with" asset.`);
    found.sort((a,b)=>Number(b.bal>=need)-Number(a.bal>=need)||(a.bal<b.bal?1:-1));
    const b=found[0];$('#cSrc').value=b.i;
    if(b.bal<need)return say(`Pool too small for this tier: ${b.s.name} holds ${fmt(b.bal,S)} ${S.s}, and ${fmt(need,S)} is needed.`);
    if(b.next<1800){thinPool={p:b.p,next:b.next};$('#grow').hidden=false;return say(`Pool found (${b.s.name}), but its price history is too short. Press "Extend pool price history", wait 30 minutes, then press "Create market".`)}
    say(`Pool found: ${b.s.name}, holding ${fmt(b.bal,S)} ${S.s}. Press "Create market".`);
  }catch(e){if(n===checking)say('Could not check the pool: '+errText(e))}
}
$('#cToken').oninput=$('#cQuote').onchange=$('#cDir').onchange=$('#cTier').onchange=()=>check(true);
$('#cSrc').onchange=()=>check(false);
$('#connect').onclick=()=>connect().catch(e=>say(errText(e)));
window.ethereum?.on?.('accountsChanged',()=>location.reload());
window.ethereum?.on?.('chainChanged',()=>location.reload());
load();
