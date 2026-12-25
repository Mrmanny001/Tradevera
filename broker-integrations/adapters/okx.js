const crypto = require('crypto');
const instruments = require('../../public/instruments.js');

const DEFAULT_TIMEOUT_MS = 12000;
const BASE_URL = 'https://www.okx.com';

function normalizeSymbol(rawInstId) {
  return String(rawInstId || '').trim().toUpperCase().replace(/-SWAP$/i, '').replace(/[^A-Z0-9._-]/g, '');
}

function signOkx(timestamp, method, requestPath, bodyStr, secretKey) {
  const prehash = `${timestamp}${method.toUpperCase()}${requestPath}${bodyStr || ''}`;
  return crypto.createHmac('sha256', secretKey).update(prehash, 'utf8').digest('base64');
}

async function okxGet(credentials, requestPath) {
  const apiKey = String(credentials.apiKey || '').trim();
  const apiSecret = String(credentials.apiSecret || '').trim();
  const passphrase = String(credentials.passphrase || '').trim();
  const isDemo = credentials.environment === 'demo';
  const timestamp = new Date().toISOString();
  const sign = signOkx(timestamp, 'GET', requestPath, '', apiSecret);

  const res = await fetch(`${BASE_URL}${requestPath}`, {
    method: 'GET',
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    headers: {
      'OK-ACCESS-KEY': apiKey,
      'OK-ACCESS-SIGN': sign,
      'OK-ACCESS-TIMESTAMP': timestamp,
      'OK-ACCESS-PASSPHRASE': passphrase,
      ...(isDemo ? { 'x-simulated-trading': '1' } : {}),
      'Content-Type': 'application/json',
    },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(payload.msg || `OKX API returned HTTP ${res.status}.`);
    if (res.status === 401 || res.status === 403) err.isExpired = true;
    err.status = res.status;
    throw err;
  }
  if (String(payload.code) !== '0') {
    const code = String(payload.code || '');
    const err = new Error(payload.msg || `OKX API error (${code}).`);
    // 50111: invalid OK-ACCESS-KEY, 50113: invalid sign, 50114: invalid passphrase, 50119/50120: invalid perm
    if (['50111', '50113', '50114', '50119', '50120'].includes(code)) {
      err.isExpired = true;
      err.status = 401;
    }
    throw err;
  }
  return Array.isArray(payload.data) ? payload.data : [];
}

async function validateConnection(credentials) {
  const apiKey = String(credentials.apiKey || '').trim();
  const apiSecret = String(credentials.apiSecret || '').trim();
  const passphrase = String(credentials.passphrase || '').trim();
  if (!apiKey || !apiSecret || !passphrase) {
    throw new Error('Enter your OKX API Key, Secret Key, and Passphrase.');
  }

  const configRows = await okxGet(credentials, '/api/v5/account/config');
  const cfg = configRows[0] || {};
  const perms = String(cfg.perm || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  if (perms.includes('trade') || perms.includes('withdraw') || (!perms.includes('read_only') && perms.length > 0)) {
    const err = new Error('Security check failed: OKX API key has trading or withdrawal permissions. Create a strictly Read-Only V5 key.');
    err.status = 400;
    throw err;
  }

  let balance = null;
  let equity = null;
  let currency = 'USDT';
  try {
    const balRows = await okxGet(credentials, '/api/v5/account/balance');
    const bal = balRows[0];
    if (bal) {
      equity = Number.isFinite(Number(bal.totalEq)) ? Number(Number(bal.totalEq).toFixed(2)) : null;
      const usdt = Array.isArray(bal.details) ? bal.details.find((d) => d.ccy === 'USDT') : null;
      if (usdt) {
        balance = Number.isFinite(Number(usdt.cashBal || usdt.eq)) ? Number(Number(usdt.cashBal || usdt.eq).toFixed(2)) : equity;
        currency = 'USDT';
      } else {
        balance = equity;
      }
    }
  } catch {}

  const uid = String(cfg.uid || cfg.mainUid || apiKey.slice(-8));
  return {
    accountIdentifier: uid,
    brokerName: 'OKX',
    platformName: credentials.environment === 'demo' ? 'OKX V5 Demo' : 'OKX V5 Live',
    currency,
    balance,
    equity,
    accountType: credentials.environment === 'demo' ? 'demo' : 'live',
    readOnlyVerified: true,
  };
}

function normalizePositionHistoryRow(row, timeZone = 'UTC') {
  const pair = normalizeSymbol(row.instId);
  const rawDir = String(row.direction || '').toLowerCase();
  const direction = rawDir === 'short' ? 'short' : 'long';
  const entry = Number(row.openAvgPx);
  const exitPrice = Number(row.closeAvgPx);
  const qty = Number(row.closeTotalPos || row.openMaxPos);
  const cTime = Number(row.cTime);
  const uTime = Number(row.uTime || row.cTime);
  const entryDateObj = new Date(cTime);
  const exitDateObj = new Date(uTime);
  if (Number.isNaN(entryDateObj.getTime())) return null;

  const localEntry = instruments.formatInZone(entryDateObj, timeZone);
  const localExit = Number.isNaN(exitDateObj.getTime()) ? null : instruments.formatInZone(exitDateObj, timeZone);
  const sessionInfo = localEntry.date && localEntry.time
    ? instruments.detectTradingSession(localEntry.date, localEntry.time, timeZone)
    : { session: null };
  const durationSeconds = Number.isFinite(cTime) && Number.isFinite(uTime) && uTime >= cTime
    ? Math.round((uTime - cTime) / 1000)
    : null;

  // OKX fee is negative for cost paid; fundingFee negative/positive
  const rawFee = Number(row.fee || 0);
  const commission = Number.isFinite(rawFee) ? Number(Math.abs(rawFee).toFixed(2)) : 0;
  const rawFunding = Number(row.fundingFee || 0);
  const swap = Number.isFinite(rawFunding) ? Number(rawFunding.toFixed(2)) : 0;
  const realizedNet = Number(row.realizedPnl);
  const grossRaw = Number(row.pnl);
  const pnl = Number.isFinite(realizedNet) ? Number(realizedNet.toFixed(2)) : (Number.isFinite(grossRaw) ? Number(grossRaw.toFixed(2)) : null);
  const grossPnl = Number.isFinite(grossRaw) ? Number(grossRaw.toFixed(2)) : (pnl !== null ? Number((pnl + commission - swap).toFixed(2)) : null);

  const posId = String(row.posId || '');
  const externalTicket = posId ? `${posId}_${uTime}` : `${pair}_${uTime}_${qty}`;

  return {
    externalSource: 'okx',
    externalTicket: externalTicket.slice(0, 64),
    positionId: posId || null,
    orderId: null,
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
    swap,
    otherFees: 0,
    pnl,
    pnlMode: pnl === null ? 'auto' : 'manual',
    date: localEntry.date,
    time: localEntry.time,
    exitDate: localExit ? localExit.date : null,
    exitTime: localExit ? localExit.time : null,
    tradeTimezone: timeZone,
    session: sessionInfo.session || null,
    sessionMode: sessionInfo.session ? 'auto' : null,
    durationSeconds,
    accountCurrency: String(row.ccy || 'USDT').toUpperCase(),
    pipsResult: null,
    tradeStatus: 'closed',
    brokerName: 'OKX',
    notes: `Synced from OKX V5 (${row.instType || 'SWAP'} pos #${posId || externalTicket})`,
    rawSourceJson: JSON.stringify(row).slice(0, 4000),
    _uTime: uTime,
  };
}

async function fetchHistory(credentials, options = {}) {
  const timeZone = instruments.isValidTimeZone(options.timeZone) ? options.timeZone : 'UTC';
  const accountInfo = await validateConnection(credentials);
  const cursorMs = options.cursor && Number.isFinite(Number(options.cursor)) ? Number(options.cursor) : null;
  const minMs = cursorMs ? Math.max(0, cursorMs - 10 * 60 * 1000) : 0;

  const trades = [];
  const warnings = [];
  let maxUTime = cursorMs || 0;
  let after = '';
  let pages = 0;
  let keepPaging = true;

  while (keepPaging && pages < 10) {
    const query = after ? `/api/v5/account/positions-history?limit=100&after=${encodeURIComponent(after)}` : '/api/v5/account/positions-history?limit=100';
    try {
      const rows = await okxGet(credentials, query);
      if (!rows.length) break;
      for (const r of rows) {
        const uTime = Number(r.uTime || r.cTime || 0);
        if (minMs && uTime && uTime < minMs) {
          keepPaging = false;
          continue;
        }
        const normalized = normalizePositionHistoryRow(r, timeZone);
        if (normalized && normalized.pair && normalized.entry && normalized.date) {
          if (normalized._uTime > maxUTime) maxUTime = normalized._uTime;
          const { _uTime, ...clean } = normalized;
          trades.push(clean);
        }
      }
      const lastUTime = rows[rows.length - 1]?.uTime;
      if (!lastUTime || rows.length < 100) break;
      after = String(lastUTime);
      pages += 1;
    } catch (err) {
      if (err && err.isExpired) throw err;
      warnings.push(`OKX positions-history warning: ${err.message}`);
      break;
    }
  }

  return {
    accountInfo,
    trades,
    nextCursor: maxUTime ? String(maxUTime) : (options.cursor || null),
    warnings,
  };
}

module.exports = {
  providerKey: 'okx',
  validateConnection,
  fetchHistory,
};
