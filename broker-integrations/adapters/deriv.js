const instruments = require('../../public/instruments.js');

const DEFAULT_TIMEOUT_MS = 12000;

function resolveAppId(credentials) {
  const userAppId = String(credentials.appId || '').trim();
  if (/^\d{1,10}$/.test(userAppId)) return userAppId;
  const envAppId = String(process.env.DERIV_APP_ID || '').trim();
  return /^\d{1,10}$/.test(envAppId) ? envAppId : '1089';
}

function derivRpc(appId, requests) {
  return new Promise((resolve, reject) => {
    const wsUrl = `wss://ws.derivws.com/websockets/v3?app_id=${encodeURIComponent(appId)}`;
    let ws;
    let settled = false;
    let idx = 0;
    const results = [];

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { ws?.close(); } catch {}
      reject(new Error('Deriv WebSocket connection timed out. Check network access or try again.'));
    }, DEFAULT_TIMEOUT_MS);

    const finish = (err, data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws?.close(); } catch {}
      if (err) reject(err);
      else resolve(data);
    };

    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      finish(err);
      return;
    }

    ws.addEventListener('open', () => {
      try {
        ws.send(JSON.stringify(requests[0]));
      } catch (err) {
        finish(err);
      }
    });

    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(String(event.data || '{}'));
        if (msg.error) {
          const err = new Error(msg.error.message || 'Deriv API returned an error.');
          if (/InvalidToken|AuthorizationRequired|InvalidAppID/i.test(String(msg.error.code || ''))) {
            err.isExpired = true;
            err.status = 401;
          }
          finish(err);
          return;
        }
        results.push(msg);
        idx += 1;
        if (idx >= requests.length) {
          finish(null, results);
        } else {
          ws.send(JSON.stringify(requests[idx]));
        }
      } catch (err) {
        finish(err);
      }
    });

    ws.addEventListener('error', () => {
      finish(new Error('Could not establish WebSocket connection to Deriv (ws.derivws.com).'));
    });

    ws.addEventListener('close', (ev) => {
      if (!settled) {
        finish(new Error(`Deriv WebSocket closed unexpectedly (code ${ev.code || 1006}).`));
      }
    });
  });
}

function assertReadOnlyScopes(authPayload) {
  const scopes = Array.isArray(authPayload?.scopes) ? authPayload.scopes.map((s) => String(s).toLowerCase()) : [];
  if (!scopes.includes('read')) {
    const err = new Error('Security check failed: Deriv token must include the Read scope.');
    err.status = 400;
    throw err;
  }
  const privileged = scopes.filter((s) => ['trade', 'payments', 'admin'].includes(s));
  if (privileged.length) {
    const err = new Error(`Security check failed: Deriv token has privileged scope(s) (${privileged.join(', ')}). Generate a token with ONLY the Read scope checked.`);
    err.status = 400;
    throw err;
  }
}

async function validateConnection(credentials) {
  const apiToken = String(credentials.apiToken || '').trim();
  if (!apiToken) throw new Error('Enter your Deriv Read-Only API Token.');
  const appId = resolveAppId(credentials);
  const [authRes] = await derivRpc(appId, [{ authorize: apiToken }]);
  const auth = authRes.authorize || {};
  assertReadOnlyScopes(auth);
  return {
    accountIdentifier: String(auth.loginid || apiToken.slice(-6)),
    brokerName: 'Deriv',
    platformName: auth.is_virtual ? 'Deriv Demo WebSocket' : 'Deriv Live WebSocket',
    currency: String(auth.currency || 'USD').toUpperCase(),
    balance: Number.isFinite(Number(auth.balance)) ? Number(Number(auth.balance).toFixed(2)) : null,
    equity: Number.isFinite(Number(auth.balance)) ? Number(Number(auth.balance).toFixed(2)) : null,
    accountType: auth.is_virtual ? 'demo' : 'live',
    readOnlyVerified: true,
  };
}

