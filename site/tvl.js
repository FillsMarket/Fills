// What one wallet has in FILLS right now, read live from the market contracts.
(() => {
  const box = $('#tvl'), note = 'TVL is what you have lent plus your collateral. The total adds up every deposit and loan, so money put in twice counts twice. WETH is counted as $1,600, coins at today\'s price.';
  let run = 0;
  const show = async () => {
    const a = $('#who').value.trim(), mine = ++run;
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return box.innerHTML = '';
    box.innerHTML = '<p>Reading your balances from Ink…</p>';
    try {
      const E = ethers, read = new E.JsonRpcProvider(CFG.rpc, CFG.chainId, { staticNetwork: true });
      let lent = 0, coll = 0, debt = 0, unpriced = false;
      // everything this wallet has ever put in or borrowed, from the same events the points use
      let everLent = 0, everColl = 0, everDebt = 0;
      const logs = await fetchAllLogs();
      const who = '0x' + a.slice(2).toLowerCase().padStart(64, '0');
      const [SUP, BOR, PUT] = ['Supply(address,uint256,uint256)', 'Borrow(address,uint256,uint256)', 'SupplyCollateral(address,uint256)'].map(E.id);
      for (const [i, [addr, dec, isWeth]] of POINTS.markets.entries()) {  // isWeth: WETH is what gets lent here
        const m = new E.Contract(addr, (isWeth ? ART.BetaMarket : ART.Market).abi, read);
        const [s, c, d] = await Promise.all([m.supplyOf(a), m.collateralOf(a), m.debtOf(a)]);
        const loan = v => Number(v) / 10 ** dec * (isWeth ? POINTS.weth : 1);
        lent += loan(s); debt += loan(d);
        const total = topic => logs[i].filter(l => l.topics[0] === topic && l.topics[1] === who)
          .reduce((n, l) => n + BigInt(l.data.slice(0, 66)), 0n);
        const posted = total(PUT);
        everLent += loan(total(SUP)); everDebt += loan(total(BOR));
        if (c === 0n && posted === 0n) continue;
        // where WETH is not the loan, WETH is the collateral
        if (!isWeth) { coll += Number(c) / 1e18 * POINTS.weth; everColl += Number(posted) / 1e18 * POINTS.weth; continue; }
        try {
          const [token, oracle, pool] = await Promise.all([m.collateralToken(), m.oracle(), m.pool()]);
          const o = new E.Contract(oracle, ART.UniV3TwapOracle.abi, read);
          const value = async v => v === 0n ? 0 : loan((await o.quote(pool, token, v))[1]);
          coll += await value(c); everColl += await value(posted);
        } catch { unpriced = true; }
      }
      if (mine !== run) return;
      const money = v => v ? usd(v) : '$0';
      const row = (k, v) => `<div class="row"><span>${k}</span><span class="num">${money(v)}</span></div>`;
      const head = (k, v) => `<div class="row"><span><b>${k}</b></span><b class="num">${money(v)}</b></div>`;
      box.innerHTML = head('In FILLS now (TVL)', lent + coll) + row('Lent', lent) + row('Collateral', coll) + row('Borrowed (your debt)', debt)
        + head('Used on FILLS in total', everLent + everColl + everDebt) + row('Lent in', everLent) + row('Collateral posted', everColl) + row('Borrowed', everDebt)
        + `<p><small class="mut">${note}${unpriced ? ' Some collateral is left out because its price is not ready.' : ''}</small></p>`;
    } catch {
      if (mine === run) box.innerHTML = '<p>Could not read your balances from Ink. Paste the address again to retry.</p>';
    }
  };
  $('#who').addEventListener('input', show);
  show();
})();
