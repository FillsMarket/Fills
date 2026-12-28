<?php
// Collects the lending markets' events from Ink once and caches them, so visitors don't each hit a rate-limited explorer.
// Returns public on-chain data only and takes no input.
header('Content-Type: application/json');
header('Cache-Control: no-store');

const RPC = 'https://rpc-gel.inkonchain.com';
const START = 64821430;   // block the first market factory was deployed
const STEP = 1000;        // the public RPC answers at most this many blocks at once
const BUDGET = 20;        // seconds per request
const MARKETS = [
  '0x2CF5cf17AdA533Fced6295De04c188793881C712',
  '0x8e8716e31509ffb8fDca4a18d4c2595c49a6ef97',
  '0xe3335A9ae6Bc12a52f3aC534ED7398E8c2b01EB1',
  '0xe2BB3204a6903F12849d55761d7632b31b41E797',
  '0x3c397065Ec3e172835F01307F6E8bBfB5268A837',
  '0x7F12F5342D0DA200cDffcF4974f446Ac894C2708',
];

function rpc($method, $params) {
  for ($try = 0; $try < 3; $try++) {
    $c = curl_init(RPC);
    curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8,
      CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
      CURLOPT_POSTFIELDS => json_encode(['jsonrpc' => '2.0', 'id' => 1, 'method' => $method, 'params' => $params])]);
    $r = json_decode((string)curl_exec($c), true);
    curl_close($c);
    if (isset($r['result'])) return $r['result'];
    usleep(500000 * ($try + 1));
  }
  throw new Exception('Ink did not answer');
}

// the cache sits outside the public folder; a new market list starts it over
$file = dirname(__DIR__) . '/fills-logs.json';
if (!is_writable(dirname($file))) $file = sys_get_temp_dir() . '/fills-logs-' . md5(__DIR__) . '.json';
$key = md5(implode(',', MARKETS));

$h = fopen($file, 'c+');
if (!$h) { http_response_code(500); exit('{"error":"cache"}'); }
flock($h, LOCK_EX);
$d = json_decode(stream_get_contents($h), true);
if (!$d || ($d['key'] ?? '') !== $key) $d = ['key' => $key, 'to' => START - 1, 'at' => 0, 'complete' => false, 'logs' => []];

$error = null;
if (!$d['complete'] || time() - $d['at'] >= 20) {
  $stop = microtime(true) + BUDGET;
  try {
    $head = hexdec(rpc('eth_blockNumber', []));
    // read the last few blocks again in case the chain reorganised them
    $from = max(START, $d['to'] - 30);
    while ($from <= $head && microtime(true) < $stop) {
      $to = min($head, $from + STEP - 1);
      $new = rpc('eth_getLogs', [['address' => MARKETS, 'fromBlock' => '0x' . dechex($from), 'toBlock' => '0x' . dechex($to)]]);
      $times = [];
      foreach ($new as &$l) {
        $n = $l['blockNumber'];
        if (!isset($times[$n])) $times[$n] = $l['blockTimestamp'] ?? rpc('eth_getBlockByNumber', [$n, false])['timestamp'];
        $l = ['address' => strtolower($l['address']), 'topics' => $l['topics'], 'data' => $l['data'], 'blockNumber' => hexdec($n),
              'logIndex' => hexdec($l['logIndex']), 'timeStamp' => hexdec($times[$n]), 'transactionHash' => $l['transactionHash']];
      }
      unset($l);
      $d['logs'] = array_merge(array_values(array_filter($d['logs'], fn($l) => $l['blockNumber'] < $from || $l['blockNumber'] > $to)), $new);
      $d['to'] = $to;
      $from = $to + 1;
    }
    $d['complete'] = $from > $head;
    $d['at'] = time();
  } catch (Exception $e) {
    $error = $e->getMessage();
  }
  ftruncate($h, 0); rewind($h); fwrite($h, json_encode($d));
}
flock($h, LOCK_UN);
fclose($h);

echo json_encode(['complete' => $d['complete'], 'to' => $d['to'], 'updated' => $d['at'], 'error' => $error, 'logs' => $d['logs']]);
