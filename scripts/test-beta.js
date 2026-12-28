const assert=require('assert'),{ganache,ethers,art}=require('./chain');
let n=0;const ok=m=>console.log('  ✓',++n,m);
const E=x=>ethers.parseEther(String(x));
(async()=>{
  const server=ganache.server({logging:{quiet:true},chain:{hardfork:'shanghai'}});await server.listen(8547,'127.0.0.1');
  process.env.RPC='http://127.0.0.1:8547';const {read,price}=require('../bot/bot');
  const p=new ethers.JsonRpcProvider(process.env.RPC,undefined,{cacheTimeout:-1});
  const s=await Promise.all([0,1,2,3].map(i=>p.getSigner(i)));const[lender,bob,liq,bot]=s;
  for(const g of s){const send=g.sendTransaction.bind(g);g.sendTransaction=async t=>send({...t,gasLimit:(await g.estimateGas(t))*13n/10n});}
  const tx=async q=>(await (await q).wait());
  const fails=async(q,why)=>{try{await tx(q)}catch{return}assert.fail('expected revert: '+why)};
  const warp=async t=>{await p.send('evm_increaseTime',[t]);await p.send('evm_mine',[])};
  const dep=async(name,...a)=>{const c=await new ethers.ContractFactory(art[name].abi,art[name].bytecode,s[0]).deploy(...a);await c.waitForDeployment();return c};
  const weth=await dep('MockERC20','WETH',18),coins=[];
  for(const c of['HKT','SENTRY','QUOTRON','WIRED'])coins.push(await dep('MockERC20',c,18));
  const bf=await dep('BetaFactory',bot.address,weth.target,coins.map(c=>c.target),E(0.3));
  assert.equal(await bf.marketsLength(),4n);
  const oracle=new ethers.Contract(await bf.oracle(),art.PostedPriceOracle.abi,bot);
  const m=new ethers.Contract(await bf.markets(0),art.BetaMarket.abi,lender),hkt=coins[0];
  assert.equal(await m.borrowCap(),E(0.3));assert.equal(await m.collateralToken(),hkt.target);assert.equal(await m.loanToken(),weth.target);ok('one deployment creates four capped markets');

  await tx(weth.mint(lender.address,E(10)));await tx(weth.mint(liq.address,E(10)));await tx(hkt.mint(bob.address,E(1000000)));
  for(const w of[lender,bob,liq])await tx(weth.connect(w).approve(m.target,ethers.MaxUint256));
  await tx(hkt.connect(bob).approve(m.target,ethers.MaxUint256));
  await tx(m.supply(E(2)));await tx(m.connect(bob).supplyCollateral(E(1000000)));
  await fails(m.connect(bob).borrow(E(0.01)),'no price yet');ok('no borrowing before the bot posts');

  const P=E(0.000002); // 1,000,000 coins = 2 ETH
  await fails(oracle.connect(bob).post(hkt.target,P,P),'only bot');
  await tx(oracle.post(hkt.target,P,P));await fails(oracle.post(hkt.target,P,P),'too soon');ok('only the bot posts, at most once per 5 minutes');
  await fails(m.connect(bob).borrow(E(0.31)),'cap');await tx(m.connect(bob).borrow(E(0.3)));await fails(m.connect(bob).borrow(E(0.001)),'cap');ok('borrow cap holds at 0.3 WETH (LTV would allow 0.6)');

  await warp(301);await tx(oracle.post(hkt.target,P*10n,P*10n));
  let q=await oracle.quote(hkt.target,hkt.target,E(1));assert.equal(q[1],P*11n/10n);assert.equal(q[0],P*11n/10n);ok('a 10x jump moves the price only 10%');
  await warp(301);await tx(oracle.post(hkt.target,P/10n,P/10n));
  q=await oracle.quote(hkt.target,hkt.target,E(1));assert.equal(q[0],P/10n);assert.equal(q[1],P*11n/10n*9n/10n);ok('a crash stops borrowing at once, liquidation price falls 10% per post');
  await fails(m.connect(liq).liquidate(bob.address,E(1)),'still healthy at clamped price');
  await warp(1300);
  await fails(m.connect(bob).withdrawCollateral(1n),'stale');await fails(m.connect(liq).liquidate(bob.address,E(1)),'stale');
  await tx(m.connect(bob).repay(E(0.1)));ok('stale price blocks risk actions, repaying still works');

  for(let i=0;i<20;i++){await warp(301);await tx(oracle.post(hkt.target,P/10n,P/10n));if((await oracle.prices(hkt.target)).fair===P/10n)break;}
  await tx(m.connect(liq).liquidate(bob.address,E(1)));assert(await m.debtOf(bob.address)<E(0.2));ok('sustained fall leads to liquidation');

  // bot price math against a mock pool manager
  const pm=await dep('MockPoolManager'),id=ethers.id('pool'),c={manager:pm.target,id};
  const sq=2n**96n;
  await tx(pm.swap(id,sq,100000));await p.send('evm_mine',[{blocks:2500}]);
  let r=await read(c);assert.equal(r.trades,0);assert.equal(r.twap,price(100000));ok('quiet pool: average is the last traded price');
  await tx(pm.swap(id,sq,110000));await p.send('evm_mine',[{blocks:899}]);
  r=await read(c);assert.equal(r.trades,1);
  const tick=-Math.log(Number(r.twap)/1e18)/Math.log(1.0001);assert(Math.abs(tick-105000)<30,'tick '+tick);ok('half the window at a new price gives the midpoint');
  await tx(pm.swap(id,sq,200000));r=await read(c);
  assert(-Math.log(Number(r.twap)/1e18)/Math.log(1.0001)<105100);ok('a one-block spike barely moves the average');
  await server.close();console.log('all beta tests passed');
})().catch(e=>{console.error(e);process.exit(1)});
