const log=t=>$('#log').textContent+=t+'\n';
// HKT, SENTRY, QUOTRON, WIRED; must match the list in bot/bot.js
const COINS=CFG.betaCoins||['0xcf010ba185fd6ee6027b141e2c32614d673f8258','0x33Fff28D963ecD1aF7BFcfFD271B688a137D46B8','0xfe858a0Dd13DB45Cc11E89902B44e139865e2012','0xC7d264d906B488ef6660005af5450c979F58006c'];
$('#go').onclick=async()=>{
  $('#go').disabled=true;$('#log').textContent='';
  try{
    const bot=$('#bot').value.trim();
    if(!ethers.isAddress(bot))throw new Error('Enter the bot wallet address.');
    if(!window.ethereum)throw new Error('No browser wallet found.');
    await ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x'+CFG.chainId.toString(16)}]}).catch(()=>{throw new Error('Add Ink (chain 57073) to your wallet and switch to it.')});
    const bp=new ethers.BrowserProvider(ethereum);await bp.send('eth_requestAccounts',[]);const s=await bp.getSigner();
    if(Number((await bp.getNetwork()).chainId)!==CFG.chainId)throw new Error('Wallet is not on Ink.');
    if((await s.getAddress()).toLowerCase()===bot.toLowerCase())throw new Error('Use a separate wallet for the bot, not the one you are deploying from.');
    for(const a of [CFG.tokens.WETH.address,...COINS])if(await bp.getCode(a)==='0x')throw new Error('No contract at '+a+'. Stopping.');
    log('Creating the price contract and four markets…');
    const c=await new ethers.ContractFactory(ART.BetaFactory.abi,ART.BetaFactory.bytecode,s).deploy(bot,CFG.tokens.WETH.address,COINS,ethers.parseEther($('#cap').value));
    await c.waitForDeployment();
    log('\nDone. Send these two lines to add the markets to the site:\n\nIn config.js set:\n  betaFactory: "'+c.target+'"\n\nFor the bot set:\n  ORACLE='+await c.oracle());
  }catch(e){log('Error: '+(e.reason||e.shortMessage||e.message))}
  $('#go').disabled=false;
};
