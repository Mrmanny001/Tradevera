const instruments = require('../../public/instruments.js');

const DEFAULT_TIMEOUT_MS = 14000;

// Spotware cTrader Open API JSON WebSocket payloadType IDs (port 5036)
const PT = {
  APP_AUTH_REQ: 2100,
  APP_AUTH_RES: 2101,
  ACCOUNT_AUTH_REQ: 2102,
  ACCOUNT_AUTH_RES: 2103,
  TRADER_REQ: 2121,
  TRADER_RES: 2122,
  SYMBOLS_LIST_REQ: 2114,
  SYMBOLS_LIST_RES: 2115,
  DEAL_LIST_REQ: 2133,
  DEAL_LIST_RES: 2134,
  GET_ACCOUNTS_BY_TOKEN_REQ: 2149,
  GET_ACCOUNTS_BY_TOKEN_RES: 2150,
  ERROR_RES: 2142,
};

function getOAuthServerConfig() {
  const clientId = String(process.env.CTRADER_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.CTRADER_CLIENT_SECRET || '').trim();
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
  };
}

function buildOAuthAuthorizeUrl({ redirectUri, state }) {
  const cfg = getOAuthServerConfig();
  if (!cfg.configured) {
    throw new Error('CTRADER_CLIENT_ID and CTRADER_CLIENT_SECRET must be configured on the server to use 1-click cTrader OAuth.');
  }
  const url = new URL('https://id.ctrader.com/my/settings/openapi/grantingaccess/');
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', 'accounts');
  url.searchParams.set('product', 'web');
  if (state) url.searchParams.set('state', state);
  return url.toString();
}

async function exchangeOAuthCode({ code, redirectUri }) {
  const cfg = getOAuthServerConfig();
  if (!cfg.configured) {
    throw new Error('CTRADER_CLIENT_ID and CTRADER_CLIENT_SECRET are not configured.');
  }
  const url = new URL('https://openapi.ctrader.com/apps/token');
  url.searchParams.set('grant_type', 'authorization_code');
  url.searchParams.set('code', code);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('client_secret', cfg.clientSecret);
  const res = await fetch(url.toString(), { method: 'GET', signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.errorCode) {
    throw new Error(data.description || data.error_description || 'cTrader OAuth token exchange failed.');
  }
  return {
    accessToken: data.accessToken || data.access_token,
    refreshToken: data.refreshToken || data.refresh_token || null,
    expiresIn: data.expiresIn || data.expires_in || null,
  };
}

function getWsUrl(environment) {
  return environment === 'demo'
    ? 'wss://demo.ctraderapi.com:5036'
    : 'wss://live.ctraderapi.com:5036';
}

function resolveAppCredentials(credentials = {}) {
  const cfg = getOAuthServerConfig();
  const clientId = String(credentials.clientId || cfg.clientId || '').trim();
  const clientSecret = String(credentials.clientSecret || cfg.clientSecret || '').trim();
  return { clientId, clientSecret };
}

class CTraderWsSession {
  constructor(environment) {
    this.wsUrl = getWsUrl(environment);
    this.ws = null;
    this.pending = new Map();
    this.seq = 0;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        try { this.ws?.close(); } catch {}
        reject(new Error(`Timed out connecting to cTrader Open API (${this.wsUrl}).`));
      }, DEFAULT_TIMEOUT_MS);

      try {
        this.ws = new WebSocket(this.wsUrl);
      } catch (err) {
        clearTimeout(timer);
        reject(err);
        return;
      }

      this.ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      });

      this.ws.addEventListener('message', (event) => {
        let msg;
        try {
          msg = JSON.parse(String(event.data || '{}'));
        } catch {
          return;
        }
        const id = msg.clientMsgId;
        if (!id || !this.pending.has(id)) return;
        const { resolve: resFn, reject: rejFn, timer: msgTimer } = this.pending.get(id);
        clearTimeout(msgTimer);
        this.pending.delete(id);

        if (Number(msg.payloadType) === PT.ERROR_RES || msg.payload?.errorCode) {
          const code = String(msg.payload?.errorCode || '');
          const err = new Error(msg.payload?.description || `cTrader Open API error (${code || 'unknown'}).`);
          if (/INVALID_TOKEN|OA_AUTH|CH_ACCESS_TOKEN_INVALID|UNAUTHENTICATED/i.test(code)) {
            err.isExpired = true;
            err.status = 401;
          }
          rejFn(err);
        } else {
          resFn(msg.payload || {});
        }
      });

      this.ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error(`Could not connect to cTrader Open API at ${this.wsUrl}.`));
      });
    });
  }

  request(payloadType, payload = {}) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) {
        reject(new Error('cTrader WebSocket is not open.'));
        return;
      }
      const clientMsgId = `tv_${++this.seq}_${Date.now()}`;
      const timer = setTimeout(() => {
        this.pending.delete(clientMsgId);
        reject(new Error(`cTrader Open API request timed out (payloadType ${payloadType}).`));
      }, DEFAULT_TIMEOUT_MS);
      this.pending.set(clientMsgId, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ clientMsgId, payloadType, payload }));
    });
  }

  close() {
    for (const { timer, reject } of this.pending.values()) {
      clearTimeout(timer);
      reject(new Error('cTrader session closed.'));
    }
    this.pending.clear();
    try { this.ws?.close(); } catch {}
  }
}

