// FILLS points: computed from on-chain events, so anyone can check them.
const POINTS = {
  lend: 100, borrow: 100,             // points per $1 per day
  min: 0.5,                           // smallest position that earns, in dollars
  weth: 1600,                         // fixed, so ETH price moves don't change scores
  markets: [
    ['0x2CF5cf17AdA533Fced6295De04c188793881C712', 6, false],
    ['0x8e8716e31509ffb8fDca4a18d4c2595c49a6ef97', 18, true],
    ['0xe3335A9ae6Bc12a52f3aC534ED7398E8c2b01EB1', 18, true],
    ['0xe2BB3204a6903F12849d55761d7632b31b41E797', 18, true],
    ['0x3c397065Ec3e172835F01307F6E8bBfB5268A837', 18, true],
    ['0x7F12F5342D0DA200cDffcF4974f446Ac894C2708', 18, true]],
  excluded: ['0x44e6c9a1de7cd2d8db838f9fe47985d47aea3acb', '0x67bffeff2e1981f2b4b4bb50d64eb8596b27de29'],  // team wallets
  // keccak256 of Supply, Withdraw, Borrow, Repay (address,uint256,uint256) and Liquidate
  topics: {"0x9d624b01705090e0c402c84f2bdef9c498399a009cee9a4e08ab004bae447121":"Supply","0xf279e6a1f5e320cca91135676d9cb6e44ca8a08c0b88342bcdb1144f6511b568":"Withdraw","0xe1979fe4c35e0cef342fef5668e2c8e7a7e9f5d5d1ca8fee0ac6c427fa4153af":"Borrow","0x77c6871227e5d2dec8dadd5354f78453203e22e669cd0ec4c19d9a8c5edb31d0":"Repay","0x642dd4d37ddd32036b9797cec464c0045dd2118c549066ae6b0f88e32240c2d0":"Liquidate"}
};

// Time-weighted: points grow with amount x time, so looping in and out earns nothing extra.
function score(marketLogs, now, cfg = POINTS) {
  const total = {};
  marketLogs.forEach((logs, i) => {
    const [, dec, isWeth] = cfg.markets[i];
    const usd = x => Number(x) / 10 ** dec * (isWeth ? cfg.weth : 1);
    const pos = {};
    const get = u => pos[u] ||= { lend: { usd: 0, sh: 0n, t: 0 }, borrow: { usd: 0, sh: 0n, t: 0 } };
    const tick = (u, side, t) => {
      const p = get(u)[side];
      total[u] ||= { lend: 0, borrow: 0 };
      if (p.t) if (p.usd >= cfg.min - 1e-9) total[u][side] += p.usd * cfg[side] * Math.max(0, t - p.t) / 86400;
      p.t = t; return p;
    };
    const word = (d, n) => BigInt('0x' + d.slice(2 + n * 64, 66 + n * 64));
    const addr = t => '0x' + t.slice(26).toLowerCase();
    [...logs].sort((a, b) => Number(a.blockNumber) - Number(b.blockNumber) || Number(a.logIndex) - Number(b.logIndex)).forEach(l => {
      const name = cfg.topics[l.topics[0]]; if (!name) return;
      const u = addr(l.topics[1]), t = Number(l.timeStamp);
      const side = name === 'Supply' || name === 'Withdraw' ? 'lend' : 'borrow';
      const p = tick(u, side, t);
      if (name === 'Supply' || name === 'Borrow') { p.usd += usd(word(l.data, 0)); p.sh += word(l.data, 1); }
      else if (name === 'Liquidate') {
        const gone = usd(word(l.data, 0) + word(l.data, 2));
        if (p.usd > 0) { const k = Math.max(0, 1 - gone / p.usd); p.usd *= k; p.sh = p.sh * BigInt(Math.round(k * 1e9)) / 1000000000n; }
      } else {
        const burn = word(l.data, 1);
        const k = p.sh > burn ? Number((p.sh - burn) * 1000000000n / p.sh) / 1e9 : 0;
        p.usd *= k; p.sh = p.sh > burn ? p.sh - burn : 0n;
      }
    });
    Object.keys(pos).forEach(u => { tick(u, 'lend', now); tick(u, 'borrow', now); });
  });
  const rows = Object.entries(total).filter(([u]) => !cfg.excluded.includes(u))
    .map(([user, p]) => ({ user, ...p, points: p.lend + p.borrow })).filter(r => r.points > 0).sort((a, b) => b.points - a.points);
  const sum = rows.reduce((s, r) => s + r.points, 0);
  rows.forEach(r => r.share = r.points / sum);
  return rows;
}

// Activity is collected from Ink by logs.php on this site. Returns one list per market, in POINTS.markets order.
async function fetchAllLogs(progress) {
  for (let i = 0, fails = 0; i < 200; i++) {
    const r = await fetch('/logs.php').then(r => r.json()).catch(() => null);
    if (r && r.complete) return POINTS.markets.map(m => r.logs.filter(l => l.address === m[0].toLowerCase()));
    if (!r || r.error) { if (++fails >= 4) break; await new Promise(done => setTimeout(done, 3000)); }
    else progress?.();
  }
  throw new Error('activity is unavailable');
}
// Dollars each wallet has put through FILLS so far: everything lent, posted as collateral and borrowed.
// SUP, BOR and PUT are the Supply, Borrow and SupplyCollateral topics. price(i, total) is the dollar value of one
// unit of market i's collateral. A wallet's withdrawals and repayments don't lower the figure.
async function spent(marketLogs, [SUP, BOR, PUT], price, cfg = POINTS) {
  const out = {}, add = (u, v) => out[u] = (out[u] || 0) + v;
  let unpriced = false;
  for (const [i, logs] of marketLogs.entries()) {
    const [, dec, isWeth] = cfg.markets[i];
    const amount = l => BigInt(l.data.slice(0, 66)), who = l => '0x' + l.topics[1].slice(26).toLowerCase();
    logs.filter(l => l.topics[0] === SUP || l.topics[0] === BOR)
      .forEach(l => add(who(l), Number(amount(l)) / 10 ** dec * (isWeth ? cfg.weth : 1)));
    const put = logs.filter(l => l.topics[0] === PUT);
    if (!put.length) continue;
    try {
      const each = await price(i, put.reduce((n, l) => n + amount(l), 0n));
      put.forEach(l => add(who(l), Number(amount(l)) * each));
    } catch { unpriced = true; }
  }
  return { by: out, unpriced };
}
if (typeof module !== 'undefined') module.exports = { POINTS, score, spent };
