const crypto = require('crypto');
const instruments = require('../../public/instruments.js');

const DEFAULT_TIMEOUT_MS = 12000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function getBaseUrl(environment) {
  return environment === 'testnet' ? 'https://api-testnet.bybit.com' : 'https://api.bybit.com';
}

function normalizeSymbol(rawSymbol) {
  return String(rawSymbol || '').trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '');
}

function signRequest(apiKey, apiSecret, queryString, timestamp, recvWindow = '5000') {
  const payload = `${timestamp}${apiKey}${recvWindow}${queryString}`;
  return crypto.createHmac('sha256', apiSecret).update(payload, 'utf8').digest('hex');
}

async function bybitGet(environment, apiKey, apiSecret, endpoint, params = {}) {
  const baseUrl = getBaseUrl(environment);
  const sortedKeys = Object.keys(params).filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '').sort();
  const queryString = sortedKeys.map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`).join('&');
  const timestamp = String(Date.now());
  const recvWindow = '5000';
  const sign = signRequest(apiKey, apiSecret, queryString, timestamp, recvWindow);
  const url = `${baseUrl}${endpoint}${queryString ? `?${queryString}` : ''}`;

  const res = await fetch(url, {
    method: 'GET',
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    headers: {
      'X-BAPI-API-KEY': apiKey,
      'X-BAPI-TIMESTAMP': timestamp,
      'X-BAPI-SIGN': sign,
      'X-BAPI-RECV-WINDOW': recvWindow,
      'Content-Type': 'application/json',
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.retMsg || `Bybit API returned HTTP ${res.status}.`);
    if (res.status === 401 || res.status === 403) err.isExpired = true;
    err.status = res.status;
    throw err;
  }
  if (Number(data.retCode) !== 0) {
    const code = Number(data.retCode);
    const err = new Error(data.retMsg || `Bybit API error (${code}).`);
    // 10003: invalid apiKey, 10004: error sign, 10005: permission denied, 33004: apikey expired
    if ([10003, 10004, 10005, 33004].includes(code)) {
      err.isExpired = true;
      err.status = 401;
    }
    throw err;
  }
  return data.result || {};
}

function formatUtcParts(ms) {
  const d = new Date(Number(ms));
  if (Number.isNaN(d.getTime())) return { date: '', time: '', iso: null };
  return {
    date: d.toISOString().slice(0, 10),
    time: d.toISOString().slice(11, 19),
    iso: d.toISOString(),
  };
}

async function validateConnection(credentials) {
  const apiKey = String(credentials.apiKey || '').trim();
  const apiSecret = String(credentials.apiSecret || '').trim();
  const environment = credentials.environment === 'testnet' ? 'testnet' : 'live';
  if (!apiKey || !apiSecret) {
    throw new Error('Enter your Bybit Read-Only API Key and API Secret.');
  }

  const keyInfo = await bybitGet(environment, apiKey, apiSecret, '/v5/user/query-api');
  const perms = keyInfo.permissions || {};
  const hasWritePerm = Boolean(
    Number(keyInfo.readOnly) !== 1
    || (Array.isArray(perms.ContractTrade) && perms.ContractTrade.length)
    || (Array.isArray(perms.Spot) && perms.Spot.length)
    || (Array.isArray(perms.Wallet) && perms.Wallet.some((p) => /withdraw|transfer/i.test(String(p))))
    || (Array.isArray(perms.Options) && perms.Options.length),
  );
  if (hasWritePerm) {
    const err = new Error('Security check failed: Bybit API key has trading or withdrawal permissions. Create a strictly Read-Only API key and try again.');
    err.status = 400;
    throw err;
  }

  let balance = null;
  let equity = null;
  let currency = 'USDT';
  try {
    const wallet = await bybitGet(environment, apiKey, apiSecret, '/v5/account/wallet-balance', { accountType: 'UNIFIED' });
    const acct = Array.isArray(wallet.list) ? wallet.list[0] : null;
    if (acct) {
      equity = Number.isFinite(Number(acct.totalEquity)) ? Number(Number(acct.totalEquity).toFixed(2)) : null;
      balance = Number.isFinite(Number(acct.totalWalletBalance)) ? Number(Number(acct.totalWalletBalance).toFixed(2)) : null;
      const usdtCoin = Array.isArray(acct.coin) ? acct.coin.find((c) => c.coin === 'USDT') : null;
      if (usdtCoin && usdtCoin.coin) currency = usdtCoin.coin;
    }
  } catch {
    // Classic/Contract accounts may use CONTRACT instead of UNIFIED
    try {
      const wallet = await bybitGet(environment, apiKey, apiSecret, '/v5/account/wallet-balance', { accountType: 'CONTRACT', coin: 'USDT' });
      const acct = Array.isArray(wallet.list) ? wallet.list[0] : null;
      const coinRow = acct && Array.isArray(acct.coin) ? acct.coin[0] : null;
      if (coinRow) {
        balance = Number.isFinite(Number(coinRow.walletBalance)) ? Number(Number(coinRow.walletBalance).toFixed(2)) : null;
        equity = Number.isFinite(Number(coinRow.equity)) ? Number(Number(coinRow.equity).toFixed(2)) : null;
      }
    } catch {}
  }

  const uid = String(keyInfo.userID || keyInfo.parentUid || apiKey.slice(-8));
  return {
    accountIdentifier: uid,
    brokerName: 'Bybit',
    platformName: environment === 'testnet' ? 'Bybit V5 Testnet' : 'Bybit V5 Live',
    currency,
    balance,
    equity,
    accountType: environment === 'testnet' ? 'demo' : 'live',
    readOnlyVerified: true,
    note: keyInfo.note ? String(keyInfo.note) : null,
  };
}

async function fetchClosedPnlWindow(environment, apiKey, apiSecret, category, startMs, endMs) {
  const rows = [];
  let cursor = '';
  let pages = 0;
  do {
    const result = await bybitGet(environment, apiKey, apiSecret, '/v5/position/closed-pnl', {
      category,
      startTime: String(startMs),
      endTime: String(endMs),
      limit: '100',
      ...(cursor ? { cursor } : {}),
    });
    const list = Array.isArray(result.list) ? result.list : [];
    rows.push(...list.map((r) => ({ ...r, _category: category })));
    cursor = result.nextPageCursor ? String(result.nextPageCursor) : '';
    pages += 1;
  } while (cursor && pages < 20);
  return rows;
}

async function fetchExecutionFeesMap(environment, apiKey, apiSecret, category, startMs, endMs) {
  const feesByOrderId = new Map();
  let cursor = '';
  let pages = 0;
  do {
    const result = await bybitGet(environment, apiKey, apiSecret, '/v5/execution/list', {
      category,
      startTime: String(startMs),
      endTime: String(endMs),
      limit: '100',
      ...(cursor ? { cursor } : {}),
    });
    const list = Array.isArray(result.list) ? result.list : [];
    for (const ex of list) {
      const oid = String(ex.orderId || '');
      if (!oid) continue;
      const fee = Math.abs(Number(ex.execFee || 0));
      if (Number.isFinite(fee)) {
        feesByOrderId.set(oid, Number(((feesByOrderId.get(oid) || 0) + fee).toFixed(4)));
      }
    }
    cursor = result.nextPageCursor ? String(result.nextPageCursor) : '';
    pages += 1;
  } while (cursor && pages < 15);
  return feesByOrderId;
}

function normalizeClosedPnlRow(row, feeAmount = 0, timeZone = 'UTC') {
  const pair = normalizeSymbol(row.symbol);
  // Bybit closed-pnl `side` is the closing order side ('Sell' means closing a Long position; 'Buy' means closing a Short position)
  const closingSide = String(row.side || '').toLowerCase();
  const direction = closingSide === 'buy' ? 'short' : 'long';
  const entry = Number(row.avgEntryPrice);
  const exitPrice = Number(row.avgExitPrice);
  const qty = Number(row.closedSize || row.qty);
  const closedPnl = Number(row.closedPnl);
  const createdMs = Number(row.createdTime);
  const updatedMs = Number(row.updatedTime || row.createdTime);
  const entryParts = formatUtcParts(createdMs);
  const exitParts = formatUtcParts(updatedMs);
  const localEntry = entryParts.iso
    ? instruments.formatInZone(new Date(createdMs), timeZone)
    : { date: entryParts.date, time: entryParts.time };
  const localExit = exitParts.iso
    ? instruments.formatInZone(new Date(updatedMs), timeZone)
    : { date: exitParts.date, time: exitParts.time };
  const sessionInfo = localEntry.date && localEntry.time
    ? instruments.detectTradingSession(localEntry.date, localEntry.time, timeZone)
    : { session: null };
  const durationSeconds = Number.isFinite(createdMs) && Number.isFinite(updatedMs) && updatedMs >= createdMs
    ? Math.round((updatedMs - createdMs) / 1000)
    : null;

  const openVal = Number(row.cumEntryValue || 0);
  const closeVal = Number(row.cumExitValue || 0);
  const rawGross = Number.isFinite(openVal) && Number.isFinite(closeVal) && openVal > 0 && closeVal > 0
    ? Number(((direction === 'long' ? (closeVal - openVal) : (openVal - closeVal))).toFixed(2))
    : null;
  const commission = Number(Math.abs(feeAmount || 0).toFixed(2));
  const netPnl = Number.isFinite(closedPnl) ? Number(closedPnl.toFixed(2)) : null;
  const grossPnl = rawGross !== null ? rawGross : (netPnl !== null ? Number((netPnl + commission).toFixed(2)) : null);

  const settleCoin = pair.endsWith('USDC') ? 'USDC' : (pair.endsWith('USD') && !pair.endsWith('USDT') ? 'USD' : 'USDT');
  const orderId = String(row.orderId || '');
  const externalTicket = orderId || `${pair}_${updatedMs}_${qty}`;

  return {
    externalSource: 'bybit',
    externalTicket: externalTicket.slice(0, 64),
    orderId: orderId || null,
    positionId: null,
    pair,
    assetClass: 'crypto',
    direction,
    entry: Number.isFinite(entry) && entry > 0 ? Number(entry.toFixed(8)) : null,
    exitPrice: Number.isFinite(exitPrice) && exitPrice > 0 ? Number(exitPrice.toFixed(8)) : null,
    stopLoss: null,
    takeProfit: null,
    positionSize: Number.isFinite(qty) && qty > 0 ? Number(qty.toFixed(8)) : null,
    grossPnl,
    commission,
    swap: 0,
    otherFees: 0,
    pnl: netPnl,
    pnlMode: netPnl === null ? 'auto' : 'manual',
    date: localEntry.date,
    time: localEntry.time,
    exitDate: localExit.date || null,
    exitTime: localExit.time || null,
    tradeTimezone: timeZone,
    session: sessionInfo.session || null,
    sessionMode: sessionInfo.session ? 'auto' : null,
    durationSeconds,
    accountCurrency: settleCoin,
    pipsResult: null,
    tradeStatus: 'closed',
    brokerName: 'Bybit',
    notes: `Synced from Bybit V5 (${row._category || 'linear'} #${externalTicket})`,
    rawSourceJson: JSON.stringify(row).slice(0, 4000),
    _updatedMs: updatedMs,
  };
}

