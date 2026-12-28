# FILLS price bot (beta, not audited)

Posts the 30-minute average price of HKT, SENTRY, QUOTRON and WIRED every 5 minutes.
If it stops for 20 minutes, borrowing, taking back collateral and liquidations pause. Repaying still works.

You need: a server that stays on, Node.js 18+, and a **new wallet used for nothing else**, holding a little ETH on Ink for gas.

1. Copy this folder to the server and run `npm install`
2. Check prices without any key: `DRY=1 ONCE=1 node bot.js`. Compare them with DexScreener.
3. Deploy the markets from `deploy-beta.html`, giving the bot wallet's **address**.
4. On the server only, start it inside tmux so it keeps running after you log out:

       tmux new -s fills
       read -rs PRIVATE_KEY && export PRIVATE_KEY     # paste the bot wallet key, press Enter; nothing is shown
       ORACLE=0xfb83faEf6F16B3b50F033417852e69b17b075673 node bot.js

   Detach with Ctrl+B then D. Look again with `tmux attach -t fills`.
   After a server reboot, run these again.

Never send the key to anyone, and never put it in a file on the website.
Anyone who gets it can post false prices and take what has been borrowed up to the cap, or liquidate borrowers.
Check the bot wallet's gas now and then; when it runs out, the bot stops posting.