async function openAuthenticatedSession(credentials) {
  const { clientId, clientSecret } = resolveAppCredentials(credentials);
  if (!clientId || !clientSecret) {
    throw new Error('cTrader Open API credentials (CTRADER_CLIENT_ID & CTRADER_CLIENT_SECRET) are required. Add them to your environment or paste them in the cTrader form.');
  }
  const accessToken = String(credentials.accessToken || '').trim();
  const ctidTraderAccountId = Number(credentials.ctidTraderAccountId || credentials.accountIdentifier);
  if (!accessToken) {
    throw new Error('Enter or authorize your cTrader OAuth Access Token (scope=accounts).');
  }

  const environment = credentials.environment === 'demo' ? 'demo' : 'live';
  const session = new CTraderWsSession(environment);
  await session.connect();

  try {
    await session.request(PT.APP_AUTH_REQ, { clientId, clientSecret });
    const acctListRes = await session.request(PT.GET_ACCOUNTS_BY_TOKEN_REQ, { accessToken });
    const accounts = Array.isArray(acctListRes.ctidTraderAccount) ? acctListRes.ctidTraderAccount : [];
    const matched = Number.isFinite(ctidTraderAccountId) && ctidTraderAccountId > 0
      ? accounts.find((a) => Number(a.ctidTraderAccountId) === ctidTraderAccountId)
      : accounts[0];

    if (!matched && Number.isFinite(ctidTraderAccountId) && ctidTraderAccountId > 0) {
      throw new Error(`cTrader account ${ctidTraderAccountId} was not authorized by this access token.`);
    }
    if (!matched) {
      throw new Error('No cTrader trading accounts were returned for this access token.');
    }

    const resolvedAccountId = Number(matched.ctidTraderAccountId);
    await session.request(PT.ACCOUNT_AUTH_REQ, {
      ctidTraderAccountId: resolvedAccountId,
      accessToken,
    });
    const traderRes = await session.request(PT.TRADER_REQ, { ctidTraderAccountId: resolvedAccountId });
    const trader = traderRes.trader || {};
    const moneyDigits = Number(trader.moneyDigits ?? 2);
    const scale = 10 ** moneyDigits;
    const balance = Number.isFinite(Number(trader.balance)) ? Number((Number(trader.balance) / scale).toFixed(2)) : null;

    return {
      session,
      resolvedAccountId,
      accounts,
      trader,
      accountInfo: {
        accountIdentifier: String(resolvedAccountId),
        brokerName: trader.brokerName || 'cTrader',
        platformName: matched.isLive === false || environment === 'demo' ? 'cTrader Open API (Demo)' : 'cTrader Open API (Live)',
        currency: 'USD',
        balance,
        equity: balance,
        leverage: trader.leverageInCents ? `1:${Math.round(Number(trader.leverageInCents) / 100)}` : null,
        accountType: matched.isLive === false || environment === 'demo' ? 'demo' : 'live',
        readOnlyVerified: true,
      },
    };
  } catch (err) {
    session.close();
    throw err;
  }
}

