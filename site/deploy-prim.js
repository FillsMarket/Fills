const log=t=>$('#log').textContent+=t+'\n';
const COINS=['0x7747667409567632a95a3b09f860966d0ed6b92e'];
const BOT='0x67bffeff2e1981f2b4b4bb50d64eb8596b27de29', CAP='0.3';
$('#go').onclick=async()=>{
  $('#go').disabled=true;$('#log').textContent='';
  try{
    const bot=BOT;
    if(!window.ethereum)throw new Error('No browser wallet found.');
    await ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x'+CFG.chainId.toString(16)}]}).catch(()=>{throw new Error('Add Ink (chain 57073) to your wallet and switch to it.')});
    const bp=new ethers.BrowserProvider(ethereum);await bp.send('eth_requestAccounts',[]);const s=await bp.getSigner();
    if(Number((await bp.getNetwork()).chainId)!==CFG.chainId)throw new Error('Wallet is not on Ink.');
    if((await s.getAddress()).toLowerCase()===bot.toLowerCase())throw new Error('Use a separate wallet for the bot, not the one you are deploying from.');
    for(const a of [CFG.tokens.WETH.address,...COINS])if(await bp.getCode(a)==='0x')throw new Error('No contract at '+a+'. Stopping.');
    log('Creating the price contract and the PRIM market…');
    const c=await new ethers.ContractFactory(ART.BetaFactory.abi,ART.BetaFactory.bytecode,s).deploy(bot,CFG.tokens.WETH.address,COINS,ethers.parseEther(CAP));
    await c.waitForDeployment();
    log('\nDone. Send these two lines back:\n\nPRIM factory: '+c.target+'\nPRIM oracle: '+await c.oracle());
  }catch(e){log('Error: '+(e.reason||e.shortMessage||e.message))}
  $('#go').disabled=false;
};