async function fetchHistory(credentials, options = {}) {
  const apiKey = String(credentials.apiKey || '').trim();
  const apiSecret = String(credentials.apiSecret || '').trim();
  const environment = credentials.environment === 'testnet' ? 'testnet' : 'live';
  const timeZone = instruments.isValidTimeZone(options.timeZone) ? options.timeZone : 'UTC';
  const accountInfo = await validateConnection(credentials);

  const nowMs = Date.now();
  const lookbackDays = Math.min(90, Math.max(1, Number(credentials.lookbackDays || options.lookbackDays || 30)));
  const cursorMs = options.cursor && Number.isFinite(Number(options.cursor)) ? Number(options.cursor) : null;
  // Re-fetch slight 10-minute overlap on incremental syncs to catch delayed settlements cleanly (deduped via ticket)
  const startTotalMs = cursorMs ? Math.max(nowMs - lookbackDays * 86400000, cursorMs - 10 * 60 * 1000) : (nowMs - lookbackDays * 86400000);

  const allTrades = [];
  let maxUpdatedMs = cursorMs || startTotalMs;
  const warnings = [];

  for (const category of ['linear', 'inverse']) {
    let winStart = startTotalMs;
    while (winStart < nowMs) {
      const winEnd = Math.min(nowMs, winStart + SEVEN_DAYS_MS - 1000);
      try {
        const [closedRows, feeMap] = await Promise.all([
          fetchClosedPnlWindow(environment, apiKey, apiSecret, category, winStart, winEnd),
          fetchExecutionFeesMap(environment, apiKey, apiSecret, category, winStart, winEnd).catch(() => new Map()),
        ]);
        for (const r of closedRows) {
          const fee = feeMap.get(String(r.orderId || '')) || 0;
          const normalized = normalizeClosedPnlRow(r, fee, timeZone);
          if (normalized.pair && normalized.entry && normalized.date) {
            if (normalized._updatedMs && normalized._updatedMs > maxUpdatedMs) {
              maxUpdatedMs = normalized._updatedMs;
            }
            const { _updatedMs, ...clean } = normalized;
            allTrades.push(clean);
          }
        }
      } catch (err) {
        if (err && err.isExpired) throw err;
        warnings.push(`Bybit ${category} query warning: ${err.message}`);
      }
      winStart = winEnd + 1000;
    }
  }

  return {
    accountInfo,
    trades: allTrades,
    nextCursor: String(maxUpdatedMs),
    warnings,
  };
}

module.exports = {
  providerKey: 'bybit',
  validateConnection,
  fetchHistory,
};