async function listAccountsForToken({ accessToken, environment = 'live', clientId, clientSecret }) {
  const appCreds = resolveAppCredentials({ clientId, clientSecret });
  if (!appCreds.clientId || !appCreds.clientSecret) {
    throw new Error('CTRADER_CLIENT_ID and CTRADER_CLIENT_SECRET must be configured.');
  }
  const session = new CTraderWsSession(environment);
  await session.connect();
  try {
    await session.request(PT.APP_AUTH_REQ, appCreds);
    const res = await session.request(PT.GET_ACCOUNTS_BY_TOKEN_REQ, { accessToken });
    return Array.isArray(res.ctidTraderAccount) ? res.ctidTraderAccount : [];
  } finally {
    session.close();
  }
}

async function validateConnection(credentials) {
  const { session, accountInfo } = await openAuthenticatedSession(credentials);
  session.close();
  return accountInfo;
}

function normalizeDeal(deal, symbolMap, currency, brokerName, timeZone = 'UTC') {
  const detail = deal.closePositionDetail;
  if (!detail) return null; // Closing deals contain full closePositionDetail (entryPrice, grossProfit, swap, commission)
  const symbolInfo = symbolMap.get(String(deal.symbolId)) || {};
  const pair = instruments.normalizeSymbol(symbolInfo.symbolName || `SYM_${deal.symbolId}`);
  const moneyDigits = Number(deal.moneyDigits ?? 2);
  const scale = 10 ** moneyDigits;

  // For a closing deal, tradeSide is the closing side (SELL closes BUY/long, BUY closes SELL/short)
  const closeSide = String(deal.tradeSide || '').toUpperCase();
  const direction = closeSide === 'BUY' ? 'short' : 'long';

  const entry = Number(detail.entryPrice);
  const exitPrice = Number(deal.executionPrice);
  const rawClosedVol = Number(detail.closedVolume ?? deal.filledVolume ?? deal.volume ?? 0);
  // Spotware encodes volume in cents of base unit (100,000 units * 100 = 10,000,000 for 1 FX standard lot)
  const lots = rawClosedVol > 0 ? Number((rawClosedVol / 10000000).toFixed(4)) : null;

  const grossPnl = Number.isFinite(Number(detail.grossProfit)) ? Number((Number(detail.grossProfit) / scale).toFixed(2)) : null;
  const rawComm = Number(detail.commission ?? deal.commission ?? 0) / scale;
  const rawSwap = Number(detail.swap ?? 0) / scale;
  const commission = Number(Math.abs(rawComm).toFixed(2));
  const swap = Number(rawSwap.toFixed(2));
  const netPnl = grossPnl !== null ? Number((grossPnl - commission + swap).toFixed(2)) : null;

  const execMs = Number(deal.executionTimestamp || deal.createTimestamp);
  const execDateObj = new Date(execMs);
  if (Number.isNaN(execDateObj.getTime())) return null;
  const localExit = instruments.formatInZone(execDateObj, timeZone);
  const sessionInfo = localExit.date && localExit.time
    ? instruments.detectTradingSession(localExit.date, localExit.time, timeZone)
    : { session: null };

  const spec = instruments.instrumentSpec(pair);
  const pipsResult = spec.known && spec.type === 'forex' && Number.isFinite(entry) && Number.isFinite(exitPrice) && spec.pipSize
    ? Number((((exitPrice - entry) * (direction === 'short' ? -1 : 1)) / spec.pipSize).toFixed(1))
    : null;

  const dealId = String(deal.dealId);
  return {
    externalSource: 'ctrader',
    externalTicket: dealId.slice(0, 64),
    orderId: deal.orderId ? String(deal.orderId) : null,
    positionId: deal.positionId ? String(deal.positionId) : null,
    pair,
    assetClass: spec.known ? spec.type : 'forex',
    direction,
    entry: Number.isFinite(entry) && entry > 0 ? Number(entry.toFixed(8)) : null,
    exitPrice: Number.isFinite(exitPrice) && exitPrice > 0 ? Number(exitPrice.toFixed(8)) : null,
    stopLoss: null,
    takeProfit: null,
    positionSize: lots,
    grossPnl,
    commission,
    swap,
    otherFees: 0,
    pnl: netPnl,
    pnlMode: netPnl === null ? 'auto' : 'manual',
    date: localExit.date,
    time: localExit.time,
    exitDate: localExit.date,
    exitTime: localExit.time,
    tradeTimezone: timeZone,
    session: sessionInfo.session || null,
    sessionMode: sessionInfo.session ? 'auto' : null,
    durationSeconds: null,
    accountCurrency: currency || 'USD',
    pipsResult,
    tradeStatus: 'closed',
    brokerName: brokerName || 'cTrader',
    notes: `Synced from cTrader Open API (deal #${dealId}, pos #${deal.positionId || '—'})`,
    rawSourceJson: JSON.stringify(deal).slice(0, 4000),
    _execMs: execMs,
  };
}

