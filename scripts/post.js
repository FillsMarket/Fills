// test helper: post a price for each coin as the local bot wallet
const{ethers,art}=require('./chain');
(async()=>{
  const p=new ethers.JsonRpcProvider('http://127.0.0.1:8546',undefined,{cacheTimeout:-1}),[oracle,...coins]=process.argv.slice(2);
  const o=new ethers.Contract(oracle,art.PostedPriceOracle.abi,await p.getSigner(2));
  for(const c of coins)await (await o.post(c,2000000000000n,2000000000000n)).wait();
})();
