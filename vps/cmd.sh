cp /cfg/bot.js /app/bot.js
[ -d node_modules/ethers ] || npm install --no-audit --no-fund ethers@6.18.0 || exit 1
if [ ! -s /secret/bot.key ]; then
  echo "PRICE CHECK (nothing is posted)"
  DRY=1 ONCE=1 node bot.js
  echo "Waiting for /root/fills-secret/bot.key"
  while [ ! -s /secret/bot.key ]; do sleep 10; done
fi
K=$(tr -d '[:space:]' < /secret/bot.key)
if ! printf '%s' "$K" | grep -Eq '^(0x)?[0-9a-fA-F]{64}$'; then
  echo "bot.key does not hold a private key (64 hex characters). Save it again."
  sleep 60
  exit 1
fi
PRIVATE_KEY="$K" exec node bot.js
