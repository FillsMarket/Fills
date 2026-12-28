// local test chain with mock tokens and pools, used by e2e.py
const {ganache,ethers,setup}=require('./chain');
(async()=>{
  const server=ganache.server({logging:{quiet:true},chain:{chainId:57073,hardfork:'shanghai'}});
  await server.listen(8546,'127.0.0.1');
  const x=await setup(new ethers.JsonRpcProvider('http://127.0.0.1:8546',undefined,{cacheTimeout:-1}));
  const me=x.s[0].address;
  await (await x.usd.mint(me,10000n*10n**6n)).wait();
  await (await x.meme.mint(me,10n**6n*10n**18n)).wait();
  const coins=[];
  for(const n of ['HKT','SENTRY','QUOTRON','WIRED']){const c=await x.dep('MockERC20',n,18);await (await c.mint(me,10n**7n*10n**18n)).wait();coins.push(c.target)}
  await (await x.weth.mint(me,100n*10n**18n)).wait();
  console.log(JSON.stringify({coins,bot:x.s[2].address,usd:x.usd.target,weth:x.weth.target,meme:x.meme.target,v3f:x.v3f.target,v2f:x.v2f.target}));
})();
