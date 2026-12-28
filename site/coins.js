// logos are matched by token address, never by name, so a copycat token gets no logo
const CG='https://coin-images.coingecko.com/coins/images/';
const COINS={
 '0x2d270e6886d130d724215a266106e6832161eaed':CG+'6319/large/USDC.png',
 '0x0200c29006150606b650577bbe7b6248f58470c1':CG+'53705/large/usdt0.jpg',
 '0x4200000000000000000000000000000000000006':CG+'52918/large/weth_2.jpg',
 '0xcf010ba185fd6ee6027b141e2c32614d673f8258':CG+'102179082/large/IMG_8186.png',
 '0x33fff28d963ecd1af7bfcffd271b688a137d46b8':'https://cdn.dexscreener.com/cms/images/djMvF1qniVYAiKFT?width=800&height=800&quality=95&format=auto',
 '0xfe858a0dd13db45cc11e89902b44e139865e2012':'https://cdn.dexscreener.com/cms/images/4glYXgv1Yer841_u?width=800&height=800&quality=95&format=auto',
 '0xc7d264d906b488ef6660005af5450c979f58006c':'https://cdn.dexscreener.com/cms/images/FR1XL4LWc9khgERV?width=800&height=800&quality=95&format=auto',
 '0xecfef29306bfc7b8d4ce714a289a54f251e06338':'https://cdn.dexscreener.com/cms/images/NaJisdAblsgdnD77?width=800&height=800&quality=95&format=auto',
 '0x7747667409567632a95a3b09f860966d0ed6b92e':CG+'102180806/large/primordia.png'};
const coinIcon=(a,s)=>{const u=COINS[String(a).toLowerCase()],l=String(s||'?').replace('$','').slice(0,1);
 return `<span class="coin">${l}${u?`<img src="${u}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`:''}</span>`};
