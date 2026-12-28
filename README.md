# FILLS

Isolated lending markets for coins on Ink (chain 57073). Live at https://fills.market

**The contracts are not audited. You can lose money.**

| Folder | Contents |
|---|---|
| contracts/ | Current Solidity source |
| audit/ | Self-contained audit package, including the older source behind the main factory |
| scripts/ | Compile, tests, local dev node |
| site/ | Website as deployed (static files plus logs.php) |
| bot/ | Price bot for the beta oracles |
| vps/ | Docker Compose file that runs the bot |
| brand/, promo/, video/ | Logo, graphics and video sources |

    npm ci
    npm test
    node scripts/test-beta.js

Never commit private keys. The bot reads its key from a file on the server only.
