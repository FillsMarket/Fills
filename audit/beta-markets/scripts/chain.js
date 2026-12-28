const ganache=require('ganache'),{ethers}=require('ethers');
const art=require('../artifacts.json');
async function setup(provider){
  const s=await Promise.all([0,1,2].map(i=>provider.getSigner(i)));
  // add gas headroom: interest accrual can cost more in the mined block than in the estimate
  for(const g of s){const send=g.sendTransaction.bind(g);g.sendTransaction=async t=>send({...t,gasLimit:(await g.estimateGas(t))*13n/10n});}
  const dep=async(n,...a)=>{const c=await new ethers.ContractFactory(art[n].abi,art[n].bytecode,s[0]).deploy(...a);await c.waitForDeployment();return c;};
  const usd=await dep('MockERC20','USDT0',6), weth=await dep('MockERC20','WETH',18), meme=await dep('MockERC20','MEME',18);
  const v3f=await dep('MockV3Factory'), v2f=await dep('MockV2Factory');
  const o3=await dep('UniV3TwapOracle',v3f.target), o2=await dep('UniV2TwapOracle',v2f.target);
  const factory=await dep('Factory',[o3.target,o2.target],[usd.target,weth.target],[10000n*10n**6n,5n*10n**18n]);
  const pool=await dep('MockV3Pool',meme.target,usd.target);
  await (await v3f.set(meme.target,usd.target,pool.target)).wait();
  // price in USDT0 per MEME
  const setPrice=async(spot,twap=spot)=>{
    const t0=BigInt(await pool.token0())===BigInt(meme.target);
    const tick=p=>{const raw=t0?p*1e-12:1e12/p;return Math.round(Math.log(raw)/Math.log(1.0001));};
    await (await pool.set(await o3.sqrtRatioAtTick(tick(spot)),tick(twap))).wait();
  };
  await setPrice(0.01);
  await (await usd.mint(pool.target,200000n*10n**6n)).wait();
  return {s,dep,usd,weth,meme,v3f,v2f,o3,o2,factory,pool,setPrice};
}
function local(){ return new ethers.BrowserProvider(ganache.provider({logging:{quiet:true},chain:{hardfork:'shanghai'}}),undefined,{cacheTimeout:-1}); }
module.exports={ganache,ethers,art,setup,local};
