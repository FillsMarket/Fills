window.CFG = {
  // Paste your factory address here after running deploy.html
  factory: "0xA1fe79aE253999C9c07f01af348Bc9a5EfF8f610",
  // Beta markets, priced by the FILLS bot: HKT, SENTRY, QUOTRON, WIRED, then PRIM
  betaFactories: ["0xa7221dA604CC5993a4d38428782D25cc12D3B029", "0xc1EdCA7D15661D89E1aD4928634167246eF9Fa2f"],
  chainId: 57073,
  rpc: "https://rpc-gel.inkonchain.com",
  explorer: "https://explorer.inkonchain.com",
  tokens: {
    USDC:  { address: "0x2d270e6886d130d724215a266106e6832161eaed", decimals: 6 },
    USDT0: { address: "0x0200c29006150606b650577bbe7b6248f58470c1", decimals: 6 },
    WETH:  { address: "0x4200000000000000000000000000000000000006", decimals: 18 }
  },
  uniV3Factory: "0x640887a9ba3a9c53ed27d0f7e8246a4f933f3424",
  uniV2Factory: "0xfe57a6ba1951f69ae2ed4abe23e0f095df500c04"
};
