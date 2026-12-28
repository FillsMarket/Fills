const solc=require('solc'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const sources={};
for(const f of ['Oracles.sol','Market.sol','Factory.sol','Beta.sol','mocks/Mocks.sol'])
  sources['contracts/'+f]={content:fs.readFileSync(path.join(root,'contracts',f),'utf8')};
const out=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources,settings:{
  optimizer:{enabled:true,runs:200},evmVersion:'paris',
  outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}}),
  {import:p=>({contents:fs.readFileSync(path.join(root,'..','node_modules',p),'utf8')})}));
for(const e of out.errors||[]) console.log(e.formattedMessage);
if((out.errors||[]).some(e=>e.severity==='error')) process.exit(1);
const art={};
for(const f in out.contracts) for(const n in out.contracts[f]){
  const c=out.contracts[f][n]; if(!c.evm.bytecode.object) continue;
  art[n]={abi:c.abi,bytecode:'0x'+c.evm.bytecode.object};
  console.log(n.padEnd(18),c.evm.deployedBytecode.object.length/2,'bytes');
}
fs.writeFileSync(path.join(root,'artifacts.json'),JSON.stringify(art));
