# FILLS: audit package

Isolated lending markets on Ink (chain 57073). https://fills.market
Status: **not audited**. Tested only on a local chain with mock tokens and pools.
The contracts have no owner, no upgrade path and no pause.

## In scope
| Folder | What it covers | Deployed address |
|---|---|---|
| main-factory/ | Factory, Market, UniV3TwapOracle, UniV2TwapOracle | Factory 0xA1fe79aE253999C9c07f01af348Bc9a5EfF8f610 (block 64821430) |
| beta-markets/ | BetaFactory, BetaMarket, PostedPriceOracle, newer Market | 0xa7221dA604CC5993a4d38428782D25cc12D3B029 and 0xc1EdCA7D15661D89E1aD4928634167246eF9Fa2f (PRIM) |
| beta-markets/bot/bot.js | Off-chain price bot the beta oracles trust | runs on a VPS |

The two folders hold two versions of Market.sol. The only code difference: the newer one moves the
borrow cap check into an overridable `_checkCap()`.

Beta oracles: 0xfb83faEf6F16B3b50F033417852e69b17b075673, 0x6C6167306636ad49016C2be341EB6D15FBCc6530 (PRIM).
Bot wallet: 0x67bffeff2e1981f2b4b4bb50d64eb8596b27de29.
Main factory oracles, quote tokens and minimum depths: read `oracles(i)`, `quotes(i)`, `minDepth(token)` on chain.

Markets:
- WETH/USDT0 0x2CF5cf17AdA533Fced6295De04c188793881C712
- HKT 0x8e8716e31509ffb8fDca4a18d4c2595c49a6ef97
- SENTRY 0xe3335A9ae6Bc12a52f3aC534ED7398E8c2b01EB1
- QUOTRON 0xe2BB3204a6903F12849d55761d7632b31b41E797
- WIRED 0x3c397065Ec3e172835F01307F6E8bBfB5268A837
- PRIM 0x7F12F5342D0DA200cDffcF4974f446Ac894C2708

## Build and test
    npm ci
    npm test

solc 0.8.26, optimizer 200 runs, EVM version paris, OpenZeppelin 5.0.2.
Both builds reproduce the creation bytecode shipped to the deploy pages. Please also check it
against the code on chain.

## Please look hard at
1. The single bot key behind PostedPriceOracle: what a stolen key or a wrong price can take.
2. The off-chain average in bot.js, and price manipulation in thin Uniswap v4 and Calamari pools.
3. The TWAP oracles and the pool-depth borrow cap, including flash-loan effects on pool balances.
4. Share rounding, first-depositor protection, interest accrual.
5. Liquidation maths and bad-debt handling, including dust positions.
6. Beta borrow cap (0.3 WETH) is checked when borrowing only; interest can push debt past it.
7. Unusual tokens: blocklists, rebasing, pausing, callbacks.
8. Permissionless market creation in Factory.
