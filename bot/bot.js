// FILLS price bot. Every 5 minutes: read each pool's 30-minute average price and post it on-chain.
// Run:  DRY=1 node bot.js          prints prices, needs no key
//       node bot.js                posts them; needs PRIVATE_KEY and ORACLE (see README.md)
const { ethers } = require('ethers');

const RPC = process.env.RPC || 'https://rpc-gel.inkonchain.com';
const WINDOW = 1800;       // blocks; Ink makes one block a second
const LOOKBACK = 86400;    // how far back to look for the price at the start of the window
const EVERY = 5 * 60 + 10; // seconds between rounds (the contract requires at least 5 minutes)
const UNI = '0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32';
const CALAMARI = '0x6E4723A612831AfB9f5B2a5aE22723c37aAB9560';
// every pool here is ETH or WETH as currency0 and the coin as currency1
const COINS = process.env.COINS ? JSON.parse(process.env.COINS) : [
  { name: 'HKT', coin: '0xcf010ba185fd6ee6027b141e2c32614d673f8258', manager: UNI, id: '0xdc2f8c6d0a436fd2fb35c1003caf4acb25da7b58bd1475c7039917a30cb3ad59' },
  { name: 'SENTRY', coin: '0x33Fff28D963ecD1aF7BFcfFD271B688a137D46B8', manager: CALAMARI, id: '0x646984d72c4442f3c1e645020039bc2a8d7edb1e3683245b7b39c264ea8994af' },
  { name: 'QUOTRON', coin: '0xfe858a0Dd13DB45Cc11E89902B44e139865e2012', manager: CALAMARI, id: '0x2edb48a4d01bf1cccd40410c6ed38efdc955bc8d8e8e73c535b7236611df4a5a' },
  { name: 'WIRED', coin: '0xC7d264d906B488ef6660005af5450c979F58006c', manager: UNI, id: '0x63a8a790907aa6e9e956c843a671f4221fe9c39ad383bd5690909ddfe0094bce' },
  { name: 'PRIM', coin: '0x7747667409567632a95a3b09f860966d0ed6b92e', manager: UNI, id: '0x5aeb2741164519eb5bccdbfb40e401188cfb3692cdaaf36a064cf4f527dca4e3', oracle: '0x6C6167306636ad49016C2be341EB6D15FBCc6530' },
];

const events = new ethers.Interface(['event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)']);
const TOPIC = events.getEvent('Swap').topicHash;
const provider = new ethers.JsonRpcProvider(RPC, undefined, { cacheTimeout: -1 });

const STEP = 1000;         // Ink's public RPC answers at most this many blocks at once
async function swaps(c, from, to) {
  const out = [];
  for (let a = from; a <= to; a += STEP) {
    const logs = await provider.getLogs({ address: c.manager, topics: [TOPIC, c.id], fromBlock: a, toBlock: Math.min(to, a + STEP - 1) });
    for (const l of logs) out.push({ block: l.blockNumber, tick: Number(events.parseLog(l).args.tick) });
  }
  return out;
}

/** Tick now, read straight from the pool manager's storage. */
async function slot0(c) {
  const slot = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(['bytes32', 'uint256'], [c.id, 6]));
  const m = new ethers.Contract(c.manager, ['function extsload(bytes32) view returns (bytes32)'], provider);
  const word = BigInt(await m.extsload(slot));
  if (word === 0n) throw new Error('pool not found');
  return Number(BigInt.asIntN(24, word >> 160n));
}

/** Coin price in WETH wei per 1e18 coin units. A higher tick means more coin per ETH, so a lower price. */
const price = tick => BigInt(Math.round(Math.pow(1.0001, -tick) * 1e18));

const cache = new Map(); // swaps already read, so later rounds only fetch new blocks

async function read(c) {
  const head = await provider.getBlockNumber(), start = head - WINDOW;
  const seen = cache.get(c.id);
  // re-read the last few blocks in case the chain reorganised them
  const from = seen ? Math.max(0, Math.min(seen.to, head) - 20) : Math.max(0, start);
  const list = (seen ? seen.list.filter(s => s.block < from) : []).concat(await swaps(c, from, head));
  const spot = await slot0(c);
  // the price when the window opened is set by the last trade before it
  if (!list.some(s => s.block <= start)) {
    let before = [];
    for (let to = (seen ? Math.min(from, start) : start) - 1; !before.length && to > start - LOOKBACK && to >= 0; to -= STEP)
      before = await swaps(c, Math.max(0, to - STEP + 1), to);
    if (before.length) list.unshift(before[before.length - 1]);
    // a pool nobody traded for a day has not moved; with trades but no older one, refuse to guess
    else if (!list.length) list.push({ block: start, tick: spot });
    else throw new Error('not enough price history');
  }
  let open = 0;
  while (open + 1 < list.length && list[open + 1].block <= start) open++;
  cache.set(c.id, { to: head, list: list.slice(open) });
  const inside = list.slice(open + 1);
  let tick = list[open].tick, at = start, sum = 0;
  for (const s of inside) { sum += tick * (s.block - at); tick = s.tick; at = s.block; }
  sum += tick * (head - at);
  return { twap: price(sum / WINDOW), spot: price(spot), trades: inside.length };
}

async function main() {
  const dry = !!process.env.DRY;
  let oracle;
  if (!dry) {
    if (!process.env.PRIVATE_KEY || !process.env.ORACLE) throw new Error('Set PRIVATE_KEY and ORACLE, or run with DRY=1');
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    oracle = new ethers.Contract(process.env.ORACLE, [
      'function bot() view returns (address)', 'function post(address,uint128,uint128)'], wallet);
    if ((await oracle.bot()) !== wallet.address) throw new Error('This wallet is not the bot of that oracle');
  }
  for (;;) {
    for (const c of COINS) {
      try {
        const p = await read(c);
        let line = `${c.name}: average ${ethers.formatEther(p.twap)} ETH, now ${ethers.formatEther(p.spot)} ETH, ${p.trades} trades`;
        if (!dry) { const tx = await (c.oracle ? oracle.attach(c.oracle) : oracle).post(c.coin, p.twap, p.spot); await tx.wait(); line += `, posted ${tx.hash}`; }
        console.log(new Date().toISOString(), line);
      } catch (e) { console.error(new Date().toISOString(), c.name, 'skipped:', String(e.error?.message || e.shortMessage || e.message).slice(0, 300)); }
    }
    if (process.env.ONCE) return;
    await new Promise(r => setTimeout(r, EVERY * 1000));
  }
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { read, price };