async function fetchHistory(credentials, options = {}) {
  const timeZone = instruments.isValidTimeZone(options.timeZone) ? options.timeZone : 'UTC';
  const { session, resolvedAccountId, accountInfo } = await openAuthenticatedSession(credentials);
  try {
    const symRes = await session.request(PT.SYMBOLS_LIST_REQ, { ctidTraderAccountId: resolvedAccountId });
    const symbolMap = new Map((Array.isArray(symRes.symbol) ? symRes.symbol : []).map((s) => [String(s.symbolId), s]));

    const nowMs = Date.now();
    const cursorMs = options.cursor && Number.isFinite(Number(options.cursor)) ? Number(options.cursor) : null;
    let fromMs = cursorMs ? Math.max(nowMs - 90 * 86400000, cursorMs - 300000) : (nowMs - 60 * 86400000);
    const trades = [];
    let maxMs = cursorMs || fromMs;

    // cTrader limits single ProtoOADealListReq windows cleanly when chunked at 7-day spans
    const chunkMs = 7 * 86400000;
    while (fromMs < nowMs) {
      const toMs = Math.min(nowMs, fromMs + chunkMs);
      const dealRes = await session.request(PT.DEAL_LIST_REQ, {
        ctidTraderAccountId: resolvedAccountId,
        fromTimestamp: fromMs,
        toTimestamp: toMs,
        maxRows: 500,
      });
      const deals = Array.isArray(dealRes.deal) ? dealRes.deal : [];
      for (const d of deals) {
        const normalized = normalizeDeal(d, symbolMap, accountInfo.currency, accountInfo.brokerName, timeZone);
        if (normalized && normalized.pair && normalized.entry && normalized.date) {
          if (normalized._execMs > maxMs) maxMs = normalized._execMs;
          const { _execMs, ...clean } = normalized;
          trades.push(clean);
        }
      }
      fromMs = toMs + 1;
    }

    return {
      accountInfo,
      trades,
      nextCursor: String(maxMs),
      warnings: [],
    };
  } finally {
    session.close();
  }
}

module.exports = {
  providerKey: 'ctrader',
  getOAuthServerConfig,
  buildOAuthAuthorizeUrl,
  exchangeOAuthCode,
  listAccountsForToken,
  validateConnection,
  fetchHistory,
};
