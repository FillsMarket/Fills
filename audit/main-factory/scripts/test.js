const assert=require('assert'),{ethers,art,setup,local}=require('./chain');
let n=0; const ok=m=>console.log('  ✓',++n,m);
const U=x=>ethers.parseUnits(String(x),6), E=x=>ethers.parseEther(String(x));
const tx=async p=>(await (await p).wait());
const fails=async(p,why)=>{ try{await tx(p);}catch(e){ return; } assert.fail('expected revert: '+why); };
const near=(a,b,tol=0.005)=>assert(Math.abs(Number(a)/Number(b)-1)<tol,`${a} !~ ${b}`);
(async()=>{
  const p=local(); const x=await setup(p); const {s,usd,meme,factory,o3,o2,pool,setPrice,dep,v2f,weth}=x;
  const [lender,bob,liq]=[s[0],s[1],s[2]];
  const warp=async t=>{await p.send('evm_increaseTime',[t]);await p.send('evm_mine',[]);};

  assert.equal(await o3.sqrtRatioAtTick(0),1n<<96n);
  assert.equal(await o3.sqrtRatioAtTick(-887272),4295128739n);
  assert.equal(await o3.sqrtRatioAtTick(887272),1461446703485210103287273052203988822378723970342n); ok('tick math matches Uniswap bounds');

  await tx(factory.createMarket(meme.target,usd.target,o3.target,pool.target,0));
  const m=new ethers.Contract(await factory.markets(0),art.Market.abi,lender);
  await fails(factory.createMarket(meme.target,usd.target,o3.target,pool.target,0),'duplicate');
  await fails(factory.createMarket(meme.target,usd.target,o3.target,pool.target,2),'major tier needs depth');
  await fails(factory.createMarket(meme.target,usd.target,lender.address,pool.target,0),'unknown oracle'); ok('market creation and its guards');

  for(const [w,a] of [[lender,U(50000)],[bob,U(1000)],[liq,U(50000)]]) await tx(usd.mint(w.address,a));
  await tx(meme.mint(bob.address,E(1_000_000)));
  for(const w of [lender,bob,liq]) await tx(usd.connect(w).approve(m.target,ethers.MaxUint256));
  await tx(meme.connect(bob).approve(m.target,ethers.MaxUint256));

  await tx(m.supply(U(50000)));
  await tx(m.connect(bob).supplyCollateral(E(1_000_000))); // worth ~$10,000
  await fails(m.connect(bob).borrow(U(3100)),'above 30% LTV');
  await tx(m.connect(bob).borrow(U(2900))); ok('lend, post memecoin, borrow up to LTV only');

  await setPrice(1.0,0.01); // 100x one-block pump
  await fails(m.connect(bob).borrow(U(1000)),'spot pump ignored'); ok('pumping spot price does not raise borrowing power');
  await setPrice(0.0001,0.01); // spot wick down
  await fails(m.connect(liq).liquidate(bob.address,U(100)),'healthy at TWAP'); ok('spot wick cannot liquidate');
  await setPrice(0.01);
  await fails(m.connect(bob).withdrawCollateral(E(500_000)),'would be unhealthy');
  await fails(m.withdraw(ethers.MaxUint256),'liquidity borrowed'); ok('collateral and lender liquidity are protected');

  await warp(365*86400);
  assert((await m.debtOf(bob.address))>U(2900)); near(await m.debtOf(bob.address),U(2900*(1+0.02+0.10*0.058/0.8))); ok('interest accrues at the utilisation rate');

  await setPrice(0.006);
  const debt=await m.debtOf(bob.address);
  await tx(m.connect(liq).liquidate(bob.address,U(1000)));
  near(await meme.balanceOf(liq.address),E(1000*1.12/0.006),0.01);
  assert((await m.debtOf(bob.address))<debt); ok('liquidation seizes debt + 12% bonus');

  await setPrice(0.0005); // crash: collateral no longer covers debt
  const before=await m.totalSupplyAssets();
  await tx(m.connect(liq).liquidate(bob.address,ethers.MaxUint256));
  assert.equal(await m.debtOf(bob.address),0n); assert.equal(await m.collateralOf(bob.address),0n);
  assert((await m.totalSupplyAssets())<before); ok('bad debt is socialised inside this market only');
  await tx(m.withdraw(ethers.MaxUint256)); ok('lender can exit with what remains');

  // depth cap: 10% of the $200k in the pool
  await setPrice(0.01); await tx(usd.mint(lender.address,U(100000))); await tx(m.supply(U(100000)));
  await tx(meme.mint(bob.address,E(20_000_000))); await tx(m.connect(bob).supplyCollateral(E(20_000_000)));
  const depth=await usd.balanceOf(pool.target);
  await fails(m.connect(bob).borrow(depth/10n+U(1)),'cap');
  await tx(m.connect(bob).borrow(depth/10n-U(100))); ok('total debt capped at 10% of pool depth');
  await tx(m.connect(bob).repay(ethers.MaxUint256)).catch(async()=>{await tx(usd.mint(bob.address,U(1000)));await tx(m.connect(bob).repay(ethers.MaxUint256));});
  assert.equal(await m.debtOf(bob.address),0n); ok('full repay clears the debt');

  await tx(meme.setFee(100)); await tx(meme.mint(bob.address,E(10)));
  await fails(m.connect(bob).supplyCollateral(E(10)),'tax token'); await tx(meme.setFee(0)); ok('fee-on-transfer tokens rejected');

  // v2 pair oracle, borrowing the memecoin itself against USDT0
  const pair=await dep('MockV2Pair',meme.target,usd.target);
  await tx(v2f.set(meme.target,usd.target,pair.target));
  const t0=BigInt(await pair.token0())===BigInt(meme.target);
  const sync=async(memeR,usdR)=>tx(pair.sync(t0?memeR:usdR,t0?usdR:memeR));
  await sync(E(10_000_000),U(100_000)); await tx(usd.mint(pair.target,U(100_000)));
  await tx(factory.createMarket(usd.target,meme.target,o2.target,pair.target,0));
  const r=new ethers.Contract(await factory.markets(1),art.Market.abi,lender);
  await tx(meme.mint(lender.address,E(1_000_000))); await tx(meme.approve(r.target,ethers.MaxUint256)); await tx(r.supply(E(1_000_000)));
  await tx(usd.mint(bob.address,U(1000))); await tx(usd.connect(bob).approve(r.target,ethers.MaxUint256));
  await tx(r.connect(bob).supplyCollateral(U(1000)));
  await fails(r.connect(bob).borrow(E(100)),'oracle warming up'); ok('v2 oracle refuses to price before 30 min of history');
  await warp(31*60);
  await tx(r.connect(bob).borrow(E(25_000))); // $250 on $1000
  await fails(r.connect(bob).borrow(E(10_000)),'over LTV'); ok('v2 market: borrow a memecoin against USDT0');
  await sync(E(20_000_000),U(50_000)); // MEME dumps: borrower safety uses the higher price
  await fails(r.connect(bob).borrow(E(10_000)),'min(twap,spot) collateral value'); ok('v2 spot move cannot inflate borrowing');
  await warp(7*3600);
  await fails(r.connect(liq).liquidate.staticCall(bob.address,1n),'stale');
  await tx(meme.connect(bob).approve(r.target,ethers.MaxUint256));
  await tx(meme.mint(bob.address,E(1000))); await tx(r.connect(bob).repay(ethers.MaxUint256)); ok('stale oracle: repay still works');
  console.log(`\nAll ${n} checks passed.`); process.exit(0);
})().catch(e=>{console.error(e.shortMessage||e.message);process.exit(1)});
