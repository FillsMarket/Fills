const log=t=>$('#log').textContent+=t+'\n';
$('#go').onclick=async()=>{
  $('#go').disabled=true;$('#log').textContent='';
  try{
    if(!window.ethereum)throw new Error('No browser wallet found.');
    await ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x'+CFG.chainId.toString(16)}]}).catch(()=>{throw new Error('Add Ink (chain 57073) to your wallet and switch to it.')});
    const bp=new ethers.BrowserProvider(ethereum);await bp.send('eth_requestAccounts',[]);const s=await bp.getSigner();
    if(Number((await bp.getNetwork()).chainId)!==CFG.chainId)throw new Error('Wallet is not on Ink.');
    if(!CFG.tokens.USDC)throw new Error('This page loaded old settings without USDC. Do a hard refresh and try again.');
    log('Loan assets: '+Object.keys(CFG.tokens).join(', '));
    const v2=[CFG.uniV2Factory],inky=$('#inky').value.trim();
    if(inky){
      const f=await new ethers.Contract(inky,['function factory() view returns (address)'],bp).factory();
      log('Pair reports factory '+f+'. Check it matches InkySwap on the explorer.');
      if(f.toLowerCase()!==CFG.uniV2Factory)v2.push(f);
    }
    for(const a of [CFG.uniV3Factory,...v2,...Object.values(CFG.tokens).map(t=>t.address)])
      if(await bp.getCode(a)==='0x')throw new Error('No contract at '+a+'. Stopping.');
    const dep=async(n,args)=>{log('Deploying '+n+'…');const c=await new ethers.ContractFactory(ART[n].abi,ART[n].bytecode,s).deploy(...args);await c.waitForDeployment();log('  '+c.target);return c.target};
    const oracles=[await dep('UniV3TwapOracle',[CFG.uniV3Factory])];
    for(const f of v2)oracles.push(await dep('UniV2TwapOracle',[f]));
    const factory=await dep('Factory',[oracles,Object.values(CFG.tokens).map(t=>t.address),Object.entries(CFG.tokens).map(([n,t])=>ethers.parseUnits($(n==='WETH'?'#dW':'#dU').value,t.decimals))]);
    log('\nDone. Open config.js and set:\n  factory: "'+factory+'"');
  }catch(e){log('Error: '+(e.reason||e.shortMessage||e.message))}
  $('#go').disabled=false;
};
