(async () => {
  const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: n < 100 ? 2 : 0 });
  const dollars = u => used.by[u] ? usd(used.by[u]) + (used.unpriced ? '+' : '') : '$0';
  const pct = x => (x * 100).toFixed(x < 0.01 ? 3 : 2) + '%';
  let rows, used;
  try {
    const logs = await fetchAllLogs(() => $('#rows').innerHTML = '<tr><td colspan="7">Reading activity from Ink…</td></tr>');
    rows = score(logs, Math.floor(Date.now() / 1000));
    const E = ethers, read = new E.JsonRpcProvider(CFG.rpc, CFG.chainId, { staticNetwork: true });
    const topics = ['Supply(address,uint256,uint256)', 'Borrow(address,uint256,uint256)', 'SupplyCollateral(address,uint256)'].map(E.id);
    used = await spent(logs, topics, async (i, total) => {
      const [addr, dec, isWeth] = POINTS.markets[i];
      if (!isWeth) return POINTS.weth / 1e18;  // this market's collateral is WETH
      // coin collateral: ask the market's own price source what it is worth in WETH
      const m = new E.Contract(addr, ART.BetaMarket.abi, read);
      const [token, oracle, pool] = await Promise.all([m.collateralToken(), m.oracle(), m.pool()]);
      const q = await new E.Contract(oracle, ART.UniV3TwapOracle.abi, read).quote(pool, token, total);
      return Number(q[1]) / 10 ** dec * POINTS.weth / Number(total);
    });
  } catch (e) {
    $('#rows').innerHTML = '<tr><td colspan="7">Could not load activity from Ink. Refresh to try again.</td></tr>';
    $('#mine').textContent = 'Points can\'t be loaded right now.';
    return;
  }
  $('#rows').innerHTML = rows.slice(0, 100).map((r, i) => `<tr><td>${i + 1}</td><td>${short(r.user)}</td><td>${dollars(r.user)}</td><td>${fmt(r.lend)}</td><td>${fmt(r.borrow)}</td><td><b>${fmt(r.points)}</b></td><td>${pct(r.share)}</td></tr>`).join('')
    || '<tr><td colspan="7">No points yet. Be the first to lend or borrow.</td></tr>';
  const mine = () => {
    const a = $('#who').value.trim().toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(a)) return $('#mine').textContent = 'Paste your address to see your points.';
    const r = rows.find(r => r.user === a);
    $('#mine').textContent = (r ? `${fmt(r.points)} points, ${pct(r.share)} of the pool right now.` : POINTS.excluded.includes(a) ? 'Team wallets don\'t earn points.' : 'No points yet for this wallet.')
      + ` ${dollars(a)} used on FILLS so far.`;
  };
  $('#who').oninput = mine; mine();
})();