function normalizeProfitRow(row, currency, timeZone = 'UTC') {
  const buyPrice = Number(row.buy_price);
  const sellPrice = Number(row.sell_price);
  const purchaseSec = Number(row.purchase_time);
  const sellSec = Number(row.sell_time || row.purchase_time);
  const entryDateObj = new Date(purchaseSec * 1000);
  const exitDateObj = new Date(sellSec * 1000);
  if (Number.isNaN(entryDateObj.getTime())) return null;

  const localEntry = instruments.formatInZone(entryDateObj, timeZone);
  const localExit = Number.isNaN(exitDateObj.getTime()) ? null : instruments.formatInZone(exitDateObj, timeZone);
  const sessionInfo = localEntry.date && localEntry.time
    ? instruments.detectTradingSession(localEntry.date, localEntry.time, timeZone)
    : { session: null };
  const durationSeconds = Number.isFinite(purchaseSec) && Number.isFinite(sellSec) && sellSec >= purchaseSec
    ? Math.round(sellSec - purchaseSec)
    : null;

  const shortcode = String(row.shortcode || '');
  const parts = shortcode.split('_');
  const rawSym = row.underlying_symbol || (parts[1] || 'DERIV');
  const pair = instruments.normalizeSymbol(rawSym) || String(rawSym).toUpperCase().slice(0, 40);
  const contractType = String(row.contract_type || parts[0] || '').toUpperCase();
  const direction = /PUT|MULTDOWN|SHORT|BEAR|FALL/i.test(contractType) ? 'short' : 'long';
  const netPnl = Number.isFinite(buyPrice) && Number.isFinite(sellPrice)
    ? Number((sellPrice - buyPrice).toFixed(2))
    : null;
  const contractId = String(row.contract_id || row.transaction_id || `${pair}_${sellSec}`);

  return {
    externalSource: 'deriv',
    externalTicket: contractId.slice(0, 64),
    orderId: row.transaction_id ? String(row.transaction_id) : null,
    positionId: row.contract_id ? String(row.contract_id) : null,
    pair,
    assetClass: instruments.instrumentSpec(pair).type || 'cfd',
    direction,
    entry: Number.isFinite(buyPrice) && buyPrice > 0 ? Number(buyPrice.toFixed(8)) : 1,
    exitPrice: Number.isFinite(sellPrice) && sellPrice >= 0 ? Number(sellPrice.toFixed(8)) : null,
    stopLoss: null,
    takeProfit: null,
    positionSize: 1,
    grossPnl: netPnl,
    commission: 0,
    swap: 0,
    otherFees: 0,
    pnl: netPnl,
    pnlMode: netPnl === null ? 'auto' : 'manual',
    date: localEntry.date,
    time: localEntry.time,
    exitDate: localExit ? localExit.date : null,
    exitTime: localExit ? localExit.time : null,
    tradeTimezone: timeZone,
    session: sessionInfo.session || null,
    sessionMode: sessionInfo.session ? 'auto' : null,
    durationSeconds,
    accountCurrency: currency || 'USD',
    pipsResult: null,
    tradeStatus: 'closed',
    brokerName: 'Deriv',
    notes: String(row.longcode || `Synced from Deriv (#${contractId})`).slice(0, 1000),
    rawSourceJson: JSON.stringify(row).slice(0, 4000),
    _sellSec: sellSec,
  };
}

async function fetchHistory(credentials, options = {}) {
  const apiToken = String(credentials.apiToken || '').trim();
  if (!apiToken) throw new Error('Enter your Deriv Read-Only API Token.');
  const appId = resolveAppId(credentials);
  const timeZone = instruments.isValidTimeZone(options.timeZone) ? options.timeZone : 'UTC';
  const cursorSec = options.cursor && Number.isFinite(Number(options.cursor)) ? Number(options.cursor) : null;
  const dateFrom = cursorSec ? Math.max(0, cursorSec - 300) : Math.floor((Date.now() - 90 * 86400000) / 1000);

  const [authRes, profitRes] = await derivRpc(appId, [
    { authorize: apiToken },
    { profit_table: 1, description: 1, limit: 500, offset: 0, sort: 'ASC', date_from: dateFrom },
  ]);

  const auth = authRes.authorize || {};
  assertReadOnlyScopes(auth);
  const currency = String(auth.currency || 'USD').toUpperCase();
  const accountInfo = {
    accountIdentifier: String(auth.loginid || apiToken.slice(-6)),
    brokerName: 'Deriv',
    platformName: auth.is_virtual ? 'Deriv Demo WebSocket' : 'Deriv Live WebSocket',
    currency,
    balance: Number.isFinite(Number(auth.balance)) ? Number(Number(auth.balance).toFixed(2)) : null,
    equity: Number.isFinite(Number(auth.balance)) ? Number(Number(auth.balance).toFixed(2)) : null,
    accountType: auth.is_virtual ? 'demo' : 'live',
    readOnlyVerified: true,
  };

  const txns = Array.isArray(profitRes.profit_table?.transactions) ? profitRes.profit_table.transactions : [];
  const trades = [];
  let maxSellSec = cursorSec || dateFrom;
  for (const row of txns) {
    const normalized = normalizeProfitRow(row, currency, timeZone);
    if (normalized && normalized.pair && normalized.date) {
      if (normalized._sellSec > maxSellSec) maxSellSec = normalized._sellSec;
      const { _sellSec, ...clean } = normalized;
      trades.push(clean);
    }
  }

  return {
    accountInfo,
    trades,
    nextCursor: String(maxSellSec),
    warnings: [],
  };
}

module.exports = {
  providerKey: 'deriv',
  validateConnection,
  fetchHistory,
};
