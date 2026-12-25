const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const optionalTradeColumns = [
  ['position_size', 'DECIMAL(20,8) NULL'],
  ['pnl', 'DECIMAL(20,8) NULL'],
  ['commission', 'DECIMAL(20,8) NULL'],
  ['swap', 'DECIMAL(20,8) NULL'],
  ['gross_pnl', 'DECIMAL(20,8) NULL'],
  ['pnl_mode', "ENUM('auto','manual') NULL"],
  ['quote_to_usd_rate', 'DECIMAL(20,8) NULL'],
  ['trading_session', "ENUM('sydney','tokyo','london','new_york','other') NULL"],
  ['session_mode', "ENUM('auto','manual') NULL"],
  ['trade_timezone', 'VARCHAR(64) NULL'],
  ['strategy', 'VARCHAR(160) NULL'],
  ['emotion', 'VARCHAR(40) NULL'],
  ['discipline', 'VARCHAR(60) NULL'],
  ['trade_time', 'TIME NULL'],
  ['price_mode', "ENUM('price','pips') NULL"],
  ['stop_loss_pips', 'DECIMAL(20,8) NULL'],
  ['take_profit_pips', 'DECIMAL(20,8) NULL'],
  ['external_source', 'VARCHAR(24) NULL'],
  ['external_account', 'VARCHAR(64) NULL'],
  ['external_ticket', 'VARCHAR(64) NULL'],
  ['account_id', 'BIGINT UNSIGNED NULL'],
  ['broker_name', 'VARCHAR(64) NULL'],
  ['asset_class', 'VARCHAR(24) NULL'],
  ['exit_date', 'DATE NULL'],
  ['exit_time', 'TIME NULL'],
  ['contract_size', 'DECIMAL(20,8) NULL'],
  ['other_fees', 'DECIMAL(20,8) NULL'],
  ['account_currency', 'VARCHAR(16) NULL'],
  ['pips_result', 'DECIMAL(20,4) NULL'],
  ['duration_seconds', 'INT UNSIGNED NULL'],
  ['order_id', 'VARCHAR(64) NULL'],
  ['position_id', 'VARCHAR(64) NULL'],
  ['trade_status', "ENUM('open','closed','partial','incomplete') NULL"],
  ['import_batch_id', 'BIGINT UNSIGNED NULL'],
  ['raw_source_json', 'TEXT NULL'],
];
const { createInMemoryDb } = require('./mock-db');
const instruments = require('./public/instruments.js');
const voiceNormalizer = require('./public/voice-normalizer.js');
const mt5 = require('./mt5-service');
const csvImport = require('./csv-import-service');
const brokerIntegrations = require('./broker-integrations');

let geminiAiClient = null;
function getGeminiClient() {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || /^(MY_GEMINI_API_KEY|YOUR_.*|<.*>|placeholder|changeme)$/i.test(apiKey)) {
    return null;
  }
  if (!geminiAiClient) {
    const { GoogleGenAI } = require('@google/genai');
    geminiAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return geminiAiClient;
}

const root = path.join(__dirname, 'public');
const requestedPort = Number(process.env.PORT);
const defaultAppPort = Number(process.env.DEFAULT_APP_PORT || 3000);
const nginxPort = Number(process.env.NGINX_PORT || 0);
const port = requestedPort && !(nginxPort && requestedPort === nginxPort && process.env.NODE_ENV !== 'production')
  ? requestedPort
  : defaultAppPort;
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

let db;
let usingMockDb = false;

function publicOrigin(req) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || req.headers.host;
  const proto = forwardedProto || (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host || '') ? 'http' : 'https');
  return `${proto}://${host}`;
}

function isPublicHttps(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const origin = String(req.headers.origin || '').trim().toLowerCase();
  const referer = String(req.headers.referer || '').trim().toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  return (
    proto === 'https' ||
    origin.startsWith('https://') ||
    referer.startsWith('https://') ||
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)
  );
}

function cookieAttributes(req, maxAge) {
  const attributes = [`Path=/`, `Max-Age=${maxAge}`, 'HttpOnly'];
  if (isPublicHttps(req)) attributes.push('SameSite=None', 'Secure', 'Partitioned');
  else attributes.push('SameSite=Lax');
  return attributes.join('; ');
}

function setCookie(res, req, name, value, maxAge) {
  res.setHeader('Set-Cookie', `${name}=${encodeURIComponent(value)}; ${cookieAttributes(req, maxAge)}`);
}

function isSameOrigin(req) {
  const origin = String(req.headers.origin || '').trim();
  return !origin || origin === publicOrigin(req);
}

function allowCrossOrigin(req, res, methods = 'GET, POST, OPTIONS') {
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');
}

function parseCookies(req) {
  return String(req.headers.cookie || '').split(';').reduce((cookies, part) => {
    const index = part.indexOf('=');
    if (index < 0) return cookies;
    cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
    return cookies;
  }, {});
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
  return true;
}

function redirect(res, location) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

function sendError(res, status, message) {
  return sendJson(res, status, { error: message });
}

function safeNext(value) {
  return ['/dashboard.html', '/analytics.html', '/journal.html', '/playbook.html', '/risk-tools.html', '/backtesting.html', '/broker-integration.html', '/import-trades.html', '/referrals.html', '/settings.html'].includes(value) ? value : '/dashboard.html';
}

function readBody(req, maxBytes = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}
function referralCodeForUser(userId) {
  return `TV${Number(userId).toString(36).toUpperCase()}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, encoded) {
  const [algorithm, salt, expectedHex] = String(encoded || '').split(':');
  if (algorithm !== 'scrypt' || !salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
}

function sessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function requestSessionToken(req) {
  const cookieToken = parseCookies(req).tj_session;
  if (cookieToken) return cookieToken;
  if (usingMockDb) {
    const auth = String(req.headers.authorization || '');
    if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  }
  return '';
}

async function createSession(req, res, userId) {
  const token = sessionToken();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
  await db.execute('INSERT INTO tj_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [tokenHash(token), userId, expiresAt]);
  setCookie(res, req, 'tj_session', token, 60 * 60 * 24 * 30);
  return token;
}

async function currentUser(req) {
  const token = requestSessionToken(req);
  if (!token) return null;
  const [rows] = await db.execute(`
    SELECT u.id, u.email, u.name, u.avatar_url, u.referral_code, u.reminder_enabled, u.reminder_hour, u.reminder_weekly_day, u.starting_balance, u.preferred_timezone, u.created_at
    FROM tj_sessions s JOIN tj_users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()
    LIMIT 1
  `, [tokenHash(token)]);
  return rows[0] || null;
}

function resolveUserBilling(user) {
  const plan = String(user?.plan_tier || user?.plan || 'Basic').trim() || 'Basic';
  const status = String(user?.subscription_status || user?.billing_status || 'Active').trim() || 'Active';
  const planLower = plan.toLowerCase();
  const statusLower = status.toLowerCase();
  const trialEndsAt = user?.trial_ends_at || null;
  const trialActive = trialEndsAt ? new Date(trialEndsAt).getTime() > Date.now() : false;
  const isPro =
    trialActive ||
    statusLower === 'trialing' ||
    statusLower === 'trial' ||
    ((planLower === 'pro' || planLower === 'pro_monthly' || planLower === 'pro_annual') &&
      (statusLower === 'active' || statusLower === 'trialing' || statusLower === 'trial' || statusLower === ''));
  return { plan, status, isPro: Boolean(isPro), trialEndsAt };
}

const VALID_SESSIONS = new Set(['sydney', 'tokyo', 'london', 'new_york', 'other']);
const tradeColumns = `id, pair, direction, entry, stop_loss, take_profit, exit_price, trade_date, trade_time, position_size, pnl, commission, swap, gross_pnl, pnl_mode, quote_to_usd_rate, trading_session, session_mode, trade_timezone, strategy, emotion, discipline, notes, planned_rr, realized_r, price_mode, stop_loss_pips, take_profit_pips, external_source, external_account, external_ticket, account_id, broker_name, asset_class, exit_date, exit_time, contract_size, other_fees, account_currency, pips_result, duration_seconds, order_id, position_id, trade_status, import_batch_id, raw_source_json, created_at`;

function safeParseJson(raw, fallback = null) {
  if (!raw || typeof raw !== 'string') return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}

function summarizeCurrencies(trades = [], accounts = [], activeAccount = null) {
  const set = new Set();
  if (activeAccount && activeAccount.currency) {
    set.add(String(activeAccount.currency).toUpperCase());
  }
  for (const t of trades) {
    if (t.accountCurrency) set.add(String(t.accountCurrency).toUpperCase());
    else if (t.pnl !== null && t.pnl !== undefined) set.add('USD');
  }
  if (!set.size && accounts.length === 1 && accounts[0].currency) {
    set.add(String(accounts[0].currency).toUpperCase());
  }
  const currencies = [...set];
  const primaryCurrency = currencies.length === 1 ? currencies[0] : (currencies.length > 1 ? 'MIXED' : 'USD');
  return {
    currencies,
    primaryCurrency,
    isMixedCurrency: currencies.length > 1,
  };
}

function formatTrade(row, imageStages = {}, voiceInfo = null, accountsById = null) {
  const realizedR = row.realized_r === null || row.realized_r === undefined ? null : Number(row.realized_r);
  const plannedRR = row.planned_rr === null || row.planned_rr === undefined ? null : Number(row.planned_rr);
  const date = row.trade_date instanceof Date ? row.trade_date.toISOString().slice(0, 10) : String(row.trade_date).slice(0, 10);
  const exitDate = row.exit_date ? (row.exit_date instanceof Date ? row.exit_date.toISOString().slice(0, 10) : String(row.exit_date).slice(0, 10)) : null;
  let outcome = 'open';
  if (row.trade_status === 'open') {
    outcome = 'open';
  } else if (realizedR !== null) {
    outcome = realizedR > 0.05 ? 'win' : realizedR < -0.05 ? 'loss' : 'breakeven';
  } else if (row.pnl !== null && row.pnl !== undefined && (row.exit_price !== null || row.trade_status === 'closed' || row.trade_status === 'partial' || row.external_source === 'csv')) {
    const p = Number(row.pnl);
    outcome = p > 0 ? 'win' : p < 0 ? 'loss' : 'breakeven';
  }
  const spec = instruments.instrumentSpec(row.pair);
  const accountId = row.account_id === null || row.account_id === undefined ? null : Number(row.account_id);
  const acct = accountId && accountsById ? accountsById.get(accountId) : null;
  const pipsResult = row.pips_result === null || row.pips_result === undefined ? null : Number(row.pips_result);
  return {
    id: row.id,
    pair: row.pair,
    direction: row.direction,
    entry: Number(row.entry),
    stopLoss: row.stop_loss === null || row.stop_loss === undefined ? null : Number(row.stop_loss),
    takeProfit: row.take_profit === null || row.take_profit === undefined ? null : Number(row.take_profit),
    exitPrice: row.exit_price === null || row.exit_price === undefined ? null : Number(row.exit_price),
    date,
    exitDate,
    notes: row.notes || '',
    positionSize: row.position_size === null || row.position_size === undefined ? null : Number(row.position_size),
    pnl: row.pnl === null || row.pnl === undefined ? null : Number(row.pnl),
    commission: row.commission === null || row.commission === undefined ? null : Number(row.commission),
    swap: row.swap === null || row.swap === undefined ? null : Number(row.swap),
    otherFees: row.other_fees === null || row.other_fees === undefined ? null : Number(row.other_fees),
    grossPnl: row.gross_pnl === null || row.gross_pnl === undefined ? null : Number(row.gross_pnl),
    pnlMode: row.pnl_mode || 'auto',
    quoteToUsdRate: row.quote_to_usd_rate === null || row.quote_to_usd_rate === undefined ? null : Number(row.quote_to_usd_rate),
    session: row.trading_session || null,
    sessionLabel: row.trading_session ? (instruments.SESSION_LABELS[row.trading_session] || row.trading_session) : null,
    sessionMode: row.session_mode || null,
    tradeTimezone: row.trade_timezone || null,
    strategy: row.strategy || '',
    emotion: row.emotion || '',
    discipline: row.discipline || '',
    time: row.trade_time ? String(row.trade_time).slice(0, 5) : '',
    exitTime: row.exit_time ? String(row.exit_time).slice(0, 5) : '',
    plannedRR,
    realizedR,
    priceMode: row.price_mode || 'price',
    pipUnit: spec.unit,
    pipsResult,
    stopLossPips: row.stop_loss_pips === null || row.stop_loss_pips === undefined ? null : Number(row.stop_loss_pips),
    takeProfitPips: row.take_profit_pips === null || row.take_profit_pips === undefined ? null : Number(row.take_profit_pips),
    outcome,
    beforeImage: Boolean(imageStages.before),
    afterImage: Boolean(imageStages.after),
    voiceNote: Boolean(voiceInfo),
    voiceDurationSeconds: voiceInfo && voiceInfo.durationSeconds !== null && voiceInfo.durationSeconds !== undefined ? Number(voiceInfo.durationSeconds) : null,
    voiceTranscript: voiceInfo && voiceInfo.transcript ? String(voiceInfo.transcript) : '',
    externalSource: row.external_source || null,
    externalAccount: row.external_account || null,
    externalTicket: row.external_ticket || null,
    accountId,
    accountName: acct ? acct.name : (row.external_account || null),
    brokerName: row.broker_name || (acct ? acct.broker_name : null),
    assetClass: row.asset_class || spec.type || 'custom',
    contractSize: row.contract_size === null || row.contract_size === undefined ? null : Number(row.contract_size),
    accountCurrency: row.account_currency || (acct ? acct.currency : 'USD'),
    durationSeconds: row.duration_seconds === null || row.duration_seconds === undefined ? null : Number(row.duration_seconds),
    orderId: row.order_id || null,
    positionId: row.position_id || null,
    tradeStatus: row.trade_status || (outcome === 'open' ? 'open' : 'closed'),
    importBatchId: row.import_batch_id === null || row.import_batch_id === undefined ? null : Number(row.import_batch_id),
    rawSource: safeParseJson(row.raw_source_json, null),
    createdAt: row.created_at,
  };
}

function instrumentSpec(pair) {
  const spec = instruments.instrumentSpec(pair);
  return { size: spec.pipSize, decimals: spec.decimals, unit: spec.unit };
}

function roundPrice(value) {
  return Number(Number(value).toFixed(8));
}

const usdRatesCache = { rates: {}, fetchedAt: 0, lastAttemptAt: 0, updatedAt: null, source: 'unavailable' };

async function getUsdRatesMap(forceRefresh = false) {
  const TTL_MS = 6 * 60 * 60 * 1000;
  const MIN_RETRY_MS = 15 * 1000;
  const cacheFresh = Date.now() - usdRatesCache.fetchedAt < TTL_MS && Object.keys(usdRatesCache.rates).length;
  if (!forceRefresh && cacheFresh) {
    return { rates: usdRatesCache.rates, source: usdRatesCache.source, updatedAt: usdRatesCache.updatedAt };
  }
  if (forceRefresh && Date.now() - usdRatesCache.lastAttemptAt < MIN_RETRY_MS && Object.keys(usdRatesCache.rates).length) {
    return { rates: usdRatesCache.rates, source: usdRatesCache.source, updatedAt: usdRatesCache.updatedAt };
  }
  usdRatesCache.lastAttemptAt = Date.now();
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: AbortSignal.timeout(3500),
    });
    if (response.ok) {
      const data = await response.json();
      if (data && data.result !== 'error' && data.rates && typeof data.rates === 'object') {
        usdRatesCache.rates = { USD: 1, ...data.rates };
        usdRatesCache.fetchedAt = Date.now();
        usdRatesCache.updatedAt = data.time_last_update_utc || new Date().toISOString();
        usdRatesCache.source = 'open-er-api';
        return { rates: usdRatesCache.rates, source: usdRatesCache.source, updatedAt: usdRatesCache.updatedAt };
      }
    }
  } catch {}
  try {
    const response = await fetch('https://api.frankfurter.app/latest?from=USD', {
      signal: AbortSignal.timeout(2500),
    });
    if (response.ok) {
      const data = await response.json();
      if (data && data.rates && typeof data.rates === 'object') {
        usdRatesCache.rates = { USD: 1, ...data.rates };
        usdRatesCache.fetchedAt = Date.now();
        usdRatesCache.updatedAt = data.date || new Date().toISOString();
        usdRatesCache.source = 'frankfurter';
        return { rates: usdRatesCache.rates, source: usdRatesCache.source, updatedAt: usdRatesCache.updatedAt };
      }
    }
  } catch {}
  return { rates: usdRatesCache.rates, source: usdRatesCache.source, updatedAt: usdRatesCache.updatedAt };
}

function optionalNumber(value) {
  return value === '' || value === null || value === undefined ? null : Number(value);
}

function parseTradePayload(body, ratesMap = {}, options = {}) {
  const allowNullStopLoss = Boolean(options.allowNullStopLoss);
  const pair = String(body.pair || '').trim().toUpperCase();
  const direction = body.direction === 'short' ? 'short' : body.direction === 'long' ? 'long' : '';
  const priceMode = body.priceMode === 'pips' ? 'pips' : 'price';
  const entry = Number(body.entry);
  const stopLossPips = optionalNumber(body.stopLossPips);
  const takeProfitPips = optionalNumber(body.takeProfitPips);
  const spec = instrumentSpec(pair);
  let stopLoss = optionalNumber(body.stopLoss);
  let takeProfit = optionalNumber(body.takeProfit);
  if (priceMode === 'pips') {
    if (!Number.isFinite(stopLossPips) || stopLossPips <= 0) throw new Error(`Enter a positive stop-loss distance in ${spec.unit}.`);
    if (takeProfitPips !== null && (!Number.isFinite(takeProfitPips) || takeProfitPips <= 0)) throw new Error(`Take-profit distance must be positive ${spec.unit}.`);
    stopLoss = roundPrice(entry + (direction === 'short' ? 1 : -1) * stopLossPips * spec.size);
    takeProfit = takeProfitPips === null ? null : roundPrice(entry + (direction === 'short' ? -1 : 1) * takeProfitPips * spec.size);
  }
  const exitPrice = optionalNumber(body.exitPrice);
  const date = String(body.date || '').slice(0, 10);
  const notes = String(body.notes || '').trim().slice(0, 5000);
  const positionSize = optionalNumber(body.positionSize);
  const manualPnl = optionalNumber(body.pnl);
  const commission = optionalNumber(body.commission);
  const swap = optionalNumber(body.swap);
  const quoteToUsdRateInput = optionalNumber(body.quoteToUsdRate);
  const requestedPnlMode = body.pnlMode === 'auto' ? 'auto' : body.pnlMode === 'manual' ? 'manual' : (manualPnl !== null ? 'manual' : 'auto');
  const strategy = String(body.strategy || '').trim().slice(0, 160);
  const emotion = String(body.emotion || '').trim().slice(0, 40);
  const discipline = String(body.discipline || '').trim().slice(0, 60);
  const time = String(body.time || '').trim();
  const tradeTimezoneRaw = String(body.tradeTimezone || '').trim();
  const tradeTimezone = tradeTimezoneRaw && instruments.isValidTimeZone(tradeTimezoneRaw) ? tradeTimezoneRaw : 'UTC';
  const requestedSession = String(body.session || '').trim().toLowerCase();
  const requestedSessionMode = body.sessionMode === 'manual' ? 'manual' : body.sessionMode === 'auto' ? 'auto' : (requestedSession ? 'manual' : 'auto');

  if (!pair || pair.length > 40) throw new Error('Enter a pair or symbol up to 40 characters.');
  if (!direction) throw new Error('Choose a trade direction.');
  if (!Number.isFinite(entry)) throw new Error('Enter a valid entry price.');
  if (stopLoss === null) {
    if (!allowNullStopLoss) throw new Error('Enter an entry price and stop loss.');
  } else {
    if (!Number.isFinite(stopLoss)) throw new Error('Enter a valid stop loss.');
    if (entry === stopLoss) throw new Error('Entry and stop loss must be different.');
    if (direction === 'long' && stopLoss >= entry) throw new Error('For a long trade, stop loss must be below entry.');
    if (direction === 'short' && stopLoss <= entry) throw new Error('For a short trade, stop loss must be above entry.');
  }
  if (takeProfit !== null && !Number.isFinite(takeProfit)) throw new Error('Take profit must be a valid number.');
  if (takeProfit !== null && ((direction === 'long' && takeProfit <= entry) || (direction === 'short' && takeProfit >= entry))) throw new Error('Take profit must be beyond entry in the trade direction.');
  if (exitPrice !== null && !Number.isFinite(exitPrice)) throw new Error('Exit price must be a valid number.');
  if (positionSize !== null && (!Number.isFinite(positionSize) || positionSize < 0)) throw new Error('Position size must be a valid non-negative number.');
  if (manualPnl !== null && !Number.isFinite(manualPnl)) throw new Error('P&L must be a valid number.');
  if (commission !== null && (!Number.isFinite(commission) || commission < 0)) throw new Error('Commission must be zero or a positive number.');
  if (swap !== null && !Number.isFinite(swap)) throw new Error('Swap must be a valid number.');
  if (quoteToUsdRateInput !== null && (!Number.isFinite(quoteToUsdRateInput) || quoteToUsdRateInput <= 0)) throw new Error('Quote-to-USD rate must be a positive number.');
  if (time && !/^\d{2}:\d{2}$/.test(time)) throw new Error('Trade time must use HH:MM format.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Choose a valid trade date.');

  let pnl = manualPnl;
  let grossPnl = optionalNumber(body.grossPnl);
  let quoteToUsdRate = quoteToUsdRateInput;
  const pnlMode = requestedPnlMode;

  if (pnlMode === 'auto') {
    if (exitPrice !== null && positionSize !== null && positionSize > 0) {
      const calc = instruments.calculateTradePnl({
        pair,
        direction,
        entry,
        exitPrice,
        positionSize,
        commission: commission ?? 0,
        swap: swap ?? 0,
        quoteToUsdRate: quoteToUsdRateInput,
        ratesMap,
      });
      if (calc.calculable) {
        pnl = calc.netPnl;
        grossPnl = calc.grossPnl;
        quoteToUsdRate = calc.quoteToUsdRate;
      } else if (calc.reason === 'needs_rate') {
        if (manualPnl !== null) {
          pnl = manualPnl;
        } else {
          throw new Error(`Enter a Quote-to-USD conversion rate for ${calc.spec.quote}/USD to auto-calculate P&L, or switch to manual P&L.`);
        }
      } else if (calc.reason === 'unknown_instrument') {
        if (manualPnl !== null) {
          pnl = manualPnl;
        } else {
          throw new Error(`Automatic P&L is unavailable for ${pair}; switch to manual P&L to enter it directly.`);
        }
      }
    } else {
      pnl = manualPnl;
      grossPnl = null;
    }
  }
  const otherFees = optionalNumber(body.otherFees);
  if (otherFees !== null && (!Number.isFinite(otherFees) || otherFees < 0)) throw new Error('Other fees must be zero or a positive number.');
  if (pnlMode !== 'auto' && grossPnl === null && pnl !== null && (commission !== null || swap !== null || otherFees !== null)) {
    grossPnl = Number((pnl + (commission ?? 0) - (swap ?? 0) + (otherFees ?? 0)).toFixed(2));
  }

  let tradingSession = null;
  let sessionMode = null;
  if (requestedSessionMode === 'manual') {
    if (requestedSession) {
      if (!VALID_SESSIONS.has(requestedSession)) throw new Error('Choose a valid trading session.');
      tradingSession = requestedSession;
      sessionMode = 'manual';
    }
  } else if (time) {
    const detected = instruments.detectTradingSession(date, time, tradeTimezone);
    tradingSession = detected.session;
    sessionMode = 'auto';
  } else if (requestedSession) {
    if (!VALID_SESSIONS.has(requestedSession)) throw new Error('Choose a valid trading session.');
    tradingSession = requestedSession;
    sessionMode = 'manual';
  }

  const risk = stopLoss === null ? null : Math.abs(entry - stopLoss);
  const plannedRR = risk && takeProfit !== null ? Math.abs(takeProfit - entry) / risk : null;
  const realizedR = risk && exitPrice !== null ? ((exitPrice - entry) * (direction === 'short' ? -1 : 1)) / risk : null;

  const accountId = body.accountId !== undefined && body.accountId !== null && body.accountId !== '' && Number.isInteger(Number(body.accountId)) && Number(body.accountId) > 0
    ? Number(body.accountId)
    : null;
  const exitDateRaw = String(body.exitDate || '').slice(0, 10);
  const exitDate = /^\d{4}-\d{2}-\d{2}$/.test(exitDateRaw) ? exitDateRaw : null;
  const exitTimeRaw = String(body.exitTime || '').trim();
  const exitTime = /^\d{2}:\d{2}$/.test(exitTimeRaw) ? exitTimeRaw : null;
  const contractSizeRaw = optionalNumber(body.contractSize);
  const contractSize = contractSizeRaw !== null && Number.isFinite(contractSizeRaw) && contractSizeRaw > 0 ? contractSizeRaw : null;
  const accountCurrency = body.accountCurrency ? String(body.accountCurrency).trim().toUpperCase().slice(0, 12) : null;
  const pipsResultRaw = optionalNumber(body.pipsResult);
  const pipsResult = pipsResultRaw !== null && Number.isFinite(pipsResultRaw) ? Number(pipsResultRaw.toFixed(4)) : null;
  const durationSecondsRaw = optionalNumber(body.durationSeconds);
  const durationSeconds = durationSecondsRaw !== null && Number.isFinite(durationSecondsRaw) && durationSecondsRaw >= 0 ? Math.round(durationSecondsRaw) : null;
  const tradeStatus = ['open', 'closed', 'partial', 'incomplete'].includes(body.tradeStatus) ? body.tradeStatus : null;

  return {
    pair,
    direction,
    entry,
    stopLoss,
    takeProfit,
    exitPrice,
    date,
    time: time || null,
    exitDate,
    exitTime,
    positionSize,
    pnl,
    commission,
    swap,
    otherFees,
    grossPnl,
    pnlMode,
    quoteToUsdRate,
    tradingSession,
    sessionMode,
    tradeTimezone: tradingSession ? tradeTimezone : null,
    strategy,
    emotion,
    discipline,
    notes,
    plannedRR,
    realizedR,
    priceMode,
    stopLossPips: priceMode === 'pips' ? stopLossPips : null,
    takeProfitPips: priceMode === 'pips' ? takeProfitPips : null,
    accountId,
    brokerName: body.brokerName ? String(body.brokerName).trim().slice(0, 64) : null,
    assetClass: body.assetClass ? String(body.assetClass).trim().toLowerCase().slice(0, 24) : null,
    contractSize,
    accountCurrency,
    pipsResult,
    durationSeconds,
    orderId: body.orderId ? String(body.orderId).trim().slice(0, 64) : null,
    positionId: body.positionId ? String(body.positionId).trim().slice(0, 64) : null,
    tradeStatus,
    rawSourceJson: body.rawSource ? JSON.stringify(body.rawSource).slice(0, 4000) : null,
  };
}

async function requireUser(req, res) {
  const user = await currentUser(req);
  if (!user) {
    sendJson(res, 401, { error: 'Your session has expired. Please sign in again.' });
    return null;
  }
  return user;
}

async function handleReminderApi(req, res, pathname) {
  if (pathname !== '/api/reminders/status' || req.method !== 'GET') return false;
  const user = await requireUser(req, res);
  if (!user) return true;
  const [rows] = await db.execute(`
    SELECT t.id, t.pair, t.trade_date, t.trade_time,
           CASE WHEN a.trade_id IS NULL THEN 1 ELSE 0 END AS missing_after_image
    FROM tj_trades t
    LEFT JOIN (
      SELECT DISTINCT trade_id FROM tj_trade_images WHERE user_id = ? AND stage = 'after'
    ) a ON a.trade_id = t.id
    WHERE t.user_id = ? AND t.realized_r IS NULL
    ORDER BY t.trade_date ASC, t.id ASC
  `, [user.id, user.id]);
  const [missingRows] = await db.execute(`
    SELECT COUNT(*) AS total FROM tj_trades t
    LEFT JOIN (
      SELECT DISTINCT trade_id FROM tj_trade_images WHERE user_id = ? AND stage = 'after'
    ) a ON a.trade_id = t.id
    WHERE t.user_id = ? AND a.trade_id IS NULL AND t.trade_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
  `, [user.id, user.id]);
  const trades = rows.map((row) => ({ id: row.id, pair: row.pair, date: String(row.trade_date).slice(0, 10), time: row.trade_time || null, missingAfterImage: Boolean(row.missing_after_image) }));
  sendJson(res, 200, { openTrades: trades, openCount: trades.length, missingAfterCount: Number(missingRows[0]?.total || 0) });
  return true;
}
function buildEquityAnalytics({ closedTrades, user, params, activeAccount = null }) {
  const rawPeriod = String(params.get('period') || 'overall').toLowerCase();
  const period = ['daily', 'weekly', 'overall'].includes(rawPeriod) ? rawPeriod : 'overall';
  const requestedTz = String(params.get('tz') || '').trim();
  const userTz = String(user.preferred_timezone || '').trim();
  const displayTz = instruments.isValidTimeZone(requestedTz)
    ? requestedTz
    : (instruments.isValidTimeZone(userTz) ? userTz : 'UTC');

  const startingBalance = activeAccount && activeAccount.starting_balance !== null && activeAccount.starting_balance !== undefined
    ? Number(activeAccount.starting_balance)
    : (user.starting_balance !== null && user.starting_balance !== undefined ? Number(user.starting_balance) : null);
  const baseBalance = startingBalance ?? 0;

  const events = closedTrades
    .map((trade) => {
      const sourceTz = trade.tradeTimezone && instruments.isValidTimeZone(trade.tradeTimezone)
        ? trade.tradeTimezone
        : displayTz;
      const conv = instruments.convertTradeTimestamp(trade.date, trade.time, sourceTz, displayTz);
      if (!conv) return null;
      return {
        id: trade.id,
        pair: trade.pair,
        direction: trade.direction,
        pnl: trade.pnl,
        realizedR: trade.realizedR,
        utcMs: conv.utcMs,
        localDate: conv.localDate,
        localTime: conv.localTime,
        localWeekStart: conv.localWeekStart,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.utcMs - b.utcMs || a.id - b.id);

  const activeDays = [...new Set(events.map((e) => e.localDate))].sort();
  const activeWeeks = [...new Set(events.map((e) => e.localWeekStart))].sort();
  const todayDate = instruments.formatInZone(new Date(), displayTz).date;
  const currentWeekStart = instruments.getMondayOfDate(todayDate);

  let selectedDate = null;
  let selectedWeekStart = null;
  let selectedWeekEnd = null;
  let prevPeriodKey = null;
  let nextPeriodKey = null;
  let priorEvents = [];
  let periodEvents = events;

  if (period === 'daily') {
    const reqDate = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : null;
    selectedDate = reqDate || (activeDays.includes(todayDate) ? todayDate : (activeDays[activeDays.length - 1] || todayDate));
    priorEvents = events.filter((e) => e.localDate < selectedDate);
    periodEvents = events.filter((e) => e.localDate === selectedDate);
    prevPeriodKey = instruments.shiftDateStr(selectedDate, -1);
    nextPeriodKey = instruments.shiftDateStr(selectedDate, 1);
  } else if (period === 'weekly') {
    const rawWeek = /^\d{4}-\d{2}-\d{2}$/.test(params.get('week') || '')
      ? instruments.getMondayOfDate(params.get('week'))
      : null;
    selectedWeekStart = rawWeek || (activeWeeks.includes(currentWeekStart) ? currentWeekStart : (activeWeeks[activeWeeks.length - 1] || currentWeekStart));
    selectedWeekEnd = instruments.shiftDateStr(selectedWeekStart, 6);
    priorEvents = events.filter((e) => e.localWeekStart < selectedWeekStart);
    periodEvents = events.filter((e) => e.localWeekStart === selectedWeekStart);
    prevPeriodKey = instruments.shiftDateStr(selectedWeekStart, -7);
    nextPeriodKey = instruments.shiftDateStr(selectedWeekStart, 7);
  }

  const hasAnyPnl = events.some((e) => e.pnl !== null);
  const priorPnlSum = priorEvents.reduce((sum, e) => sum + (e.pnl ?? 0), 0);
  const priorRSum = priorEvents.reduce((sum, e) => sum + (e.realizedR ?? 0), 0);
  const startingEquity = Number((baseBalance + priorPnlSum).toFixed(2));
  const startingR = Number(priorRSum.toFixed(4));

  let runningEquity = startingEquity;
  let runningR = startingR;
  let peakEquity = startingEquity;
  let peakR = startingR;
  let periodPnlSum = 0;
  let periodRSum = 0;
  let periodPnlCount = 0;
  let periodRCount = 0;

  const points = [];
  if (periodEvents.length > 0) {
    points.push({
      isBaseline: true,
      tradeId: null,
      label: 'Start',
      date: period === 'daily' ? selectedDate : (period === 'weekly' ? selectedWeekStart : periodEvents[0].localDate),
      time: '',
      pair: null,
      direction: null,
      tradePnl: null,
      tradeR: null,
      cumulativeEquity: startingEquity,
      cumulativeR: startingR,
      drawdownUsd: 0,
      drawdownPct: 0,
      drawdownR: 0,
    });
    for (const ev of periodEvents) {
      if (ev.pnl !== null) {
        runningEquity += ev.pnl;
        periodPnlSum += ev.pnl;
        periodPnlCount += 1;
      }
      if (ev.realizedR !== null) {
        runningR += ev.realizedR;
        periodRSum += ev.realizedR;
        periodRCount += 1;
      }
      if (runningEquity > peakEquity) peakEquity = runningEquity;
      if (runningR > peakR) peakR = runningR;
      const ddUsd = Number((-Math.max(0, peakEquity - runningEquity)).toFixed(2));
      const ddPct = peakEquity > 0 ? Number(((-Math.max(0, peakEquity - runningEquity) / peakEquity) * 100).toFixed(2)) : null;
      const ddR = Number((-Math.max(0, peakR - runningR)).toFixed(4));
      points.push({
        isBaseline: false,
        tradeId: ev.id,
        label: ev.localTime ? `${ev.localDate} ${ev.localTime}` : ev.localDate,
        date: ev.localDate,
        time: ev.localTime,
        pair: ev.pair,
        direction: ev.direction,
        tradePnl: ev.pnl,
        tradeR: ev.realizedR,
        cumulativeEquity: Number(runningEquity.toFixed(2)),
        cumulativeR: Number(runningR.toFixed(4)),
        drawdownUsd: ddUsd,
        drawdownPct: ddPct,
        drawdownR: ddR,
      });
    }
  }

  const netPnl = periodPnlCount > 0 ? Number(periodPnlSum.toFixed(2)) : (hasAnyPnl ? 0 : null);
  const endingEquity = Number((startingEquity + (netPnl ?? 0)).toFixed(2));
  const netR = Number(periodRSum.toFixed(4));
  const endingR = Number((startingR + netR).toFixed(4));
  const equityValues = points.length ? points.map((p) => p.cumulativeEquity) : [startingEquity];
  const rValues = points.length ? points.map((p) => p.cumulativeR) : [startingR];
  const highestEquity = Number(Math.max(...equityValues).toFixed(2));
  const lowestEquity = Number(Math.min(...equityValues).toFixed(2));
  const highestR = Number(Math.max(...rValues).toFixed(4));
  const lowestR = Number(Math.min(...rValues).toFixed(4));
  const pctChange = startingBalance !== null && startingEquity > 0 && netPnl !== null
    ? Number(((netPnl / startingEquity) * 100).toFixed(2))
    : null;

  return {
    period,
    timezone: displayTz,
    startingBalanceConfigured: startingBalance !== null,
    startingBalance,
    selectedDate,
    selectedWeekStart,
    selectedWeekEnd,
    prevPeriodKey,
    nextPeriodKey,
    todayDate,
    currentWeekStart,
    latestActiveDate: activeDays[activeDays.length - 1] || null,
    latestActiveWeek: activeWeeks[activeWeeks.length - 1] || null,
    activeDaysCount: activeDays.length,
    activeWeeksCount: activeWeeks.length,
    summary: {
      tradeCount: periodEvents.length,
      pnlTradeCount: periodPnlCount,
      rTradeCount: periodRCount,
      hasPnl: periodPnlCount > 0 || hasAnyPnl,
      startingEquity,
      endingEquity,
      netPnl,
      pctChange,
      highestEquity,
      lowestEquity,
      startingR,
      endingR,
      netR,
      highestR,
      lowestR,
    },
    points,
  };
}

async function loadUserAccountsMap(userId) {
  const [accountRows] = await db.execute(
    'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE user_id = ? ORDER BY created_at ASC, id ASC',
    [userId],
  );
  const byId = new Map();
  accountRows.forEach((a) => byId.set(Number(a.id), a));
  return { accountRows, byId };
}

function parseAccountFilterClause(accountParam, conditions, values) {
  const raw = String(accountParam || 'all').trim().toLowerCase();
  if (!raw || raw === 'all') return { mode: 'all', accountId: null };
  if (raw === 'manual' || raw === 'unassigned') {
    conditions.push('account_id IS NULL');
    return { mode: 'manual', accountId: null };
  }
  const num = Number(raw);
  if (Number.isInteger(num) && num > 0) {
    conditions.push('account_id = ?');
    values.push(num);
    return { mode: 'account', accountId: num };
  }
  return { mode: 'all', accountId: null };
}

async function handleDashboardApi(req, res, pathname, url) {
  if (pathname !== '/api/dashboard/stats' || req.method !== 'GET') return false;
  const user = await requireUser(req, res);
  if (!user) return true;
  const params = url.searchParams;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(params.get('from') || '') ? params.get('from') : null;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(params.get('to') || '') ? params.get('to') : null;
  const month = /^\d{4}-\d{2}$/.test(params.get('month') || '') ? params.get('month') : new Date().toISOString().slice(0, 7);
  const conditions = ['user_id = ?']; const values = [user.id];
  if (from) { conditions.push('trade_date >= ?'); values.push(from); }
  if (to) { conditions.push('trade_date <= ?'); values.push(to); }
  const acctFilter = parseAccountFilterClause(params.get('accountId'), conditions, values);
  const { accountRows, byId } = await loadUserAccountsMap(user.id);
  const activeAccount = acctFilter.accountId ? (byId.get(acctFilter.accountId) || null) : null;
  const [rows] = await db.execute(`SELECT ${tradeColumns} FROM tj_trades WHERE ${conditions.join(' AND ')} ORDER BY trade_date ASC, id ASC`, values);
  const trades = rows.map((row) => formatTrade(row, {}, null, byId));
  const currencyInfo = summarizeCurrencies(trades, accountRows, activeAccount);
  const closed = trades.filter((trade) => trade.outcome !== 'open');
  const wins = closed.filter((trade) => trade.outcome === 'win').length;
  const losses = closed.filter((trade) => trade.outcome === 'loss').length;
  const rClosed = closed.filter((trade) => trade.realizedR !== null);
  const totalR = rClosed.reduce((sum, trade) => sum + trade.realizedR, 0);
  const pnlTrades = closed.filter((trade) => trade.pnl !== null);
  const netPnl = pnlTrades.length ? Number(pnlTrades.reduce((sum, trade) => sum + trade.pnl, 0).toFixed(2)) : null;
  const planned = trades.filter((trade) => trade.plannedRR !== null);
  let cumulativeR = 0;
  const equityCurve = rClosed.map((trade) => ({ date: trade.date, cumulativeR: Number((cumulativeR += trade.realizedR).toFixed(4)) }));
  const equityAnalytics = buildEquityAnalytics({ closedTrades: closed, user, params, activeAccount });
  const pairs = new Map(); trades.forEach((trade) => pairs.set(trade.pair, (pairs.get(trade.pair) || 0) + 1));
  const topPairs = [...pairs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([pair, count]) => ({ pair, count }));
  const sessionStatsMap = new Map();
  ['sydney', 'tokyo', 'london', 'new_york', 'other'].forEach((key) => {
    sessionStatsMap.set(key, { session: key, label: instruments.SESSION_LABELS[key], trades: 0, closedTrades: 0, wins: 0, losses: 0, netR: 0, netPnl: 0, hasPnl: false });
  });
  trades.forEach((trade) => {
    if (!trade.session || !sessionStatsMap.has(trade.session)) return;
    const s = sessionStatsMap.get(trade.session);
    s.trades += 1;
    if (trade.outcome !== 'open') {
      s.closedTrades += 1;
      if (trade.outcome === 'win') s.wins += 1;
      if (trade.outcome === 'loss') s.losses += 1;
      if (trade.realizedR !== null) s.netR += trade.realizedR;
      if (trade.pnl !== null) {
        s.netPnl += trade.pnl;
        s.hasPnl = true;
      }
    }
  });
  const sessionBreakdown = [...sessionStatsMap.values()].map((s) => ({
    session: s.session,
    label: s.label,
    trades: s.trades,
    closedTrades: s.closedTrades,
    wins: s.wins,
    losses: s.losses,
    winRate: s.closedTrades ? Number(((s.wins / s.closedTrades) * 100).toFixed(2)) : 0,
    netR: Number(s.netR.toFixed(4)),
    netPnl: s.hasPnl ? Number(s.netPnl.toFixed(2)) : null,
  }));
  const calendarByDate = new Map();
  trades.filter((trade) => trade.date.startsWith(`${month}-`)).forEach((trade) => {
    const day = calendarByDate.get(trade.date) || { date: trade.date, netR: null, netPnl: null, tradeCount: 0, pairs: [] };
    day.tradeCount += 1;
    if (!day.pairs.includes(trade.pair)) day.pairs.push(trade.pair);
    if (trade.realizedR !== null) day.netR = (day.netR || 0) + trade.realizedR;
    if (trade.outcome !== 'open' && trade.pnl !== null) day.netPnl = (day.netPnl || 0) + trade.pnl;
    calendarByDate.set(trade.date, day);
  });
  const calendar = [...calendarByDate.values()].map((day) => ({ ...day, netR: day.netR === null ? null : Number(day.netR.toFixed(4)), netPnl: day.netPnl === null ? null : Number(day.netPnl.toFixed(2)) }));
  const monthSummary = calendar.reduce((summary, day) => ({ netR: summary.netR + (day.netR || 0), netPnl: day.netPnl === null ? summary.netPnl : summary.netPnl + day.netPnl, hasPnl: summary.hasPnl || day.netPnl !== null }), { netR: 0, netPnl: 0, hasPnl: false });
  const adv = buildAdvancedAnalytics({ allTrades: trades, filteredTrades: trades, user, params, activeAccount, accounts: accountRows });
  sendJson(res, 200, { stats: { totalR, netPnl, pnlTracked: pnlTrades.length, closedTrades: closed.length, winRate: closed.length ? (wins / closed.length) * 100 : 0, wins, losses, expectancyR: rClosed.length ? totalR / rClosed.length : null, avgPlannedRR: planned.length ? planned.reduce((sum, trade) => sum + trade.plannedRR, 0) / planned.length : null, totalTrades: trades.length, openTrades: trades.length - closed.length, currencyInfo, equityCurve, equityAnalytics, analyticsSummary: adv.summary, topPairs, sessionBreakdown, calendar, month, monthSummary } });
  return true;
}

function computeTradePips(trade) {
  if (trade.pipsResult !== null && trade.pipsResult !== undefined) {
    return Number(Number(trade.pipsResult).toFixed(1));
  }
  if (trade.exitPrice === null || trade.exitPrice === undefined) return null;
  const spec = instruments.instrumentSpec(trade.pair);
  if (trade.externalSource === 'csv' && (!spec.known || spec.type !== 'forex')) {
    return null;
  }
  const pipSize = spec.pipSize || 0.0001;
  const dirSign = trade.direction === 'short' ? -1 : 1;
  const raw = ((Number(trade.exitPrice) - Number(trade.entry)) * dirSign) / pipSize;
  return Number.isFinite(raw) ? Number(raw.toFixed(1)) : null;
}

function enrichTradeEvent(trade, displayTz) {
  const sourceTz = trade.tradeTimezone && instruments.isValidTimeZone(trade.tradeTimezone)
    ? trade.tradeTimezone
    : displayTz;
  const conv = instruments.convertTradeTimestamp(trade.date, trade.time, sourceTz, displayTz);
  const localDate = conv ? conv.localDate : trade.date;
  const localTime = conv ? conv.localTime : (trade.time || '');
  const localWeekStart = conv ? conv.localWeekStart : instruments.getMondayOfDate(trade.date);
  const [y, m, d] = localDate.split('-').map(Number);
  const weekdayIdx = Number.isFinite(y) ? ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) : 0;
  const hourBucket = localTime && /^\d{2}:\d{2}$/.test(localTime) ? Number(localTime.slice(0, 2)) : null;
  const pips = computeTradePips(trade);
  return {
    ...trade,
    pips,
    utcMs: conv ? conv.utcMs : 0,
    localDate,
    localTime,
    localWeekStart,
    weekdayIdx,
    hourBucket,
  };
}

function summarizeGroupRows(items, keyField, labelFn) {
  const map = new Map();
  items.forEach((t) => {
    const rawKey = keyField(t);
    const key = rawKey || 'untagged';
    const cur = map.get(key) || {
      key,
      label: labelFn ? labelFn(key, t) : key,
      trades: 0,
      closedTrades: 0,
      openTrades: 0,
      wins: 0,
      losses: 0,
      breakevens: 0,
      lots: 0,
      pips: 0,
      hasPips: false,
      netPnl: 0,
      hasPnl: false,
      grossWinUsd: 0,
      grossLossUsd: 0,
      netR: 0,
      rCount: 0,
    };
    cur.trades += 1;
    if (t.positionSize !== null && t.positionSize !== undefined) cur.lots += Number(t.positionSize);
    if (t.outcome === 'open') {
      cur.openTrades += 1;
    } else {
      cur.closedTrades += 1;
      if (t.outcome === 'win') cur.wins += 1;
      if (t.outcome === 'loss') cur.losses += 1;
      if (t.outcome === 'breakeven') cur.breakevens += 1;
      if (t.pips !== null) {
        cur.pips += t.pips;
        cur.hasPips = true;
      }
      if (t.pnl !== null) {
        cur.netPnl += t.pnl;
        cur.hasPnl = true;
        if (t.pnl > 0) cur.grossWinUsd += t.pnl;
        if (t.pnl < 0) cur.grossLossUsd += Math.abs(t.pnl);
      }
      if (t.realizedR !== null) {
        cur.netR += t.realizedR;
        cur.rCount += 1;
      }
    }
    map.set(key, cur);
  });

  return [...map.values()].map((g) => ({
    key: g.key,
    label: g.label,
    trades: g.trades,
    closedTrades: g.closedTrades,
    openTrades: g.openTrades,
    wins: g.wins,
    losses: g.losses,
    breakevens: g.breakevens,
    winRate: g.closedTrades ? Number(((g.wins / g.closedTrades) * 100).toFixed(2)) : 0,
    lots: Number(g.lots.toFixed(2)),
    pips: g.hasPips ? Number(g.pips.toFixed(1)) : null,
    netPnl: g.hasPnl ? Number(g.netPnl.toFixed(2)) : null,
    avgTradeUsd: g.hasPnl && g.closedTrades ? Number((g.netPnl / g.closedTrades).toFixed(2)) : null,
    profitFactor: g.grossLossUsd > 0 ? Number((g.grossWinUsd / g.grossLossUsd).toFixed(2)) : (g.grossWinUsd > 0 ? null : null),
    netR: g.rCount ? Number(g.netR.toFixed(2)) : 0,
    expectancyR: g.rCount ? Number((g.netR / g.rCount).toFixed(2)) : null,
  }));
}

function buildDayBreakdownPayload({ events, targetDate, user, displayTz, accounts = [], activeAccount = null }) {
  const allDates = [...new Set(events.map((e) => e.localDate))].sort();
  const prevActiveDate = [...allDates].reverse().find((d) => d < targetDate) || null;
  const nextActiveDate = allDates.find((d) => d > targetDate) || null;
  const dayEvents = events.filter((e) => e.localDate === targetDate).sort((a, b) => a.utcMs - b.utcMs || a.id - b.id);
  const currencyInfo = summarizeCurrencies(dayEvents, accounts, activeAccount);
  const closed = dayEvents.filter((e) => e.outcome !== 'open');
  const wins = closed.filter((e) => e.outcome === 'win').length;
  const losses = closed.filter((e) => e.outcome === 'loss').length;
  const breakevens = closed.filter((e) => e.outcome === 'breakeven').length;
  const pnlList = closed.filter((e) => e.pnl !== null);
  const rList = closed.filter((e) => e.realizedR !== null);
  const pipList = closed.filter((e) => e.pips !== null);

  const netPnl = pnlList.length ? Number(pnlList.reduce((s, t) => s + t.pnl, 0).toFixed(2)) : null;
  const netR = rList.length ? Number(rList.reduce((s, t) => s + t.realizedR, 0).toFixed(2)) : 0;
  const totalPips = pipList.length ? Number(pipList.reduce((s, t) => s + t.pips, 0).toFixed(1)) : null;
  const totalLots = Number(dayEvents.reduce((s, t) => s + (Number(t.positionSize) || 0), 0).toFixed(2));

  const bestTradeUsd = pnlList.length ? Math.max(...pnlList.map((t) => t.pnl)) : null;
  const worstTradeUsd = pnlList.length ? Math.min(...pnlList.map((t) => t.pnl)) : null;
  const avgTradeUsd = pnlList.length ? Number((netPnl / pnlList.length).toFixed(2)) : null;
  const bestTradeR = rList.length ? Number(Math.max(...rList.map((t) => t.realizedR)).toFixed(2)) : null;
  const worstTradeR = rList.length ? Number(Math.min(...rList.map((t) => t.realizedR)).toFixed(2)) : null;
  const avgTradeR = rList.length ? Number((netR / rList.length).toFixed(2)) : null;

  const symbols = summarizeGroupRows(dayEvents, (t) => t.pair, (k) => k)
    .sort((a, b) => b.trades - a.trades || Math.abs(b.netPnl ?? 0) - Math.abs(a.netPnl ?? 0));

  return {
    date: targetDate,
    timezone: displayTz,
    currencyInfo,
    prevDate: instruments.shiftDateStr(targetDate, -1),
    nextDate: instruments.shiftDateStr(targetDate, 1),
    prevActiveDate,
    nextActiveDate,
    summary: {
      totalTrades: dayEvents.length,
      closedTrades: closed.length,
      openTrades: dayEvents.length - closed.length,
      wins,
      losses,
      breakevens,
      winRate: closed.length ? Number(((wins / closed.length) * 100).toFixed(2)) : 0,
      hasPnl: pnlList.length > 0,
      netPnl,
      netR,
      hasR: rList.length > 0,
      totalLots,
      totalPips,
      bestTradeUsd,
      worstTradeUsd,
      avgTradeUsd,
      bestTradeR,
      worstTradeR,
      avgTradeR,
      startingBalanceConfigured: user.starting_balance !== null && user.starting_balance !== undefined,
    },
    symbols,
    trades: dayEvents.map((t) => ({
      id: t.id,
      date: t.localDate,
      time: t.localTime || '—',
      pair: t.pair,
      direction: t.direction,
      positionSize: t.positionSize,
      entry: t.entry,
      exitPrice: t.exitPrice,
      stopLoss: t.stopLoss,
      takeProfit: t.takeProfit,
      pnl: t.pnl,
      accountCurrency: t.accountCurrency || null,
      accountName: t.accountName || null,
      realizedR: t.realizedR !== null ? Number(t.realizedR.toFixed(2)) : null,
      pips: t.pips,
      outcome: t.outcome,
      sessionLabel: t.sessionLabel,
      strategy: t.strategy,
      notes: t.notes,
    })),
  };
}

function buildAdvancedAnalytics({ allTrades, filteredTrades, user, params, activeAccount = null, accounts = [] }) {
  const requestedTz = String(params.get('tz') || '').trim();
  const userTz = String(user.preferred_timezone || '').trim();
  const displayTz = instruments.isValidTimeZone(requestedTz)
    ? requestedTz
    : (instruments.isValidTimeZone(userTz) ? userTz : 'UTC');

  const startingBalance = activeAccount && activeAccount.starting_balance !== null && activeAccount.starting_balance !== undefined
    ? Number(activeAccount.starting_balance)
    : (user.starting_balance !== null && user.starting_balance !== undefined ? Number(user.starting_balance) : null);
  const baseBalance = startingBalance ?? 0;
  const currencyInfo = summarizeCurrencies(filteredTrades, accounts, activeAccount);

  const allEvents = allTrades.map((t) => enrichTradeEvent(t, displayTz)).sort((a, b) => a.utcMs - b.utcMs || a.id - b.id);
  const events = filteredTrades.map((t) => enrichTradeEvent(t, displayTz)).sort((a, b) => a.utcMs - b.utcMs || a.id - b.id);
  const closed = events.filter((t) => t.outcome !== 'open');

  const winsList = closed.filter((t) => t.outcome === 'win');
  const lossesList = closed.filter((t) => t.outcome === 'loss');
  const breakevenList = closed.filter((t) => t.outcome === 'breakeven');

  const pnlClosed = closed.filter((t) => t.pnl !== null);
  const winPnlList = pnlClosed.filter((t) => t.pnl > 0);
  const lossPnlList = pnlClosed.filter((t) => t.pnl < 0);
  const netPnl = pnlClosed.length ? Number(pnlClosed.reduce((s, t) => s + t.pnl, 0).toFixed(2)) : null;
  const grossProfitUsd = Number(winPnlList.reduce((s, t) => s + t.pnl, 0).toFixed(2));
  const grossLossUsd = Number(lossPnlList.reduce((s, t) => s + Math.abs(t.pnl), 0).toFixed(2));
  const profitFactor = grossLossUsd > 0 ? Number((grossProfitUsd / grossLossUsd).toFixed(2)) : null;

  const grossPnlTracked = closed.filter((t) => t.grossPnl !== null);
  const totalGrossPnl = grossPnlTracked.length
    ? Number(grossPnlTracked.reduce((s, t) => s + t.grossPnl, 0).toFixed(2))
    : netPnl;
  const totalCommission = Number(events.reduce((s, t) => s + (Number(t.commission) || 0), 0).toFixed(2));
  const totalSwap = Number(events.reduce((s, t) => s + (Number(t.swap) || 0), 0).toFixed(2));
  const totalOtherFees = Number(events.reduce((s, t) => s + (Number(t.otherFees) || 0), 0).toFixed(2));
  const totalLots = Number(events.reduce((s, t) => s + (Number(t.positionSize) || 0), 0).toFixed(2));
  const durList = events.filter((t) => t.durationSeconds !== null && t.durationSeconds !== undefined);
  const avgDurationSeconds = durList.length
    ? Math.round(durList.reduce((s, t) => s + Number(t.durationSeconds), 0) / durList.length)
    : null;

  const pipClosed = closed.filter((t) => t.pips !== null);
  const totalPips = pipClosed.length ? Number(pipClosed.reduce((s, t) => s + t.pips, 0).toFixed(1)) : null;
  const winPipsList = pipClosed.filter((t) => t.outcome === 'win' || t.pips > 0);
  const lossPipsList = pipClosed.filter((t) => t.outcome === 'loss' || t.pips < 0);
  const avgWinPips = winPipsList.length ? Number((winPipsList.reduce((s, t) => s + t.pips, 0) / winPipsList.length).toFixed(1)) : null;
  const avgLossPips = lossPipsList.length ? Number((lossPipsList.reduce((s, t) => s + t.pips, 0) / lossPipsList.length).toFixed(1)) : null;

  const rClosed = closed.filter((t) => t.realizedR !== null);
  const totalR = Number(rClosed.reduce((s, t) => s + t.realizedR, 0).toFixed(2));
  const winRList = rClosed.filter((t) => t.realizedR > 0);
  const lossRList = rClosed.filter((t) => t.realizedR < 0);
  const avgWinR = winRList.length ? Number((winRList.reduce((s, t) => s + t.realizedR, 0) / winRList.length).toFixed(2)) : null;
  const avgLossR = lossRList.length ? Number((lossRList.reduce((s, t) => s + t.realizedR, 0) / lossRList.length).toFixed(2)) : null;
  const expectancyR = rClosed.length ? Number((totalR / rClosed.length).toFixed(2)) : null;
  const plannedList = events.filter((t) => t.plannedRR !== null);
  const avgPlannedRR = plannedList.length ? Number((plannedList.reduce((s, t) => s + t.plannedRR, 0) / plannedList.length).toFixed(2)) : null;

  const avgWinUsd = winPnlList.length ? Number((grossProfitUsd / winPnlList.length).toFixed(2)) : null;
  const avgLossUsd = lossPnlList.length ? Number((-grossLossUsd / lossPnlList.length).toFixed(2)) : null;
  const expectancyUsd = pnlClosed.length ? Number((netPnl / pnlClosed.length).toFixed(2)) : null;

  let bestTrade = null;
  let worstTrade = null;
  if (pnlClosed.length) {
    const sortedPnl = [...pnlClosed].sort((a, b) => b.pnl - a.pnl);
    const bTop = sortedPnl[0];
    const wBot = sortedPnl[sortedPnl.length - 1];
    bestTrade = { id: bTop.id, pair: bTop.pair, direction: bTop.direction, date: bTop.localDate, time: bTop.localTime, pnl: bTop.pnl, realizedR: bTop.realizedR !== null ? Number(bTop.realizedR.toFixed(2)) : null, pips: bTop.pips };
    worstTrade = { id: wBot.id, pair: wBot.pair, direction: wBot.direction, date: wBot.localDate, time: wBot.localTime, pnl: wBot.pnl, realizedR: wBot.realizedR !== null ? Number(wBot.realizedR.toFixed(2)) : null, pips: wBot.pips };
  } else if (rClosed.length) {
    const sortedR = [...rClosed].sort((a, b) => b.realizedR - a.realizedR);
    const bTop = sortedR[0];
    const wBot = sortedR[sortedR.length - 1];
    bestTrade = { id: bTop.id, pair: bTop.pair, direction: bTop.direction, date: bTop.localDate, time: bTop.localTime, pnl: null, realizedR: Number(bTop.realizedR.toFixed(2)), pips: bTop.pips };
    worstTrade = { id: wBot.id, pair: wBot.pair, direction: wBot.direction, date: wBot.localDate, time: wBot.localTime, pnl: null, realizedR: Number(wBot.realizedR.toFixed(2)), pips: wBot.pips };
  }

  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;
  let curWinStreak = 0;
  let curLossStreak = 0;
  let currentStreakType = null;
  let currentStreakCount = 0;
  for (const t of closed) {
    if (t.outcome === 'win') {
      curWinStreak += 1;
      curLossStreak = 0;
      if (curWinStreak > maxConsecutiveWins) maxConsecutiveWins = curWinStreak;
      currentStreakType = 'win';
      currentStreakCount = curWinStreak;
    } else if (t.outcome === 'loss') {
      curLossStreak += 1;
      curWinStreak = 0;
      if (curLossStreak > maxConsecutiveLosses) maxConsecutiveLosses = curLossStreak;
      currentStreakType = 'loss';
      currentStreakCount = curLossStreak;
    } else {
      curWinStreak = 0;
      curLossStreak = 0;
      currentStreakType = 'breakeven';
      currentStreakCount = 1;
    }
  }

  // Max Drawdown & Sharpe-like Ratio on closed trade sequence
  let runEq = baseBalance;
  let peakEq = baseBalance;
  let maxDrawdownUsd = 0;
  let maxDrawdownPct = null;
  let runR = 0;
  let peakR = 0;
  let maxDrawdownR = 0;
  for (const t of closed) {
    if (t.pnl !== null) {
      runEq += t.pnl;
      if (runEq > peakEq) peakEq = runEq;
      const ddUsd = Math.max(0, peakEq - runEq);
      if (ddUsd > maxDrawdownUsd) maxDrawdownUsd = ddUsd;
      if (peakEq > 0) {
        const ddPct = (ddUsd / peakEq) * 100;
        if (maxDrawdownPct === null || ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
      }
    }
    if (t.realizedR !== null) {
      runR += t.realizedR;
      if (runR > peakR) peakR = runR;
      const ddR = Math.max(0, peakR - runR);
      if (ddR > maxDrawdownR) maxDrawdownR = ddR;
    }
  }
  maxDrawdownUsd = Number(maxDrawdownUsd.toFixed(2));
  maxDrawdownPct = maxDrawdownPct !== null ? Number(maxDrawdownPct.toFixed(2)) : null;
  maxDrawdownR = Number(maxDrawdownR.toFixed(2));
  const recoveryFactor = maxDrawdownUsd > 0 && netPnl !== null
    ? Number((netPnl / maxDrawdownUsd).toFixed(2))
    : (maxDrawdownR > 0 ? Number((totalR / maxDrawdownR).toFixed(2)) : null);

  let sharpeRatio = null;
  const series = pnlClosed.length >= 2 ? pnlClosed.map((t) => t.pnl) : (rClosed.length >= 2 ? rClosed.map((t) => t.realizedR) : null);
  if (series) {
    const mean = series.reduce((a, b) => a + b, 0) / series.length;
    const variance = series.reduce((a, b) => a + ((b - mean) ** 2), 0) / (series.length - 1);
    const std = Math.sqrt(variance);
    if (std > 0) sharpeRatio = Number((mean / std).toFixed(2));
  }

  const longClosed = closed.filter((t) => t.direction === 'long');
  const shortClosed = closed.filter((t) => t.direction === 'short');
  const buildDirSummary = (arr) => {
    const w = arr.filter((t) => t.outcome === 'win').length;
    const pArr = arr.filter((t) => t.pnl !== null);
    const rArr = arr.filter((t) => t.realizedR !== null);
    return {
      closedTrades: arr.length,
      wins: w,
      losses: arr.filter((t) => t.outcome === 'loss').length,
      winRate: arr.length ? Number(((w / arr.length) * 100).toFixed(2)) : 0,
      netPnl: pArr.length ? Number(pArr.reduce((s, t) => s + t.pnl, 0).toFixed(2)) : null,
      netR: Number(rArr.reduce((s, t) => s + t.realizedR, 0).toFixed(2)),
    };
  };

  // Period Comparison Matrix (Today, Yesterday, This Week, Last Week, This Month, Last Month, This Year, All Time)
  const todayStr = instruments.formatInZone(new Date(), displayTz).date;
  const yesterdayStr = instruments.shiftDateStr(todayStr, -1);
  const thisWeekStart = instruments.getMondayOfDate(todayStr);
  const lastWeekStart = instruments.shiftDateStr(thisWeekStart, -7);
  const lastWeekEnd = instruments.shiftDateStr(thisWeekStart, -1);
  const thisMonthPrefix = todayStr.slice(0, 7);
  const [ty, tm] = todayStr.split('-').map(Number);
  const prevMonthDate = new Date(Date.UTC(ty, tm - 2, 1));
  const lastMonthPrefix = `${prevMonthDate.getUTCFullYear()}-${String(prevMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const thisYearPrefix = todayStr.slice(0, 4);

  const calcPeriodRow = (label, predicate, startDateForEq) => {
    const matching = allEvents.filter(predicate);
    const mClosed = matching.filter((t) => t.outcome !== 'open');
    const mWins = mClosed.filter((t) => t.outcome === 'win').length;
    const mLosses = mClosed.filter((t) => t.outcome === 'loss').length;
    const mPnlList = mClosed.filter((t) => t.pnl !== null);
    const mRList = mClosed.filter((t) => t.realizedR !== null);
    const mPipList = mClosed.filter((t) => t.pips !== null);
    const pNetPnl = mPnlList.length ? Number(mPnlList.reduce((s, t) => s + t.pnl, 0).toFixed(2)) : null;
    const pNetR = Number(mRList.reduce((s, t) => s + t.realizedR, 0).toFixed(2));
    const pPips = mPipList.length ? Number(mPipList.reduce((s, t) => s + t.pips, 0).toFixed(1)) : null;
    let pctGain = null;
    if (startingBalance !== null && pNetPnl !== null) {
      const priorEq = baseBalance + (startDateForEq
        ? allEvents.filter((e) => e.outcome !== 'open' && e.localDate < startDateForEq && e.pnl !== null).reduce((s, e) => s + e.pnl, 0)
        : 0);
      if (priorEq > 0) pctGain = Number(((pNetPnl / priorEq) * 100).toFixed(2));
    }
    return {
      label,
      trades: matching.length,
      closedTrades: mClosed.length,
      wins: mWins,
      losses: mLosses,
      winRate: mClosed.length ? Number(((mWins / mClosed.length) * 100).toFixed(2)) : 0,
      pips: pPips,
      netPnl: pNetPnl,
      netR: pNetR,
      pctGain,
    };
  };

  const periods = [
    calcPeriodRow('Today', (e) => e.localDate === todayStr, todayStr),
    calcPeriodRow('Yesterday', (e) => e.localDate === yesterdayStr, yesterdayStr),
    calcPeriodRow('This Week', (e) => e.localDate >= thisWeekStart && e.localDate <= todayStr, thisWeekStart),
    calcPeriodRow('Last Week', (e) => e.localDate >= lastWeekStart && e.localDate <= lastWeekEnd, lastWeekStart),
    calcPeriodRow('This Month', (e) => e.localDate.startsWith(`${thisMonthPrefix}-`), `${thisMonthPrefix}-01`),
    calcPeriodRow('Last Month', (e) => e.localDate.startsWith(`${lastMonthPrefix}-`), `${lastMonthPrefix}-01`),
    calcPeriodRow('This Year', (e) => e.localDate.startsWith(`${thisYearPrefix}-`), `${thisYearPrefix}-01-01`),
    calcPeriodRow('All Time', () => true, null),
  ];

  // Monthly P&L series (last 12 active months)
  const monthBuckets = new Map();
  closed.forEach((t) => {
    const mKey = t.localDate.slice(0, 7);
    const cur = monthBuckets.get(mKey) || { month: mKey, trades: 0, wins: 0, netPnl: 0, hasPnl: false, netR: 0 };
    cur.trades += 1;
    if (t.outcome === 'win') cur.wins += 1;
    if (t.pnl !== null) { cur.netPnl += t.pnl; cur.hasPnl = true; }
    if (t.realizedR !== null) cur.netR += t.realizedR;
    monthBuckets.set(mKey, cur);
  });
  const monthlySeries = [...monthBuckets.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12)
    .map((m) => ({
      month: m.month,
      trades: m.trades,
      winRate: m.trades ? Number(((m.wins / m.trades) * 100).toFixed(1)) : 0,
      netPnl: m.hasPnl ? Number(m.netPnl.toFixed(2)) : null,
      netR: Number(m.netR.toFixed(2)),
    }));

  const bySymbol = summarizeGroupRows(events, (t) => t.pair, (k) => k)
    .sort((a, b) => (Math.abs(b.netPnl ?? 0) - Math.abs(a.netPnl ?? 0)) || (b.trades - a.trades));

  const sessionOrder = ['sydney', 'tokyo', 'london', 'new_york', 'other'];
  const sessionMap = new Map(summarizeGroupRows(events.filter((e) => e.session), (t) => t.session, (k) => instruments.SESSION_LABELS[k] || k).map((r) => [r.key, r]));
  const bySession = sessionOrder.map((key) => sessionMap.get(key) || {
    key,
    label: instruments.SESSION_LABELS[key],
    trades: 0,
    closedTrades: 0,
    openTrades: 0,
    wins: 0,
    losses: 0,
    breakevens: 0,
    winRate: 0,
    lots: 0,
    pips: null,
    netPnl: null,
    avgTradeUsd: null,
    profitFactor: null,
    netR: 0,
    expectancyR: null,
  });

  const weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weekdayMap = new Map(summarizeGroupRows(events, (t) => String(t.weekdayIdx), (k) => weekdayLabels[Number(k)] || k).map((r) => [Number(r.key), r]));
  const byWeekday = weekdayLabels.map((label, idx) => weekdayMap.get(idx) || {
    key: String(idx), label, trades: 0, closedTrades: 0, wins: 0, losses: 0, winRate: 0, netPnl: null, netR: 0,
  });

  const hourMap = new Map(summarizeGroupRows(events.filter((e) => e.hourBucket !== null), (t) => String(t.hourBucket), (k) => `${String(k).padStart(2, '0')}:00`).map((r) => [Number(r.key), r]));
  const byHour = Array.from({ length: 24 }, (_, hour) => hourMap.get(hour) || {
    key: String(hour), label: `${String(hour).padStart(2, '0')}:00`, trades: 0, closedTrades: 0, wins: 0, losses: 0, winRate: 0, netPnl: null, netR: 0,
  });

  const byStrategy = summarizeGroupRows(events, (t) => (t.strategy || '').trim() || 'Untagged', (k) => k)
    .sort((a, b) => b.trades - a.trades);
  const byDiscipline = summarizeGroupRows(events, (t) => (t.discipline || '').trim() || 'Untagged', (k) => k)
    .sort((a, b) => b.trades - a.trades);
  const byEmotion = summarizeGroupRows(events, (t) => (t.emotion || '').trim() || 'Untagged', (k) => k)
    .sort((a, b) => b.trades - a.trades);
  const byAccount = summarizeGroupRows(
    events,
    (t) => (t.accountId ? `acct:${t.accountId}` : 'manual'),
    (k, t) => (t.accountName || (k === 'manual' ? 'Manual / Unassigned' : k)),
  ).sort((a, b) => b.trades - a.trades);

  const equityAnalytics = buildEquityAnalytics({ closedTrades: closed, user, params, activeAccount });

  const monthParam = /^\d{4}-\d{2}$/.test(params.get('month') || '') ? params.get('month') : todayStr.slice(0, 7);
  const calendarByDate = new Map();
  events.filter((t) => t.localDate.startsWith(`${monthParam}-`)).forEach((t) => {
    const day = calendarByDate.get(t.localDate) || { date: t.localDate, netR: null, netPnl: null, tradeCount: 0, closedCount: 0, wins: 0, losses: 0, pairs: [] };
    day.tradeCount += 1;
    if (!day.pairs.includes(t.pair)) day.pairs.push(t.pair);
    if (t.outcome !== 'open') {
      day.closedCount += 1;
      if (t.outcome === 'win') day.wins += 1;
      if (t.outcome === 'loss') day.losses += 1;
      if (t.realizedR !== null) day.netR = (day.netR || 0) + t.realizedR;
      if (t.pnl !== null) day.netPnl = (day.netPnl || 0) + t.pnl;
    }
    calendarByDate.set(t.localDate, day);
  });
  const calendar = [...calendarByDate.values()].map((day) => ({
    ...day,
    netR: day.netR === null ? null : Number(day.netR.toFixed(2)),
    netPnl: day.netPnl === null ? null : Number(day.netPnl.toFixed(2)),
  }));
  const monthSummary = calendar.reduce((acc, day) => ({
    netR: Number((acc.netR + (day.netR || 0)).toFixed(2)),
    netPnl: day.netPnl === null ? acc.netPnl : Number((acc.netPnl + day.netPnl).toFixed(2)),
    hasPnl: acc.hasPnl || day.netPnl !== null,
    trades: acc.trades + day.tradeCount,
    activeDays: acc.activeDays + 1,
    winningDays: acc.winningDays + ((day.netPnl !== null ? day.netPnl > 0 : (day.netR || 0) > 0) ? 1 : 0),
    losingDays: acc.losingDays + ((day.netPnl !== null ? day.netPnl < 0 : (day.netR || 0) < 0) ? 1 : 0),
  }), { netR: 0, netPnl: 0, hasPnl: false, trades: 0, activeDays: 0, winningDays: 0, losingDays: 0 });

  const availablePairs = [...new Set(allTrades.map((t) => t.pair).filter(Boolean))].sort();
  const returnOnStartingBalancePct = startingBalance && startingBalance > 0 && netPnl !== null
    ? Number(((netPnl / startingBalance) * 100).toFixed(2))
    : null;

  return {
    timezone: displayTz,
    month: monthParam,
    availablePairs,
    currencyInfo,
    startingBalanceConfigured: startingBalance !== null,
    startingBalance,
    summary: {
      totalTrades: events.length,
      closedTrades: closed.length,
      openTrades: events.length - closed.length,
      wins: winsList.length,
      losses: lossesList.length,
      breakevens: breakevenList.length,
      winRate: closed.length ? Number(((winsList.length / closed.length) * 100).toFixed(2)) : 0,
      lossRate: closed.length ? Number(((lossesList.length / closed.length) * 100).toFixed(2)) : 0,
      hasPnl: pnlClosed.length > 0,
      pnlTrackedCount: pnlClosed.length,
      netPnl,
      grossPnl: totalGrossPnl,
      grossProfitUsd,
      grossLossUsd,
      totalCommission,
      totalSwap,
      totalOtherFees,
      totalLots,
      totalPips,
      totalR,
      profitFactor,
      expectancyUsd,
      expectancyR,
      avgPlannedRR,
      avgRealizedR: expectancyR,
      avgWinUsd,
      avgLossUsd,
      avgWinR,
      avgLossR,
      avgWinPips,
      avgLossPips,
      avgDurationSeconds,
      bestTrade,
      worstTrade,
      maxConsecutiveWins,
      maxConsecutiveLosses,
      currentStreak: currentStreakType ? { type: currentStreakType, count: currentStreakCount } : null,
      maxDrawdownUsd,
      maxDrawdownPct,
      maxDrawdownR,
      recoveryFactor,
      sharpeRatio,
      returnOnStartingBalancePct,
      longs: buildDirSummary(longClosed),
      shorts: buildDirSummary(shortClosed),
    },
    equityAnalytics,
    periods,
    monthlySeries,
    calendar,
    monthSummary,
    bySymbol,
    bySession,
    byWeekday,
    byHour,
    byStrategy,
    byDiscipline,
    byEmotion,
    byAccount,
  };
}

async function handleAnalyticsApi(req, res, pathname, url) {
  if (!pathname.startsWith('/api/analytics')) return false;
  if (req.method !== 'GET') return sendError(res, 405, 'Method not allowed.');
  const user = await requireUser(req, res);
  if (!user) return true;
  const params = url.searchParams;
  const conditions = ['user_id = ?'];
  const values = [user.id];
  const acctFilter = parseAccountFilterClause(params.get('accountId'), conditions, values);
  const { accountRows, byId } = await loadUserAccountsMap(user.id);
  const activeAccount = acctFilter.accountId ? (byId.get(acctFilter.accountId) || null) : null;

  const [rows] = await db.execute(`SELECT ${tradeColumns} FROM tj_trades WHERE ${conditions.join(' AND ')} ORDER BY trade_date ASC, id ASC`, values);
  const allTrades = rows.map((row) => formatTrade(row, {}, null, byId));

  if (pathname === '/api/analytics/day') {
    const requestedTz = String(params.get('tz') || '').trim();
    const userTz = String(user.preferred_timezone || '').trim();
    const displayTz = instruments.isValidTimeZone(requestedTz)
      ? requestedTz
      : (instruments.isValidTimeZone(userTz) ? userTz : 'UTC');
    const todayDate = instruments.formatInZone(new Date(), displayTz).date;
    const reqDate = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : todayDate;
    const events = allTrades.map((t) => enrichTradeEvent(t, displayTz));
    sendJson(res, 200, { day: buildDayBreakdownPayload({ events, targetDate: reqDate, user, displayTz, accounts: accountRows, activeAccount }) });
    return true;
  }

  if (pathname === '/api/analytics') {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(params.get('from') || '') ? params.get('from') : '';
    const to = /^\d{4}-\d{2}-\d{2}$/.test(params.get('to') || '') ? params.get('to') : '';
    const pairFilter = String(params.get('pair') || 'all').trim().toUpperCase();
    const sessionFilter = String(params.get('session') || 'all').trim().toLowerCase();
    const dirFilter = String(params.get('direction') || 'all').trim().toLowerCase();

    const requestedTz = String(params.get('tz') || '').trim();
    const userTz = String(user.preferred_timezone || '').trim();
    const displayTz = instruments.isValidTimeZone(requestedTz)
      ? requestedTz
      : (instruments.isValidTimeZone(userTz) ? userTz : 'UTC');

    const filteredTrades = allTrades.filter((trade) => {
      if (pairFilter !== 'ALL' && trade.pair !== pairFilter) return false;
      if (sessionFilter !== 'all' && trade.session !== sessionFilter) return false;
      if (dirFilter !== 'all' && trade.direction !== dirFilter) return false;
      if (from || to) {
        const ev = enrichTradeEvent(trade, displayTz);
        if (from && ev.localDate < from) return false;
        if (to && ev.localDate > to) return false;
      }
      return true;
    });

    sendJson(res, 200, { analytics: buildAdvancedAnalytics({ allTrades, filteredTrades, user, params, activeAccount, accounts: accountRows }) });
    return true;
  }

  return false;
}

async function handleInstrumentApi(req, res, pathname, url) {
  if (pathname !== '/api/instruments/rates') return false;
  allowCrossOrigin(req, res, 'GET, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  if (req.method !== 'GET') return sendError(res, 405, 'Method not allowed.');
  const user = await requireUser(req, res);
  if (!user) return true;
  const forceRefresh = url?.searchParams?.get('refresh') === '1';
  const { rates, source, updatedAt } = await getUsdRatesMap(forceRefresh);
  sendJson(res, 200, { base: 'USD', rates, source, updatedAt });
  return true;
}

async function handleJournalApi(req, res, pathname) {
  if (!pathname.startsWith('/api/journal')) return false;
  allowCrossOrigin(req, res, 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return true;
  }
  const user = await requireUser(req, res);
  if (!user) return true;

  if (pathname === '/api/journal/transcribe') {
    if (req.method !== 'POST') return sendError(res, 405, 'Method not allowed.');
    try {
      const body = await readBody(req, 8 * 1024 * 1024);
      const allowedAudioTypes = new Set(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/x-m4a']);
      const baseMime = String(body.mimeType || '').split(';')[0].trim().toLowerCase();
      if (!allowedAudioTypes.has(baseMime)) {
        throw new Error('Unsupported audio format. Record or upload WebM, MP4/M4A, OGG, MP3, or WAV.');
      }
      const encoded = String(body.data || '').replace(/^data:[^;]+(?:;[^;,]+)*;base64,/i, '').trim();
      if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
        throw new Error('The recorded audio could not be read.');
      }
      const audioBytes = Buffer.from(encoded, 'base64');
      if (!audioBytes.length || audioBytes.length > 5 * 1024 * 1024) {
        throw new Error('Audio recordings must be 5 MB or smaller for transcription.');
      }

      const ai = getGeminiClient();
      if (!ai) {
        return sendJson(res, 503, {
          error: 'Server speech-to-text is not configured (GEMINI_API_KEY is missing). Your voice recording is still preserved.',
          code: 'TRANSCRIBE_UNCONFIGURED',
        });
      }

      const geminiMimeMap = {
        'audio/x-wav': 'audio/wav',
        'audio/x-m4a': 'audio/mp4',
        'audio/mp3': 'audio/mpeg',
      };
      const geminiMime = geminiMimeMap[baseMime] || baseMime;
      const pairHint = String(body.pair || '').trim().toUpperCase().replace(/[^A-Z0-9/_-]/g, '').slice(0, 24);
      const dirHint = body.direction === 'short' ? 'short' : body.direction === 'long' ? 'long' : '';
      const hintLine = pairHint || dirHint
        ? `\nOptional context from user's form (hint only—transcribe strictly what is spoken): ${[pairHint, dirHint].filter(Boolean).join(' ')}.`
        : '';

      const prompt = [
        'Transcribe this trader’s voice note verbatim and accurately.',
        'Preserve every spoken number, decimal price, pip count, lot size, percentage, and R-multiple accurately (e.g., 1.0950, 2642.50, 0.10 lots, 15 pips, 2.5R).',
        'Format standard trading instruments and terms cleanly when spoken: EURUSD, GBPUSD, USDJPY, XAUUSD, NAS100, US30, BTCUSD, BOS (break of structure), CHoCH (change of character), FVG (fair value gap), OB (order block), SMT, liquidity sweep, inducement, imbalance, SL, TP, R:R, breakeven, Sydney, Tokyo, London, New York.',
        'Never invent prices, symbols, or details not spoken in the audio. Return only the clean transcription text with no markdown or preamble.',
      ].join(' ') + hintLine;

      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              { inlineData: { mimeType: geminiMime, data: encoded } },
              { text: prompt },
            ],
          },
        });
      } catch (aiErr) {
        let parsedMsg = String(aiErr?.message || 'Speech transcription request failed.');
        let reason = '';
        try {
          const parsed = JSON.parse(parsedMsg);
          parsedMsg = parsed?.error?.message || parsedMsg;
          reason = String(parsed?.error?.status || '');
        } catch {}
        if (/API_KEY_INVALID|API key not valid/i.test(aiErr?.message || '') || aiErr?.status === 401 || aiErr?.status === 403) {
          return sendJson(res, 503, {
            error: 'Gemini speech-to-text key is missing or invalid in server configuration. Your voice recording is still preserved.',
            code: 'TRANSCRIBE_UNCONFIGURED',
          });
        }
        if (/RESOURCE_EXHAUSTED|429|quota/i.test(`${aiErr?.message || ''} ${reason}`)) {
          return sendJson(res, 429, {
            error: 'Transcription quota or rate limit reached. Wait a few seconds and click Retry transcription.',
            code: 'TRANSCRIBE_RATE_LIMIT',
          });
        }
        return sendJson(res, 502, {
          error: `Audio transcription failed: ${parsedMsg}`,
          code: 'TRANSCRIBE_FAILED',
        });
      }

      const rawTranscript = String(response?.text || '').trim();
      const transcript = voiceNormalizer.normalizeTradingTranscript(rawTranscript);
      sendJson(res, 200, {
        ok: true,
        transcript,
        rawTranscript,
        model: 'gemini-3.5-transcribe',
      });
    } catch (error) {
      sendError(res, 400, error.message || 'Audio transcription failed.');
    }
    return true;
  }

  const voiceMatch = pathname.match(/^\/api\/journal\/(\d+)\/voice-note$/);
  if (voiceMatch) {
    const tradeId = Number(voiceMatch[1]);
    const [ownedTrade] = await db.execute('SELECT id FROM tj_trades WHERE id = ? AND user_id = ? LIMIT 1', [tradeId, user.id]);
    if (!ownedTrade[0]) return sendError(res, 404, 'Trade not found.');
    if (req.method === 'GET') {
      const [rows] = await db.execute('SELECT mime_type, file_name, duration_seconds, transcript, audio_data FROM tj_trade_voice_notes WHERE trade_id = ? AND user_id = ? LIMIT 1', [tradeId, user.id]);
      if (!rows[0]) return sendError(res, 404, 'Voice note not found.');
      const audioBuffer = Buffer.isBuffer(rows[0].audio_data) ? rows[0].audio_data : Buffer.from(rows[0].audio_data);
      const total = audioBuffer.length;
      const rangeHeader = String(req.headers.range || '');
      if (rangeHeader.startsWith('bytes=')) {
        const [startRaw, endRaw] = rangeHeader.replace('bytes=', '').split('-');
        const start = startRaw ? Number(startRaw) : 0;
        const end = endRaw ? Math.min(Number(endRaw), total - 1) : total - 1;
        if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start <= end && end < total) {
          res.writeHead(206, {
            'Content-Type': rows[0].mime_type,
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(audioBuffer.subarray(start, end + 1));
          return true;
        }
      }
      res.writeHead(200, {
        'Content-Type': rows[0].mime_type,
        'Content-Length': total,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(audioBuffer);
      return true;
    }
    if (req.method === 'POST') {
      try {
        const body = await readBody(req, 8 * 1024 * 1024);
        const allowedAudioTypes = new Set(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/x-m4a']);
        const baseMime = String(body.mimeType || '').split(';')[0].trim().toLowerCase();
        if (!allowedAudioTypes.has(baseMime)) throw new Error('Unsupported audio format. Record with WebM, MP4/M4A, OGG, MP3, or WAV.');
        const encoded = String(body.data || '').replace(/^data:[^;]+(?:;[^;,]+)*;base64,/i, '').trim();
        if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error('The recorded audio could not be read.');
        const audioData = Buffer.from(encoded, 'base64');
        if (!audioData.length || audioData.length > 5 * 1024 * 1024) throw new Error('Voice notes must be 5 MB or smaller.');
        const fileName = String(body.fileName || `voice-note-${tradeId}.webm`).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 160);
        const rawDuration = optionalNumber(body.durationSeconds);
        const durationSeconds = rawDuration !== null && Number.isFinite(rawDuration) && rawDuration >= 0 ? Number(rawDuration.toFixed(2)) : null;
        const transcript = String(body.transcript || '').trim().slice(0, 5000) || null;
        const [updated] = await db.execute('UPDATE tj_trade_voice_notes SET mime_type = ?, file_name = ?, duration_seconds = ?, transcript = ?, audio_data = ?, created_at = CURRENT_TIMESTAMP WHERE trade_id = ? AND user_id = ?', [baseMime, fileName, durationSeconds, transcript, audioData, tradeId, user.id]);
        if (!updated.affectedRows) {
          try {
            await db.execute('INSERT INTO tj_trade_voice_notes (trade_id, user_id, mime_type, file_name, duration_seconds, transcript, audio_data) VALUES (?, ?, ?, ?, ?, ?, ?)', [tradeId, user.id, baseMime, fileName, durationSeconds, transcript, audioData]);
          } catch (insertError) {
            if (insertError.code !== 'ER_DUP_ENTRY') throw insertError;
            await db.execute('UPDATE tj_trade_voice_notes SET mime_type = ?, file_name = ?, duration_seconds = ?, transcript = ?, audio_data = ?, created_at = CURRENT_TIMESTAMP WHERE trade_id = ? AND user_id = ?', [baseMime, fileName, durationSeconds, transcript, audioData, tradeId, user.id]);
          }
        }
        sendJson(res, 200, { ok: true, durationSeconds, transcript: transcript || '', url: `/api/journal/${tradeId}/voice-note` });
      } catch (error) {
        sendError(res, 400, error.message);
      }
      return true;
    }
    if (req.method === 'DELETE') {
      await db.execute('DELETE FROM tj_trade_voice_notes WHERE trade_id = ? AND user_id = ?', [tradeId, user.id]);
      sendJson(res, 200, { ok: true });
      return true;
    }
    return sendError(res, 405, 'Method not allowed.');
  }

  const imageMatch = pathname.match(/^\/api\/journal\/(\d+)\/images\/(before|after)$/);
  if (imageMatch) {
    const tradeId = Number(imageMatch[1]);
    const stage = imageMatch[2];
    const [ownedTrade] = await db.execute('SELECT id FROM tj_trades WHERE id = ? AND user_id = ? LIMIT 1', [tradeId, user.id]);
    if (!ownedTrade[0]) return sendError(res, 404, 'Trade not found.');
    if (req.method === 'GET') {
      const [rows] = await db.execute('SELECT mime_type, image_data FROM tj_trade_images WHERE trade_id = ? AND user_id = ? AND stage = ? LIMIT 1', [tradeId, user.id, stage]);
      if (!rows[0]) return sendError(res, 404, 'Trade image not found.');
      res.writeHead(200, { 'Content-Type': rows[0].mime_type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(rows[0].image_data);
      return true;
    }
    if (req.method === 'POST') {
      try {
        const body = await readBody(req, 8 * 1024 * 1024);
        const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
        const mimeType = String(body.mimeType || '').toLowerCase();
        const encoded = String(body.data || '').replace(/^data:[^;]+;base64,/, '');
        if (!allowedTypes.has(mimeType)) throw new Error('Use a JPG, PNG, WebP, or GIF image.');
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error('The selected image could not be read.');
        const imageData = Buffer.from(encoded, 'base64');
        if (!imageData.length || imageData.length > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller.');
        const fileName = String(body.fileName || `${stage}-trade-image`).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 160);
        const [updated] = await db.execute('UPDATE tj_trade_images SET mime_type = ?, file_name = ?, image_data = ?, created_at = CURRENT_TIMESTAMP WHERE trade_id = ? AND user_id = ? AND stage = ?', [mimeType, fileName, imageData, tradeId, user.id, stage]);
        if (!updated.affectedRows) {
          try {
            await db.execute('INSERT INTO tj_trade_images (trade_id, user_id, stage, mime_type, file_name, image_data) VALUES (?, ?, ?, ?, ?, ?)', [tradeId, user.id, stage, mimeType, fileName, imageData]);
          } catch (insertError) {
            if (insertError.code !== 'ER_DUP_ENTRY') throw insertError;
            await db.execute('UPDATE tj_trade_images SET mime_type = ?, file_name = ?, image_data = ?, created_at = CURRENT_TIMESTAMP WHERE trade_id = ? AND user_id = ? AND stage = ?', [mimeType, fileName, imageData, tradeId, user.id, stage]);
          }
        }
        sendJson(res, 200, { ok: true, stage, url: `/api/journal/${tradeId}/images/${stage}` });
      } catch (error) {
        sendError(res, 400, error.message);
      }
      return true;
    }
    if (req.method === 'DELETE') {
      await db.execute('DELETE FROM tj_trade_images WHERE trade_id = ? AND user_id = ? AND stage = ?', [tradeId, user.id, stage]);
      sendJson(res, 200, { ok: true });
      return true;
    }
    return sendError(res, 405, 'Method not allowed.');
  }
  const match = pathname.match(/^\/api\/journal\/(\d+)$/);
  if (pathname === '/api/journal' && req.method === 'GET') {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const conditions = ['user_id = ?'];
    const values = [user.id];
    parseAccountFilterClause(reqUrl.searchParams.get('accountId'), conditions, values);
    const { accountRows, byId } = await loadUserAccountsMap(user.id);
    const [rows] = await db.execute(`SELECT ${tradeColumns} FROM tj_trades WHERE ${conditions.join(' AND ')} ORDER BY trade_date DESC, id DESC`, values);
    const [imageRows] = await db.execute('SELECT trade_id, stage FROM tj_trade_images WHERE user_id = ?', [user.id]);
    const [voiceRows] = await db.execute('SELECT trade_id, duration_seconds, transcript FROM tj_trade_voice_notes WHERE user_id = ?', [user.id]);
    const images = imageRows.reduce((map, row) => { map[row.trade_id] = map[row.trade_id] || {}; map[row.trade_id][row.stage] = true; return map; }, {});
    const voiceNotes = voiceRows.reduce((map, row) => { map[row.trade_id] = { durationSeconds: row.duration_seconds, transcript: row.transcript || '' }; return map; }, {});
    const trades = rows.map((row) => formatTrade(row, images[row.id] || {}, voiceNotes[row.id] || null, byId));
    sendJson(res, 200, { trades, currencyInfo: summarizeCurrencies(trades, accountRows) });
    return true;
  }
  if (pathname === '/api/journal' && req.method === 'POST') {
    try {
      const { rates } = await getUsdRatesMap();
      const trade = parseTradePayload(await readBody(req), rates);
      let acctCurrency = trade.accountCurrency;
      if (trade.accountId) {
        const [acctRows] = await db.execute('SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE id = ? AND user_id = ? LIMIT 1', [trade.accountId, user.id]);
        if (!acctRows[0]) return sendError(res, 404, 'Selected trading account not found.');
        if (!acctCurrency) acctCurrency = acctRows[0].currency;
      }
      const [result] = await db.execute(
        `INSERT INTO tj_trades (user_id, pair, direction, entry, stop_loss, take_profit, exit_price, trade_date, trade_time, position_size, pnl, commission, swap, gross_pnl, pnl_mode, quote_to_usd_rate, trading_session, session_mode, trade_timezone, strategy, emotion, discipline, notes, planned_rr, realized_r, price_mode, stop_loss_pips, take_profit_pips, external_source, external_account, external_ticket, account_id, broker_name, asset_class, exit_date, exit_time, contract_size, other_fees, account_currency, pips_result, duration_seconds, order_id, position_id, trade_status, import_batch_id, raw_source_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.id, trade.pair, trade.direction, trade.entry, trade.stopLoss, trade.takeProfit, trade.exitPrice,
          trade.date, trade.time, trade.positionSize, trade.pnl, trade.commission, trade.swap, trade.grossPnl, trade.pnlMode, trade.quoteToUsdRate,
          trade.tradingSession, trade.sessionMode, trade.tradeTimezone,
          trade.strategy, trade.emotion, trade.discipline, trade.notes, trade.plannedRR, trade.realizedR, trade.priceMode, trade.stopLossPips, trade.takeProfitPips,
          null, null, null,
          trade.accountId, trade.brokerName, trade.assetClass, trade.exitDate, trade.exitTime, trade.contractSize, trade.otherFees,
          acctCurrency, trade.pipsResult, trade.durationSeconds, trade.orderId, trade.positionId, trade.tradeStatus, null, trade.rawSourceJson,
        ],
      );
      const { byId } = await loadUserAccountsMap(user.id);
      const [rows] = await db.execute(`SELECT ${tradeColumns} FROM tj_trades WHERE id = ? AND user_id = ?`, [result.insertId, user.id]);
      sendJson(res, 201, { trade: formatTrade(rows[0], {}, null, byId) });
    } catch (error) {
      sendError(res, 400, error.message);
    }
    return true;
  }
  if (!match) return sendError(res, 404, 'Journal route not found.');
  const tradeId = Number(match[1]);
  if (req.method === 'PUT') {
    try {
      const [existingRows] = await db.execute('SELECT external_source FROM tj_trades WHERE id = ? AND user_id = ? LIMIT 1', [tradeId, user.id]);
      if (!existingRows[0]) return sendError(res, 404, 'Trade not found.');
      const { rates } = await getUsdRatesMap();
      const body = await readBody(req);
      const trade = parseTradePayload(body, rates, { allowNullStopLoss: ['mt5', 'mt4', 'csv', 'bybit', 'okx', 'deriv', 'ctrader'].includes(existingRows[0].external_source) });
      const accountIdParam = body.accountId === undefined ? undefined : trade.accountId;
      const [result] = await db.execute(
        `UPDATE tj_trades SET pair = ?, direction = ?, entry = ?, stop_loss = ?, take_profit = ?, exit_price = ?, trade_date = ?, trade_time = ?, position_size = ?, pnl = ?, commission = ?, swap = ?, gross_pnl = ?, pnl_mode = ?, quote_to_usd_rate = ?, trading_session = ?, session_mode = ?, trade_timezone = ?, strategy = ?, emotion = ?, discipline = ?, notes = ?, planned_rr = ?, realized_r = ?, price_mode = ?, stop_loss_pips = ?, take_profit_pips = ?, account_id = COALESCE(?, account_id) WHERE id = ? AND user_id = ?`,
        [
          trade.pair, trade.direction, trade.entry, trade.stopLoss, trade.takeProfit, trade.exitPrice,
          trade.date, trade.time, trade.positionSize, trade.pnl, trade.commission, trade.swap, trade.grossPnl, trade.pnlMode, trade.quoteToUsdRate,
          trade.tradingSession, trade.sessionMode, trade.tradeTimezone,
          trade.strategy, trade.emotion, trade.discipline, trade.notes, trade.plannedRR, trade.realizedR, trade.priceMode, trade.stopLossPips, trade.takeProfitPips,
          accountIdParam ?? null,
          tradeId, user.id,
        ],
      );
      if (!result.affectedRows) return sendError(res, 404, 'Trade not found.');
      const { byId } = await loadUserAccountsMap(user.id);
      const [rows] = await db.execute(`SELECT ${tradeColumns} FROM tj_trades WHERE id = ? AND user_id = ?`, [tradeId, user.id]);
      sendJson(res, 200, { trade: formatTrade(rows[0], {}, null, byId) });
    } catch (error) {
      sendError(res, 400, error.message);
    }
    return true;
  }
  if (req.method === 'DELETE') {
    const [result] = await db.execute('DELETE FROM tj_trades WHERE id = ? AND user_id = ?', [tradeId, user.id]);
    if (!result.affectedRows) return sendError(res, 404, 'Trade not found.');
    sendJson(res, 200, { ok: true });
    return true;
  }
  return sendError(res, 405, 'Method not allowed.');
}

async function handleMt5Api(req, res, pathname) {
  if (!pathname.startsWith('/api/integrations/mt5')) return false;
  allowCrossOrigin(req, res, 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  if (['POST', 'PUT', 'DELETE'].includes(req.method) && !isSameOrigin(req)) {
    const hasPreviewBearer = usingMockDb && String(req.headers.authorization || '').startsWith('Bearer ');
    if (!hasPreviewBearer) return sendError(res, 403, 'Cross-origin broker mutations are not permitted.');
  }
  const user = await requireUser(req, res);
  if (!user) return true;

  const formatMt5Account = (a) => ({
    id: a.id,
    label: a.label,
    serverName: a.server_name,
    accountNumberMasked: mt5.maskAccountNumber(a.account_login),
    connectionStatus: a.connection_status || 'pending',
    brokerName: a.broker_name || null,
    currency: a.account_currency || null,
    balance: a.account_balance === null || a.account_balance === undefined ? null : Number(a.account_balance),
    equity: a.account_equity === null || a.account_equity === undefined ? null : Number(a.account_equity),
    leverage: a.account_leverage || null,
    accountType: a.account_type || null,
    lastSyncStatus: a.last_sync_status || 'idle',
    lastError: a.last_error || null,
    lastSyncedAt: a.last_synced_at,
    createdAt: a.created_at,
  });

  const recordBrokerSyncLog = async ({ connectionId = null, source = 'mt5', accountLabel = '', status = 'success', importedCount = 0, skippedCount = 0, message = null }) => {
    try {
      await db.execute(
        'INSERT INTO tj_broker_sync_logs (user_id, connection_id, source, account_label, status, imported_count, skipped_count, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [user.id, connectionId, source, String(accountLabel || '').slice(0, 120), status, importedCount, skippedCount, message ? String(message).slice(0, 500) : null],
      );
    } catch {}
  };

  if (pathname === '/api/integrations/mt5/status' && req.method === 'GET') {
    const [accounts] = await db.execute(
      'SELECT id, label, server_name, account_login, connection_status, broker_name, account_currency, account_balance, account_equity, account_leverage, account_type, last_sync_status, last_error, last_synced_at, created_at FROM tj_mt5_connections WHERE user_id = ? ORDER BY created_at DESC',
      [user.id],
    );
    const [importedRows] = await db.execute("SELECT external_source, external_account, created_at FROM tj_trades WHERE user_id = ? AND external_source IN ('mt5', 'csv')", [user.id]);
    let syncLogs = [];
    try {
      const [logRows] = await db.execute('SELECT id, connection_id, source, account_label, status, imported_count, skipped_count, message, created_at FROM tj_broker_sync_logs WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 20', [user.id]);
      syncLogs = logRows.map((l) => ({
        id: l.id,
        connectionId: l.connection_id,
        source: l.source,
        accountLabel: l.account_label,
        status: l.status,
        importedCount: Number(l.imported_count || 0),
        skippedCount: Number(l.skipped_count || 0),
        message: l.message || null,
        createdAt: l.created_at,
      }));
    } catch {}
    const mt5Rows = importedRows.filter((row) => row.external_source === 'mt5');
    const csvRows = importedRows.filter((row) => row.external_source === 'csv');
    const latestImport = importedRows.reduce((latest, row) => {
      const ts = row.created_at ? new Date(row.created_at).getTime() : 0;
      return ts > latest ? ts : latest;
    }, 0);
    sendJson(res, 200, {
      platform: 'mt5',
      platformName: 'MetaTrader 5 (MT5)',
      bridgeConfigured: mt5.isBridgeConfigured(),
      encryptionConfigured: mt5.hasEncryptionKey(),
      syncMode: mt5.isBridgeConfigured() ? 'manual_bridge' : 'manual_report',
      supportedFormats: ['.csv', '.html', '.htm', '.xml'],
      importedMt5Trades: mt5Rows.length,
      importedCsvTrades: csvRows.length,
      importedTotalTrades: importedRows.length,
      lastImportAt: latestImport ? new Date(latestImport).toISOString() : null,
      accounts: accounts.map(formatMt5Account),
      syncLogs,
    });
    return true;
  }

  if (pathname === '/api/integrations/mt5/preview-file' && req.method === 'POST') {
    try {
      const body = await readBody(req, 6 * 1024 * 1024);
      const requestedSource = body.source === 'csv' ? 'csv' : 'mt5';
      const fileName = String(body.fileName || '').slice(0, 160);
      const content = String(body.content || '');
      const accountLabel = String(body.accountLabel || '').trim().slice(0, 64);
      const timeZone = String(body.timeZone || user.preferred_timezone || 'UTC').trim();
      const csvProfileKey = String(body.csvProfileKey || 'generic').trim().toLowerCase();

      let parsed = null;
      let effectiveSource = requestedSource;
      let fallbackNotice = null;
      let usedCsvEngine = false;

      if (requestedSource === 'csv') {
        try {
          parsed = mt5.parseMt5Report(content, { fileName, accountLabel, timeZone, source: 'csv' });
        } catch {
          parsed = null;
        }
      } else {
        try {
          parsed = mt5.parseMt5Report(content, { fileName, accountLabel, timeZone, source: 'mt5' });
        } catch (mt5Err) {
          if (!/\.csv$/i.test(fileName) && !content.includes(',') && !content.includes(';')) {
            throw mt5Err;
          }
          parsed = null;
        }
      }

      if (!parsed || !Array.isArray(parsed.trades) || !parsed.trades.length) {
        if (/\.csv$/i.test(fileName) || requestedSource === 'csv' || content.includes(',') || content.includes(';') || content.includes('\t')) {
          const analysis = csvImport.analyzeCsvImport(content, {
            brokerKey: csvProfileKey === 'mt5' || csvProfileKey === 'mt4' ? 'generic' : csvProfileKey,
            accountLabel: accountLabel || fileName.replace(/\.[^.]+$/, ''),
            accountCurrency: 'USD',
            timeZone: instruments.isValidTimeZone(timeZone) ? timeZone : 'UTC',
          });
          const csvCandidates = (analysis.trades || []).filter((t) => t.validationStatus !== 'rejected');
          if (csvCandidates.length) {
            usedCsvEngine = true;
            effectiveSource = 'csv';
            const resolvedAcct = accountLabel || csvCandidates[0].externalAccount || `${analysis.brokerKey}-csv`;
            parsed = {
              account: resolvedAcct,
              trades: csvCandidates.map((t) => ({
                ...t,
                externalSource: 'csv',
                externalAccount: resolvedAcct,
                time: t.time ? String(t.time).slice(0, 5) : '',
                exitTime: t.exitTime ? String(t.exitTime).slice(0, 5) : null,
                rawSource: t.rawSource || null,
              })),
            };
            fallbackNotice = `Parsed via Universal CSV Engine (${analysis.brokerName}, ${analysis.reconstructionMode.replace('_', ' ')}).`;
          }
        }
      }

      if (!parsed || !Array.isArray(parsed.trades) || !parsed.trades.length) {
        throw new Error('No trades could be recognized in that file. For broker CSV exports, confirm the file has a header row with Symbol/Pair, Side/Type, Price, and Date columns, or open Universal CSV Import.');
      }

      const [existingTicketsRows] = await db.execute(
        'SELECT external_ticket FROM tj_trades WHERE user_id = ? AND external_source = ? AND external_account = ?',
        [user.id, effectiveSource, parsed.account],
      );
      const existingTickets = new Set(existingTicketsRows.map((r) => String(r.external_ticket)));
      const seenInBatch = new Set();
      const candidates = parsed.trades.map((trade) => {
        const ticket = String(trade.externalTicket || '');
        const isDuplicate = existingTickets.has(ticket) || seenInBatch.has(ticket);
        seenInBatch.add(ticket);
        return { ...trade, isDuplicate };
      });
      sendJson(res, 200, {
        source: effectiveSource,
        usedCsvEngine,
        notice: fallbackNotice,
        account: parsed.account,
        accountMasked: mt5.maskAccountNumber(parsed.account),
        totalParsed: candidates.length,
        duplicateCount: candidates.filter((c) => c.isDuplicate).length,
        trades: candidates,
      });
    } catch (error) {
      sendError(res, 400, error.message);
    }
    return true;
  }

  if (pathname === '/api/integrations/mt5/import' && req.method === 'POST') {
    let conn = null;
    try {
      const body = await readBody(req, 6 * 1024 * 1024);
      const defaultSource = body.source === 'csv' ? 'csv' : 'mt5';
      const items = Array.isArray(body.trades) ? body.trades : [];
      if (!items.length) return sendError(res, 400, 'Select at least one trade to import.');
      if (items.length > 500) return sendError(res, 400, 'Import up to 500 trades per batch.');
      const { rates } = await getUsdRatesMap();
      conn = await db.getConnection();
      await conn.beginTransaction();
      let importedCount = 0;
      let skippedDuplicates = 0;
      const insertedIds = [];
      let accountForLog = String(body.account || (defaultSource === 'csv' ? 'csv-import' : 'mt5-report')).trim().slice(0, 64);
      for (const item of items) {
        const itemSource = item.externalSource === 'csv' ? 'csv' : (item.externalSource === 'mt5' ? 'mt5' : defaultSource);
        const externalAccount = String(item.externalAccount || body.account || (itemSource === 'csv' ? 'csv-import' : 'mt5-report')).trim().slice(0, 64);
        accountForLog = externalAccount;
        const externalTicket = String(item.externalTicket || '').trim().slice(0, 64);
        if (!externalTicket) throw new Error('Each imported trade requires a ticket identifier.');
        const parsed = parseTradePayload({
          ...item,
          pnlMode: item.pnl !== null && item.pnl !== undefined && item.pnl !== '' ? 'manual' : 'auto',
        }, rates, { allowNullStopLoss: true });
        try {
          const [result] = await conn.execute(
            `INSERT INTO tj_trades (user_id, pair, direction, entry, stop_loss, take_profit, exit_price, trade_date, trade_time, position_size, pnl, commission, swap, gross_pnl, pnl_mode, quote_to_usd_rate, trading_session, session_mode, trade_timezone, strategy, emotion, discipline, notes, planned_rr, realized_r, price_mode, stop_loss_pips, take_profit_pips, external_source, external_account, external_ticket, account_id, broker_name, asset_class, exit_date, exit_time, contract_size, other_fees, account_currency, pips_result, duration_seconds, order_id, position_id, trade_status, import_batch_id, raw_source_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              user.id, parsed.pair, parsed.direction, parsed.entry, parsed.stopLoss, parsed.takeProfit, parsed.exitPrice,
              parsed.date, parsed.time, parsed.positionSize, parsed.pnl, parsed.commission, parsed.swap, parsed.grossPnl, parsed.pnlMode, parsed.quoteToUsdRate,
              parsed.tradingSession, parsed.sessionMode, parsed.tradeTimezone,
              parsed.strategy, parsed.emotion, parsed.discipline, parsed.notes, parsed.plannedRR, parsed.realizedR, parsed.priceMode, parsed.stopLossPips, parsed.takeProfitPips,
              itemSource, externalAccount, externalTicket,
              null, itemSource === 'mt5' ? 'MetaTrader 5' : null, parsed.assetClass, null, null, null, null,
              'USD', null, null, null, null, parsed.exitPrice !== null ? 'closed' : 'open', null, null,
            ],
          );
          importedCount += 1;
          insertedIds.push(result.insertId);
        } catch (insertError) {
          if (insertError && insertError.code === 'ER_DUP_ENTRY') {
            skippedDuplicates += 1;
          } else {
            throw insertError;
          }
        }
      }
      await conn.commit();
      await recordBrokerSyncLog({
        connectionId: body.connectionId ? Number(body.connectionId) : null,
        source: defaultSource,
        accountLabel: accountForLog,
        status: 'success',
        importedCount,
        skippedCount: skippedDuplicates,
        message: `Imported ${importedCount} trade${importedCount === 1 ? '' : 's'}${skippedDuplicates ? ` (${skippedDuplicates} duplicates skipped)` : ''}.`,
      });
      sendJson(res, 200, { ok: true, importedCount, skippedDuplicates, insertedIds });
    } catch (error) {
      if (conn) await conn.rollback().catch(() => {});
      sendError(res, 400, error.message);
    } finally {
      if (conn) conn.release();
    }
    return true;
  }

  if (pathname === '/api/integrations/mt5/accounts' && req.method === 'POST') {
    if (!mt5.isBridgeConfigured()) {
      return sendError(res, 501, 'Live MT5 investor-password sync requires an external MT5 bridge (MT5_BRIDGE_URL). Use MT5 Report Import (.csv, .html, .xml) on this page or configure a bridge.');
    }
    if (!mt5.hasEncryptionKey()) {
      return sendError(res, 400, 'CREDENTIALS_ENCRYPTION_KEY must be configured on the server before saving MT5 investor credentials.');
    }
    try {
      const body = await readBody(req);
      const label = String(body.label || 'MT5 Read-Only Account').trim().slice(0, 120);
      const serverName = String(body.serverName || '').trim().slice(0, 120);
      const requestedBrokerName = String(body.brokerName || '').trim().slice(0, 120);
      const accountLogin = String(body.accountLogin || '').trim().slice(0, 64);
      const investorPassword = String(body.investorPassword || '');
      if (!serverName || !accountLogin || !investorPassword) {
        return sendError(res, 400, 'Enter MT5 server name, account login, and read-only investor password.');
      }
      const accountInfo = await mt5.verifyBridgeConnection({ serverName, accountLogin, investorPassword });
      const resolvedBrokerName = accountInfo.brokerName || requestedBrokerName || null;
      const encrypted = mt5.encryptSecret(investorPassword);
      const [result] = await db.execute(
        'INSERT INTO tj_mt5_connections (user_id, label, server_name, account_login, encrypted_investor_password, connection_status, broker_name, account_currency, account_balance, account_equity, account_leverage, account_type, last_sync_status, last_error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          user.id, label, serverName, accountLogin, encrypted, 'connected',
          resolvedBrokerName, accountInfo.currency ?? null, accountInfo.balance ?? null,
          accountInfo.equity ?? null, accountInfo.leverage ?? null, accountInfo.accountType ?? null,
          'idle', null,
        ],
      );
      await recordBrokerSyncLog({
        connectionId: result.insertId,
        source: 'mt5_bridge',
        accountLabel: `${label} (${mt5.maskAccountNumber(accountLogin)})`,
        status: 'connected',
        message: `Connected read-only account on ${serverName}.`,
      });
      sendJson(res, 201, {
        ok: true,
        account: {
          id: result.insertId,
          label,
          serverName,
          accountNumberMasked: mt5.maskAccountNumber(accountLogin),
          connectionStatus: 'connected',
          ...accountInfo,
          brokerName: resolvedBrokerName,
          lastSyncStatus: 'idle',
          lastError: null,
        },
      });
    } catch (error) {
      if (error && error.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'This MT5 account and server are already saved.');
      sendError(res, error.status || 400, error.message);
    }
    return true;
  }

  const syncMatch = pathname.match(/^\/api\/integrations\/mt5\/accounts\/(\d+)\/sync$/);
  if (syncMatch && req.method === 'POST') {
    const accountId = Number(syncMatch[1]);
    const [rows] = await db.execute('SELECT id, label, server_name, account_login, encrypted_investor_password, connection_status, last_synced_at FROM tj_mt5_connections WHERE id = ? AND user_id = ? LIMIT 1', [accountId, user.id]);
    if (!rows[0]) return sendError(res, 404, 'MT5 connection not found.');
    if (rows[0].connection_status === 'disconnected') {
      return sendError(res, 400, 'This MT5 account is disconnected. Reconnect it before syncing.');
    }
    try {
      await db.execute('UPDATE tj_mt5_connections SET connection_status = ?, last_sync_status = ?, last_error = ? WHERE id = ? AND user_id = ?', ['syncing', 'syncing', null, accountId, user.id]);
      const body = await readBody(req).catch(() => ({}));
      const investorPassword = mt5.decryptSecret(rows[0].encrypted_investor_password);
      const { trades, accountInfo } = await mt5.syncFromBridge({
        serverName: rows[0].server_name,
        accountLogin: rows[0].account_login,
        investorPassword,
        timeZone: String(body.timeZone || 'UTC'),
      });
      await db.execute(
        'UPDATE tj_mt5_connections SET connection_status = ?, broker_name = COALESCE(?, broker_name), account_currency = COALESCE(?, account_currency), account_balance = COALESCE(?, account_balance), account_equity = COALESCE(?, account_equity), account_leverage = COALESCE(?, account_leverage), account_type = COALESCE(?, account_type), last_sync_status = ?, last_error = ?, last_synced_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
        [
          'connected',
          accountInfo.brokerName ?? null, accountInfo.currency ?? null, accountInfo.balance ?? null,
          accountInfo.equity ?? null, accountInfo.leverage ?? null, accountInfo.accountType ?? null,
          'success', null, accountId, user.id,
        ],
      );
      const [existingTicketsRows] = await db.execute('SELECT external_ticket FROM tj_trades WHERE user_id = ? AND external_source = ? AND external_account = ?', [user.id, 'mt5', String(rows[0].account_login)]);
      const existingTickets = new Set(existingTicketsRows.map((r) => String(r.external_ticket)));
      const candidates = trades.map((t) => ({ ...t, isDuplicate: existingTickets.has(String(t.externalTicket)) }));
      const newCount = candidates.filter((c) => !c.isDuplicate).length;
      const dupCount = candidates.length - newCount;
      await recordBrokerSyncLog({
        connectionId: accountId,
        source: 'mt5_bridge',
        accountLabel: `${rows[0].label} (${mt5.maskAccountNumber(rows[0].account_login)})`,
        status: 'success',
        importedCount: newCount,
        skippedCount: dupCount,
        message: `Fetched ${candidates.length} trade${candidates.length === 1 ? '' : 's'} (${newCount} new) from bridge.`,
      });
      sendJson(res, 200, {
        account: String(rows[0].account_login),
        accountMasked: mt5.maskAccountNumber(rows[0].account_login),
        accountInfo,
        totalParsed: candidates.length,
        duplicateCount: dupCount,
        trades: candidates,
      });
    } catch (error) {
      const nextConnState = error && error.isExpired ? 'expired' : 'error';
      const msg = String(error.message || 'Synchronisation failed.').slice(0, 500);
      await db.execute('UPDATE tj_mt5_connections SET connection_status = ?, last_sync_status = ?, last_error = ? WHERE id = ? AND user_id = ?', [nextConnState, 'error', msg, accountId, user.id]).catch(() => {});
      await recordBrokerSyncLog({
        connectionId: accountId,
        source: 'mt5_bridge',
        accountLabel: `${rows[0].label} (${mt5.maskAccountNumber(rows[0].account_login)})`,
        status: nextConnState,
        message: msg,
      });
      sendError(res, error.status || 400, error.message);
    }
    return true;
  }

  const disconnectMatch = pathname.match(/^\/api\/integrations\/mt5\/accounts\/(\d+)\/disconnect$/);
  if (disconnectMatch && req.method === 'POST') {
    const accountId = Number(disconnectMatch[1]);
    const [existingRows] = await db.execute('SELECT id, label, server_name, account_login, encrypted_investor_password, connection_status, last_synced_at FROM tj_mt5_connections WHERE id = ? AND user_id = ? LIMIT 1', [accountId, user.id]);
    if (!existingRows[0]) return sendError(res, 404, 'MT5 connection not found.');
    const [result] = await db.execute('UPDATE tj_mt5_connections SET connection_status = ?, last_sync_status = ?, last_error = ? WHERE id = ? AND user_id = ?', ['disconnected', 'idle', null, accountId, user.id]);
    if (!result.affectedRows) return sendError(res, 404, 'MT5 connection not found.');
    await recordBrokerSyncLog({
      connectionId: accountId,
      source: 'mt5_bridge',
      accountLabel: `${existingRows[0].label} (${mt5.maskAccountNumber(existingRows[0].account_login)})`,
      status: 'disconnected',
      message: 'Account disconnected. Previously imported Journal trades preserved.',
    });
    sendJson(res, 200, { ok: true, connectionStatus: 'disconnected' });
    return true;
  }

  const reconnectMatch = pathname.match(/^\/api\/integrations\/mt5\/accounts\/(\d+)\/reconnect$/);
  if (reconnectMatch && req.method === 'POST') {
    const accountId = Number(reconnectMatch[1]);
    const [rows] = await db.execute('SELECT id, label, server_name, account_login, encrypted_investor_password, connection_status, last_synced_at FROM tj_mt5_connections WHERE id = ? AND user_id = ? LIMIT 1', [accountId, user.id]);
    if (!rows[0]) return sendError(res, 404, 'MT5 connection not found.');
    try {
      await db.execute('UPDATE tj_mt5_connections SET connection_status = ?, last_sync_status = ?, last_error = ? WHERE id = ? AND user_id = ?', ['pending', 'idle', null, accountId, user.id]);
      const investorPassword = mt5.decryptSecret(rows[0].encrypted_investor_password);
      const accountInfo = await mt5.verifyBridgeConnection({
        serverName: rows[0].server_name,
        accountLogin: rows[0].account_login,
        investorPassword,
      });
      await db.execute(
        'UPDATE tj_mt5_connections SET connection_status = ?, broker_name = COALESCE(?, broker_name), account_currency = COALESCE(?, account_currency), account_balance = COALESCE(?, account_balance), account_equity = COALESCE(?, account_equity), account_leverage = COALESCE(?, account_leverage), account_type = COALESCE(?, account_type), last_sync_status = ?, last_error = ?, last_synced_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
        [
          'connected',
          accountInfo.brokerName ?? null, accountInfo.currency ?? null, accountInfo.balance ?? null,
          accountInfo.equity ?? null, accountInfo.leverage ?? null, accountInfo.accountType ?? null,
          'idle', null, accountId, user.id,
        ],
      );
      await recordBrokerSyncLog({
        connectionId: accountId,
        source: 'mt5_bridge',
        accountLabel: `${rows[0].label} (${mt5.maskAccountNumber(rows[0].account_login)})`,
        status: 'connected',
        message: 'Account reconnected successfully.',
      });
      sendJson(res, 200, { ok: true, connectionStatus: 'connected', accountInfo });
    } catch (error) {
      const nextConnState = error && error.isExpired ? 'expired' : 'error';
      const msg = String(error.message || 'Reconnect failed.').slice(0, 500);
      await db.execute('UPDATE tj_mt5_connections SET connection_status = ?, last_sync_status = ?, last_error = ? WHERE id = ? AND user_id = ?', [nextConnState, 'error', msg, accountId, user.id]).catch(() => {});
      await recordBrokerSyncLog({
        connectionId: accountId,
        source: 'mt5_bridge',
        accountLabel: `${rows[0].label} (${mt5.maskAccountNumber(rows[0].account_login)})`,
        status: nextConnState,
        message: msg,
      });
      sendError(res, error.status || 400, error.message);
    }
    return true;
  }

  const accountDeleteMatch = pathname.match(/^\/api\/integrations\/mt5\/accounts\/(\d+)$/);
  if (accountDeleteMatch && req.method === 'DELETE') {
    const [result] = await db.execute('DELETE FROM tj_mt5_connections WHERE id = ? AND user_id = ?', [Number(accountDeleteMatch[1]), user.id]);
    if (!result.affectedRows) return sendError(res, 404, 'MT5 connection not found.');
    sendJson(res, 200, { ok: true });
    return true;
  }

  return sendError(res, 404, 'MT5 integration route not found.');
}

// =========================================================================
// Unified Multi-Broker & Multi-Platform Integrations (API + EA + OAuth)
// =========================================================================
const syncInFlight = new Set();
const syncFailureCounts = new Map();
let syncSchedulerTimer = null;

function formatBrokerConnectionRow(row, tradeCountByAcct = null) {
  const provider = brokerIntegrations.getProvider(row.provider_key);
  const tradeCount = tradeCountByAcct && row.trading_account_id
    ? (tradeCountByAcct.get(Number(row.trading_account_id)) || 0)
    : 0;
  return {
    id: Number(row.id),
    tradingAccountId: row.trading_account_id === null || row.trading_account_id === undefined ? null : Number(row.trading_account_id),
    providerKey: row.provider_key,
    brokerId: row.broker_id,
    brokerName: row.broker_name,
    platformName: row.platform_name,
    label: row.label,
    authMethod: row.auth_method,
    environment: row.environment || 'live',
    accountIdentifierMasked: row.account_identifier_masked || brokerIntegrations.vault.maskIdentifier(row.account_identifier),
    serverName: row.server_name || null,
    connectionStatus: row.connection_status || 'pending',
    autoSyncEnabled: Boolean(Number(row.auto_sync_enabled ?? 1)),
    supportsPolling: Boolean(provider && (provider.supportsPolling || (row.provider_key === 'mt5' && mt5.isBridgeConfigured()))),
    syncIntervalMinutes: Number(row.sync_interval_minutes ?? 15),
    syncTimezone: row.sync_timezone || 'UTC',
    lastSyncStatus: row.last_sync_status || 'idle',
    lastImportedCount: Number(row.last_imported_count || 0),
    totalJournalTrades: tradeCount,
    lastError: row.last_error || null,
    currency: row.account_currency || 'USD',
    balance: row.account_balance === null || row.account_balance === undefined ? null : Number(row.account_balance),
    equity: row.account_equity === null || row.account_equity === undefined ? null : Number(row.account_equity),
    leverage: row.account_leverage || null,
    accountType: row.account_type || 'live',
    hasIngestToken: Boolean(row.ingest_token_hash),
    hasStoredCredentials: Boolean(row.encrypted_credentials),
    nextSyncAt: row.next_sync_at || null,
    lastSyncedAt: row.last_synced_at || null,
    createdAt: row.created_at,
  };
}

function normalizeHhMm(value) {
  const m = String(value || '').trim().match(/^(\d{2}:\d{2})/);
  return m ? m[1] : '';
}

async function ensureTradingAccountForConnection({ userId, requestedAccountId = null, label, brokerId, brokerName, platformName, accountIdentifierMasked, accountType = 'live', currency = 'USD', startingBalance = null }) {
  if (requestedAccountId) {
    const [rows] = await db.execute(
      'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE id = ? AND user_id = ? LIMIT 1',
      [Number(requestedAccountId), userId],
    );
    if (rows[0]) return Number(rows[0].id);
  }
  const normalizedType = ['live', 'demo', 'prop', 'funded', 'challenge'].includes(accountType)
    ? accountType
    : (accountType === 'testnet' ? 'demo' : 'live');
  const cleanName = String(label || brokerName || 'Connected Account').trim().slice(0, 120);
  const cleanBrokerKey = String(brokerId || 'generic').trim().toLowerCase().slice(0, 40);
  const cleanBrokerName = String(brokerName || 'Broker').trim().slice(0, 80);
  const cleanPlatform = platformName ? String(platformName).trim().slice(0, 64) : null;
  const cleanAcctNum = accountIdentifierMasked ? String(accountIdentifierMasked).trim().slice(0, 64) : null;
  const cleanCurrency = String(currency || 'USD').trim().toUpperCase().slice(0, 12) || 'USD';
  const cleanBalance = startingBalance !== null && startingBalance !== undefined && Number.isFinite(Number(startingBalance)) && Number(startingBalance) >= 0
    ? Number(Number(startingBalance).toFixed(2))
    : null;
  const [res] = await db.execute(
    'INSERT INTO tj_trading_accounts (user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, cleanName, cleanBrokerKey, cleanBrokerName, cleanPlatform, cleanAcctNum, normalizedType, cleanCurrency, cleanBalance],
  );
  return Number(res.insertId);
}

async function upsertNormalizedBrokerTrades({ userId, providerKey, externalAccount, tradingAccountId, trades = [], defaultCurrency = 'USD', defaultBrokerName = 'Broker' }) {
  const { rates } = await getUsdRatesMap();
  const conn = await db.getConnection();
  await conn.beginTransaction();

  let importedCount = 0;
  let updatedCount = 0;
  let skippedDuplicates = 0;
  let rejectedCount = 0;
  let openCount = 0;
  let closedCount = 0;
  let firstDate = null;
  let lastDate = null;
  const insertedIds = [];
  const warnings = [];

  try {
    for (const raw of trades) {
      if (!raw || typeof raw !== 'object') continue;
      const ticket = String(raw.externalTicket || '').trim().slice(0, 64);
      if (!ticket) {
        rejectedCount += 1;
        continue;
      }

      const cleanTime = normalizeHhMm(raw.time);
      const cleanExitTime = normalizeHhMm(raw.exitTime);
      const rawSourceObj = raw.rawSource && typeof raw.rawSource === 'object'
        ? raw.rawSource
        : safeParseJson(raw.rawSourceJson, null);

      let parsed;
      try {
        parsed = parseTradePayload({
          ...raw,
          time: cleanTime,
          exitTime: cleanExitTime || null,
          accountId: tradingAccountId,
          brokerName: raw.brokerName || defaultBrokerName,
          accountCurrency: raw.accountCurrency || defaultCurrency,
          pnlMode: raw.pnl !== null && raw.pnl !== undefined && raw.pnl !== '' ? 'manual' : 'auto',
          rawSource: rawSourceObj,
        }, rates, { allowNullStopLoss: true });
      } catch (err) {
        rejectedCount += 1;
        warnings.push(`Skipped ticket ${ticket}: ${err.message}`);
        continue;
      }

      const tradeStatus = parsed.tradeStatus || (parsed.exitPrice !== null || parsed.pnl !== null ? 'closed' : 'open');
      if (tradeStatus === 'open') openCount += 1;
      else closedCount += 1;
      if (!firstDate || parsed.date < firstDate) firstDate = parsed.date;
      if (!lastDate || parsed.date > lastDate) lastDate = parsed.date;

      const rawJsonStr = parsed.rawSourceJson || (typeof raw.rawSourceJson === 'string' ? raw.rawSourceJson.slice(0, 4000) : null);
      const cleanSource = String(raw.externalSource || providerKey).slice(0, 24);
      const cleanAccount = String(externalAccount || '').slice(0, 64);
      const pipsForDb = parsed.pipsResult !== null
        ? parsed.pipsResult
        : csvImport.computeForexPips(parsed.pair, parsed.assetClass || 'custom', parsed.direction, parsed.entry, parsed.exitPrice);

      try {
        const [ins] = await conn.execute(
          `INSERT INTO tj_trades (user_id, pair, direction, entry, stop_loss, take_profit, exit_price, trade_date, trade_time, position_size, pnl, commission, swap, gross_pnl, pnl_mode, quote_to_usd_rate, trading_session, session_mode, trade_timezone, strategy, emotion, discipline, notes, planned_rr, realized_r, price_mode, stop_loss_pips, take_profit_pips, external_source, external_account, external_ticket, account_id, broker_name, asset_class, exit_date, exit_time, contract_size, other_fees, account_currency, pips_result, duration_seconds, order_id, position_id, trade_status, import_batch_id, raw_source_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userId, parsed.pair, parsed.direction, parsed.entry, parsed.stopLoss, parsed.takeProfit, parsed.exitPrice,
            parsed.date, parsed.time, parsed.positionSize, parsed.pnl, parsed.commission, parsed.swap, parsed.grossPnl, parsed.pnlMode, parsed.quoteToUsdRate,
            parsed.tradingSession, parsed.sessionMode, parsed.tradeTimezone,
            parsed.strategy, parsed.emotion, parsed.discipline, parsed.notes, parsed.plannedRR, parsed.realizedR, parsed.priceMode, parsed.stopLossPips, parsed.takeProfitPips,
            cleanSource, cleanAccount, ticket,
            tradingAccountId, parsed.brokerName || defaultBrokerName, parsed.assetClass, parsed.exitDate, parsed.exitTime, parsed.contractSize, parsed.otherFees,
            parsed.accountCurrency || defaultCurrency, pipsForDb, parsed.durationSeconds, parsed.orderId, parsed.positionId,
            tradeStatus, null, rawJsonStr,
          ],
        );
        importedCount += 1;
        insertedIds.push(ins.insertId);
      } catch (insertError) {
        if (insertError && insertError.code === 'ER_DUP_ENTRY') {
          // Non-destructive sync update: update execution/exit/PnL/fee fields ONLY; never overwrite user Journal notes/strategy/emotion/discipline/SL/TP
          const [upd] = await conn.execute(
            'UPDATE tj_trades SET account_id = COALESCE(account_id, ?), exit_price = ?, exit_date = ?, exit_time = ?, position_size = COALESCE(?, position_size), pnl = ?, commission = ?, swap = ?, gross_pnl = ?, other_fees = ?, pips_result = ?, duration_seconds = ?, trade_status = ?, raw_source_json = ?, stop_loss = COALESCE(stop_loss, ?), take_profit = COALESCE(take_profit, ?), planned_rr = COALESCE(planned_rr, ?), realized_r = COALESCE(?, realized_r) WHERE user_id = ? AND external_source = ? AND external_account = ? AND external_ticket = ?',
            [
              tradingAccountId,
              parsed.exitPrice, parsed.exitDate, parsed.exitTime, parsed.positionSize, parsed.pnl,
              parsed.commission, parsed.swap, parsed.grossPnl, parsed.otherFees, pipsForDb,
              parsed.durationSeconds, tradeStatus, rawJsonStr,
              parsed.stopLoss, parsed.takeProfit, parsed.plannedRR, parsed.realizedR,
              userId, cleanSource, cleanAccount, ticket,
            ],
          );
          if (upd.affectedRows) updatedCount += 1;
          else skippedDuplicates += 1;
        } else {
          throw insertError;
        }
      }
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }

  return {
    importedCount,
    updatedCount,
    skippedDuplicates,
    rejectedCount,
    openCount,
    closedCount,
    firstDate,
    lastDate,
    currency: defaultCurrency,
    insertedIds,
    warnings,
  };
}

function computeNextSyncAt(autoSyncEnabled, intervalMinutes) {
  if (!autoSyncEnabled || !intervalMinutes || intervalMinutes <= 0) return null;
  return new Date(Date.now() + Number(intervalMinutes) * 60 * 1000);
}

async function syncBrokerConnectionRecord({ userId, connRow, trigger = 'manual', timeZoneOverride = null }) {
  const connId = Number(connRow.id);
  if (syncInFlight.has(connId)) {
    throw new Error('A synchronisation for this connection is already in progress.');
  }
  syncInFlight.add(connId);

  const adapter = brokerIntegrations.getAdapter(connRow.provider_key);
  const provider = brokerIntegrations.getProvider(connRow.provider_key);
  if (!adapter || !provider) {
    syncInFlight.delete(connId);
    throw new Error(`Unsupported broker provider "${connRow.provider_key}".`);
  }

  try {
    await db.execute(
      'UPDATE tj_broker_connections SET connection_status = ?, last_sync_status = ?, last_error = ?, next_sync_at = COALESCE(?, next_sync_at) WHERE id = ? AND user_id = ?',
      ['syncing', 'syncing', null, connRow.next_sync_at || null, connId, userId],
    );

    const credentials = connRow.encrypted_credentials
      ? brokerIntegrations.vault.decryptJson(connRow.encrypted_credentials)
      : {
          serverName: connRow.server_name,
          accountIdentifier: connRow.account_identifier,
          brokerName: connRow.broker_name,
          accountCurrency: connRow.account_currency || 'USD',
        };

    const syncTz = timeZoneOverride && instruments.isValidTimeZone(timeZoneOverride)
      ? timeZoneOverride
      : (connRow.sync_timezone || 'UTC');

    const result = await adapter.fetchHistory(credentials, {
      cursor: connRow.last_sync_cursor || null,
      timeZone: syncTz,
      providerKey: connRow.provider_key,
    });

    const info = result.accountInfo || {};
    let tradingAccountId = connRow.trading_account_id ? Number(connRow.trading_account_id) : null;
    if (!tradingAccountId) {
      tradingAccountId = await ensureTradingAccountForConnection({
        userId,
        label: connRow.label,
        brokerId: connRow.broker_id,
        brokerName: info.brokerName || connRow.broker_name,
        platformName: info.platformName || connRow.platform_name,
        accountIdentifierMasked: connRow.account_identifier_masked,
        accountType: info.accountType || connRow.account_type || 'live',
        currency: info.currency || connRow.account_currency || 'USD',
        startingBalance: info.balance ?? connRow.account_balance ?? null,
      });
      await db.execute('UPDATE tj_broker_connections SET trading_account_id = ? WHERE id = ? AND user_id = ?', [tradingAccountId, connId, userId]);
    }

    const summary = await upsertNormalizedBrokerTrades({
      userId,
      providerKey: connRow.provider_key,
      externalAccount: connRow.account_identifier,
      tradingAccountId,
      trades: result.trades || [],
      defaultCurrency: info.currency || connRow.account_currency || 'USD',
      defaultBrokerName: info.brokerName || connRow.broker_name,
    });

    const allWarnings = [...(result.warnings || []), ...(summary.warnings || [])];
    const autoSync = Boolean(Number(connRow.auto_sync_enabled ?? 1)) && Boolean(provider.supportsPolling || (connRow.provider_key === 'mt5' && mt5.isBridgeConfigured()));
    const nextSyncAt = computeNextSyncAt(autoSync, Number(connRow.sync_interval_minutes || 15));
    const syncedAt = new Date();
    syncFailureCounts.delete(connId);

    await db.execute(
      'UPDATE tj_broker_connections SET connection_status = ?, encrypted_credentials = COALESCE(?, encrypted_credentials), ingest_token_hash = COALESCE(?, ingest_token_hash), broker_name = COALESCE(?, broker_name), platform_name = COALESCE(?, platform_name), account_currency = COALESCE(?, account_currency), account_balance = COALESCE(?, account_balance), account_equity = COALESCE(?, account_equity), account_leverage = COALESCE(?, account_leverage), account_type = COALESCE(?, account_type), last_sync_status = ?, last_error = ?, last_sync_cursor = COALESCE(?, last_sync_cursor), last_imported_count = ?, next_sync_at = ?, last_synced_at = ? WHERE id = ? AND user_id = ?',
      [
        'connected', null, null,
        info.brokerName ?? null, info.platformName ?? null, info.currency ?? null,
        info.balance ?? null, info.equity ?? null, info.leverage ?? null, info.accountType ?? null,
        'success', null, result.nextCursor ?? null,
        summary.importedCount + summary.updatedCount, nextSyncAt, syncedAt,
        connId, userId,
      ],
    );

    const logMsg = allWarnings.length && !result.trades?.length
      ? allWarnings[0]
      : `${trigger === 'scheduled' ? 'Auto-sync' : 'Sync'} completed: ${summary.importedCount} imported${summary.updatedCount ? `, ${summary.updatedCount} updated` : ''}${summary.skippedDuplicates ? `, ${summary.skippedDuplicates} duplicates skipped` : ''}.`;

    try {
      await db.execute(
        'INSERT INTO tj_broker_sync_logs (user_id, connection_id, source, account_label, status, imported_count, skipped_count, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          userId, connId, connRow.provider_key,
          `${connRow.label} (${connRow.account_identifier_masked})`.slice(0, 120),
          'success',
          summary.importedCount + summary.updatedCount,
          summary.skippedDuplicates,
          String(logMsg).slice(0, 500),
        ],
      );
    } catch {}

    const [updatedRows] = await db.execute(
      'SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1',
      [connId, userId],
    );

    return {
      connection: updatedRows[0] ? formatBrokerConnectionRow(updatedRows[0]) : null,
      summary: {
        ...summary,
        tradingAccountId,
        warnings: allWarnings,
      },
    };
  } catch (error) {
    const failures = (syncFailureCounts.get(connId) || 0) + 1;
    syncFailureCounts.set(connId, failures);
    const nextState = error && error.isExpired ? 'expired' : 'error';
    const interval = Number(connRow.sync_interval_minutes || 15);
    const backoffMinutes = Math.min(240, interval * (2 ** Math.min(4, failures - 1)));
    const nextRetry = nextState === 'expired' ? null : new Date(Date.now() + backoffMinutes * 60 * 1000);
    const msg = String(error?.message || 'Broker synchronisation failed.').slice(0, 500);

    await db.execute(
      'UPDATE tj_broker_connections SET connection_status = ?, last_sync_status = ?, last_error = ?, next_sync_at = COALESCE(?, next_sync_at) WHERE id = ? AND user_id = ?',
      [nextState, 'error', msg, nextRetry, connId, userId],
    ).catch(() => {});

    try {
      await db.execute(
        'INSERT INTO tj_broker_sync_logs (user_id, connection_id, source, account_label, status, imported_count, skipped_count, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          userId, connId, connRow.provider_key,
          `${connRow.label} (${connRow.account_identifier_masked})`.slice(0, 120),
          nextState, 0, 0, msg,
        ],
      );
    } catch {}

    throw error;
  } finally {
    syncInFlight.delete(connId);
  }
}

async function runScheduledBrokerSyncs() {
  if (!db) return;
  try {
    const [dueRows] = await db.execute(
      "SELECT * FROM tj_broker_connections WHERE connection_status = 'connected' AND auto_sync_enabled = 1 AND encrypted_credentials IS NOT NULL AND (next_sync_at IS NULL OR next_sync_at <= UTC_TIMESTAMP())",
    );
    for (const row of dueRows) {
      const provider = brokerIntegrations.getProvider(row.provider_key);
      const canPoll = Boolean(provider && (provider.supportsPolling || (row.provider_key === 'mt5' && mt5.isBridgeConfigured())));
      if (!canPoll || syncInFlight.has(Number(row.id))) continue;
      syncBrokerConnectionRecord({ userId: Number(row.user_id), connRow: row, trigger: 'scheduled' }).catch(() => {});
    }
  } catch {}
}

function startBrokerSyncScheduler() {
  if (syncSchedulerTimer) return;
  syncSchedulerTimer = setInterval(runScheduledBrokerSyncs, 60 * 1000);
  if (typeof syncSchedulerTimer.unref === 'function') syncSchedulerTimer.unref();
}

function signOAuthStateCookie(payloadStr) {
  const secret = process.env.CREDENTIALS_ENCRYPTION_KEY || process.env.CTRADER_CLIENT_SECRET || 'tradevera-oauth-ephemeral';
  return crypto.createHmac('sha256', String(secret)).update(payloadStr).digest('hex').slice(0, 24);
}

async function handleBrokerIntegrationsApi(req, res, pathname, url) {
  if (!pathname.startsWith('/api/integrations')) return false;
  if (pathname.startsWith('/api/integrations/mt5/')) return false;

  // Desktop EA push endpoint authenticates with scoped Bearer ingest token (not browser cookies / origin)
  const ingestMatch = pathname.match(/^\/api\/integrations\/ingest\/(mt5|mt4)$/);
  if (ingestMatch) {
    allowCrossOrigin(req, res, 'POST, OPTIONS');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    if (req.method !== 'POST') return sendError(res, 405, 'Method not allowed.');

    const platform = ingestMatch[1];
    const authHeader = String(req.headers.authorization || '').trim();
    const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!rawToken) return sendError(res, 401, 'Missing Bearer ingest token.');

    const tokenHashHex = brokerIntegrations.vault.hashToken(rawToken);
    const [connRows] = await db.execute(
      'SELECT * FROM tj_broker_connections WHERE ingest_token_hash = ? AND provider_key = ? LIMIT 1',
      [tokenHashHex, platform],
    );
    const connRow = connRows[0];
    if (!connRow || connRow.connection_status === 'disconnected') {
      return sendError(res, 401, 'Invalid or revoked broker ingest token.');
    }

    try {
      const body = await readBody(req, 4 * 1024 * 1024);
      const acctMeta = body.account && typeof body.account === 'object' ? body.account : {};
      if (acctMeta.login && String(acctMeta.login).trim() !== String(connRow.account_identifier).trim()) {
        return sendError(res, 403, 'Account login does not match the registered read-only connection.');
      }
      const userId = Number(connRow.user_id);
      const acctCurrency = String(acctMeta.currency || connRow.account_currency || 'USD').toUpperCase().slice(0, 12);
      const brokerName = acctMeta.broker ? String(acctMeta.broker).trim().slice(0, 120) : connRow.broker_name;

      let tradingAccountId = connRow.trading_account_id ? Number(connRow.trading_account_id) : null;
      if (!tradingAccountId) {
        tradingAccountId = await ensureTradingAccountForConnection({
          userId,
          label: connRow.label,
          brokerId: connRow.broker_id,
          brokerName,
          platformName: connRow.platform_name,
          accountIdentifierMasked: connRow.account_identifier_masked,
          accountType: connRow.account_type || 'live',
          currency: acctCurrency,
          startingBalance: acctMeta.balance ?? null,
        });
        await db.execute('UPDATE tj_broker_connections SET trading_account_id = ? WHERE id = ? AND user_id = ?', [tradingAccountId, connRow.id, userId]);
      }

      const rawTrades = Array.isArray(body.trades) ? body.trades.slice(0, 500) : [];
      const normalized = brokerIntegrations.metatrader.normalizeIngestTrades(rawTrades, {
        providerKey: platform,
        brokerName,
        accountCurrency: acctCurrency,
        timeZone: connRow.sync_timezone || 'UTC',
      });

      const summary = await upsertNormalizedBrokerTrades({
        userId,
        providerKey: platform,
        externalAccount: connRow.account_identifier,
        tradingAccountId,
        trades: normalized,
        defaultCurrency: acctCurrency,
        defaultBrokerName: brokerName,
      });

      const balance = Number.isFinite(Number(acctMeta.balance)) ? Number(Number(acctMeta.balance).toFixed(2)) : null;
      const equity = Number.isFinite(Number(acctMeta.equity)) ? Number(Number(acctMeta.equity).toFixed(2)) : null;
      const leverage = acctMeta.leverage ? String(acctMeta.leverage).slice(0, 32) : null;
      const nowDate = new Date();

      await db.execute(
        'UPDATE tj_broker_connections SET connection_status = ?, encrypted_credentials = COALESCE(?, encrypted_credentials), ingest_token_hash = COALESCE(?, ingest_token_hash), broker_name = COALESCE(?, broker_name), platform_name = COALESCE(?, platform_name), account_currency = COALESCE(?, account_currency), account_balance = COALESCE(?, account_balance), account_equity = COALESCE(?, account_equity), account_leverage = COALESCE(?, account_leverage), account_type = COALESCE(?, account_type), last_sync_status = ?, last_error = ?, last_sync_cursor = COALESCE(?, last_sync_cursor), last_imported_count = ?, next_sync_at = ?, last_synced_at = ? WHERE id = ? AND user_id = ?',
        [
          'connected', null, null,
          brokerName, null, acctCurrency,
          balance, equity, leverage, null,
          'success', null, String(Date.now()),
          summary.importedCount + summary.updatedCount, null, nowDate,
          connRow.id, userId,
        ],
      );

      try {
        await db.execute(
          'INSERT INTO tj_broker_sync_logs (user_id, connection_id, source, account_label, status, imported_count, skipped_count, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            userId, connRow.id, platform,
            `${connRow.label} (${connRow.account_identifier_masked})`.slice(0, 120),
            'success',
            summary.importedCount + summary.updatedCount,
            summary.skippedDuplicates,
            `${platform.toUpperCase()} EA push: ${summary.importedCount} imported${summary.updatedCount ? `, ${summary.updatedCount} updated` : ''}${summary.skippedDuplicates ? `, ${summary.skippedDuplicates} duplicates skipped` : ''}.`.slice(0, 500),
          ],
        );
      } catch {}

      sendJson(res, 200, {
        ok: true,
        tradingAccountId,
        importedCount: summary.importedCount,
        updatedCount: summary.updatedCount,
        skippedDuplicates: summary.skippedDuplicates,
        isInvestor: acctMeta.isInvestor ?? null,
      });
    } catch (error) {
      sendError(res, 400, error.message);
    }
    return true;
  }

  allowCrossOrigin(req, res, 'GET, POST, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !isSameOrigin(req)) {
    const hasPreviewBearer = usingMockDb && String(req.headers.authorization || '').startsWith('Bearer ');
    if (!hasPreviewBearer) return sendError(res, 403, 'Cross-origin broker mutations are not permitted.');
  }
  const user = await requireUser(req, res);
  if (!user) return true;

  if (pathname === '/api/integrations/catalog' && req.method === 'GET') {
    const catalog = brokerIntegrations.getPublicCatalog();
    sendJson(res, 200, {
      ...catalog,
      capabilities: {
        encryptionAvailable: brokerIntegrations.vault.isEncryptionAvailable(),
        encryptionConfigured: brokerIntegrations.vault.hasConfiguredEncryptionKey(),
        mt5BridgeConfigured: mt5.isBridgeConfigured(),
        ctraderOAuthConfigured: brokerIntegrations.ctrader.getOAuthServerConfig().configured,
        ingestBaseUrl: `${publicOrigin(req)}/api/integrations/ingest`,
      },
    });
    return true;
  }

  if (pathname === '/api/integrations/oauth/ctrader/start' && req.method === 'GET') {
    try {
      const env = url.searchParams.get('environment') === 'demo' ? 'demo' : 'live';
      const nonce = crypto.randomBytes(18).toString('hex');
      const payload = `${nonce}.${user.id}.${env}`;
      const sig = signOAuthStateCookie(payload);
      setCookie(res, req, 'tj_ctrader_oauth', `${payload}.${sig}`, 600);
      const callbackUri = `${publicOrigin(req)}/api/integrations/oauth/ctrader/callback`;
      const authUrl = brokerIntegrations.ctrader.buildOAuthAuthorizeUrl({ redirectUri: callbackUri, state: nonce });
      redirect(res, authUrl);
    } catch (err) {
      redirect(res, `/broker-integration.html?oauth_error=${encodeURIComponent(err.message)}`);
    }
    return true;
  }

  if (pathname === '/api/integrations/oauth/ctrader/callback' && req.method === 'GET') {
    const cookies = parseCookies(req);
    const cookieVal = cookies.tj_ctrader_oauth || '';
    setCookie(res, req, 'tj_ctrader_oauth', '', 0);
    const [expectedNonce, cookieUserId, env, sig] = cookieVal.split('.');
    const stateParam = url.searchParams.get('state') || '';
    const code = url.searchParams.get('code') || '';
    const expectedSig = expectedNonce ? signOAuthStateCookie(`${expectedNonce}.${cookieUserId}.${env}`) : '';
    if (!code || !stateParam || !expectedNonce || stateParam !== expectedNonce || sig !== expectedSig || Number(cookieUserId) !== Number(user.id)) {
      redirect(res, `/broker-integration.html?oauth_error=${encodeURIComponent('cTrader OAuth state check failed. Please try again.')}`);
      return true;
    }
    try {
      const callbackUri = `${publicOrigin(req)}/api/integrations/oauth/ctrader/callback`;
      const tokens = await brokerIntegrations.ctrader.exchangeOAuthCode({ code, redirectUri: callbackUri });
      const accounts = await brokerIntegrations.ctrader.listAccountsForToken({
        accessToken: tokens.accessToken,
        environment: env === 'demo' ? 'demo' : 'live',
      });
      const sealed = brokerIntegrations.vault.encryptJson({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        environment: env === 'demo' ? 'demo' : 'live',
        accounts: accounts.map((a) => ({
          ctidTraderAccountId: String(a.ctidTraderAccountId),
          isLive: Boolean(a.isLive),
          traderLogin: a.traderLogin || null,
          brokerTitle: a.brokerTitleShort || null,
        })),
      });
      setCookie(res, req, 'tj_ctrader_pending', sealed, 300);
      redirect(res, '/broker-integration.html?ctrader_oauth=ready');
    } catch (err) {
      redirect(res, `/broker-integration.html?oauth_error=${encodeURIComponent(err.message)}`);
    }
    return true;
  }

  if (pathname === '/api/integrations/oauth/ctrader/pending' && req.method === 'GET') {
    const cookies = parseCookies(req);
    const sealed = cookies.tj_ctrader_pending || '';
    if (!sealed) return sendError(res, 404, 'No pending cTrader OAuth session found.');
    try {
      const data = brokerIntegrations.vault.decryptJson(sealed);
      sendJson(res, 200, {
        environment: data.environment || 'live',
        accounts: data.accounts || [],
      });
    } catch (err) {
      sendError(res, 400, err.message);
    }
    return true;
  }

  if (pathname === '/api/integrations/connections' && req.method === 'GET') {
    const [connRows] = await db.execute(
      'SELECT * FROM tj_broker_connections WHERE user_id = ? ORDER BY created_at DESC, id DESC',
      [user.id],
    );
    const [legacyMt5Rows] = await db.execute(
      'SELECT id, label, server_name, account_login, connection_status, broker_name, account_currency, account_balance, account_equity, account_leverage, account_type, last_sync_status, last_error, last_synced_at, created_at FROM tj_mt5_connections WHERE user_id = ? ORDER BY created_at DESC',
      [user.id],
    );
    const [importedRows] = await db.execute(
      'SELECT external_source, external_account, account_id, created_at FROM tj_trades WHERE user_id = ? AND external_source IS NOT NULL',
      [user.id],
    );
    const tradeCountByAcct = new Map();
    let latestImportAt = 0;
    for (const row of importedRows) {
      if (row.account_id) {
        const key = Number(row.account_id);
        tradeCountByAcct.set(key, (tradeCountByAcct.get(key) || 0) + 1);
      }
      const ts = row.created_at ? new Date(row.created_at).getTime() : 0;
      if (ts > latestImportAt) latestImportAt = ts;
    }

    let syncLogs = [];
    try {
      const [logRows] = await db.execute(
        'SELECT id, connection_id, source, account_label, status, imported_count, skipped_count, message, created_at FROM tj_broker_sync_logs WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 20',
        [user.id],
      );
      syncLogs = logRows.map((l) => ({
        id: l.id,
        connectionId: l.connection_id,
        source: l.source,
        accountLabel: l.account_label,
        status: l.status,
        importedCount: Number(l.imported_count || 0),
        skippedCount: Number(l.skipped_count || 0),
        message: l.message || null,
        createdAt: l.created_at,
      }));
    } catch {}

    sendJson(res, 200, {
      connections: connRows.map((r) => formatBrokerConnectionRow(r, tradeCountByAcct)),
      legacyMt5Accounts: legacyMt5Rows.map((a) => ({
        id: a.id,
        label: a.label,
        serverName: a.server_name,
        accountNumberMasked: mt5.maskAccountNumber(a.account_login),
        connectionStatus: a.connection_status || 'pending',
        brokerName: a.broker_name || null,
        currency: a.account_currency || null,
        balance: a.account_balance === null || a.account_balance === undefined ? null : Number(a.account_balance),
        equity: a.account_equity === null || a.account_equity === undefined ? null : Number(a.account_equity),
        leverage: a.account_leverage || null,
        accountType: a.account_type || null,
        lastSyncStatus: a.last_sync_status || 'idle',
        lastError: a.last_error || null,
        lastSyncedAt: a.last_synced_at,
        createdAt: a.created_at,
      })),
      importedTotalTrades: importedRows.length,
      lastImportAt: latestImportAt ? new Date(latestImportAt).toISOString() : null,
      syncLogs,
      capabilities: {
        encryptionAvailable: brokerIntegrations.vault.isEncryptionAvailable(),
        encryptionConfigured: brokerIntegrations.vault.hasConfiguredEncryptionKey(),
        mt5BridgeConfigured: mt5.isBridgeConfigured(),
        ctraderOAuthConfigured: brokerIntegrations.ctrader.getOAuthServerConfig().configured,
      },
    });
    return true;
  }

  if (pathname === '/api/integrations/connections' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      const brokerItem = body.brokerId ? brokerIntegrations.getBrokerItem(String(body.brokerId)) : null;
      if (brokerItem && brokerItem.syncMode !== 'api') {
        return sendError(res, 400, `${brokerItem.name} does not use direct API auto-sync. Please use Tradevera CSV / HTML report upload.`);
      }
      const providerKey = String(brokerItem?.providerKey || body.providerKey || '').toLowerCase();
      const provider = brokerIntegrations.getProvider(providerKey);
      const adapter = brokerIntegrations.getAdapter(providerKey);
      if (!provider || !adapter) {
        return sendError(res, 400, 'Selected broker or platform does not have an active direct connector. Use Tradevera CSV Upload instead.');
      }

      const rawCreds = body.credentials && typeof body.credentials === 'object' ? { ...body.credentials } : { ...body };
      // Allow completing cTrader connection from pending OAuth cookie without exposing accessToken in client JS
      if (providerKey === 'ctrader' && !rawCreds.accessToken) {
        const pendingCookie = parseCookies(req).tj_ctrader_pending;
        if (pendingCookie) {
          const pending = brokerIntegrations.vault.decryptJson(pendingCookie);
          rawCreds.accessToken = pending.accessToken;
          if (!rawCreds.environment && pending.environment) rawCreds.environment = pending.environment;
          setCookie(res, req, 'tj_ctrader_pending', '', 0);
        }
      }

      if (brokerItem && !rawCreds.brokerName) rawCreds.brokerName = brokerItem.brokerName;
      if (providerKey === 'mt5' && rawCreds.investorPassword && !mt5.isBridgeConfigured()) {
        // Ignore optional investorPassword when no bridge is configured and proceed in Desktop EA Push mode cleanly, unless user explicitly requested bridgeOnly
        if (body.mode === 'bridge') {
          return sendError(res, 501, 'External MT5_BRIDGE_URL is not configured on this server. Select Desktop EA Push (Free) or Report Upload instead.');
        }
        delete rawCreds.investorPassword;
      }

      const accountInfo = await adapter.validateConnection(rawCreds, providerKey);
      const accountIdentifier = String(accountInfo.accountIdentifier || '').trim().slice(0, 128);
      if (!accountIdentifier) {
        return sendError(res, 400, 'Could not determine account identifier from broker response.');
      }

      const maskedId = brokerIntegrations.vault.maskIdentifier(accountIdentifier);
      const label = String(rawCreds.label || body.label || `${brokerItem?.name || accountInfo.brokerName} (${maskedId})`).trim().slice(0, 120);
      const environment = String(rawCreds.environment || (accountInfo.accountType === 'demo' ? 'demo' : 'live')).slice(0, 24);
      const syncTimezone = instruments.isValidTimeZone(body.timeZone || user.preferred_timezone)
        ? String(body.timeZone || user.preferred_timezone)
        : 'UTC';
      const autoSyncEnabled = body.autoSyncEnabled === undefined ? true : Boolean(body.autoSyncEnabled);
      const syncIntervalMinutes = Math.min(1440, Math.max(5, Number(body.syncIntervalMinutes || provider.defaultSyncIntervalMinutes || 15)));

      let encryptedCredentials = null;
      let ingestTokenInfo = null;

      if (providerKey === 'mt5' || providerKey === 'mt4') {
        if (rawCreds.investorPassword && mt5.isBridgeConfigured()) {
          encryptedCredentials = brokerIntegrations.vault.encryptJson(rawCreds);
        } else {
          ingestTokenInfo = brokerIntegrations.vault.createIngestToken();
          encryptedCredentials = brokerIntegrations.vault.encryptJson({
            serverName: rawCreds.serverName,
            accountIdentifier,
            brokerName: accountInfo.brokerName,
            accountCurrency: accountInfo.currency || 'USD',
          });
        }
      } else {
        encryptedCredentials = brokerIntegrations.vault.encryptJson(rawCreds);
      }

      const tradingAccountId = await ensureTradingAccountForConnection({
        userId: user.id,
        requestedAccountId: body.tradingAccountId || null,
        label,
        brokerId: brokerItem?.id || providerKey,
        brokerName: accountInfo.brokerName,
        platformName: accountInfo.platformName,
        accountIdentifierMasked: maskedId,
        accountType: accountInfo.accountType || 'live',
        currency: accountInfo.currency || 'USD',
        startingBalance: accountInfo.balance ?? null,
      });

      const canPoll = Boolean(provider.supportsPolling || (providerKey === 'mt5' && rawCreds.investorPassword && mt5.isBridgeConfigured()));
      const nextSyncAt = canPoll && autoSyncEnabled ? computeNextSyncAt(true, syncIntervalMinutes) : null;

      const [ins] = await db.execute(
        'INSERT INTO tj_broker_connections (user_id, trading_account_id, provider_key, broker_id, broker_name, platform_name, label, auth_method, environment, account_identifier, account_identifier_masked, server_name, encrypted_credentials, ingest_token_hash, connection_status, auto_sync_enabled, sync_interval_minutes, sync_timezone, last_sync_cursor, next_sync_at, last_sync_status, last_imported_count, last_error, account_currency, account_balance, account_equity, account_leverage, account_type, last_synced_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          user.id, tradingAccountId, providerKey, brokerItem?.id || providerKey,
          accountInfo.brokerName, accountInfo.platformName || provider.name, label,
          provider.authMethod, environment, accountIdentifier, maskedId,
          rawCreds.serverName ? String(rawCreds.serverName).slice(0, 120) : null,
          encryptedCredentials, ingestTokenInfo ? ingestTokenInfo.tokenHash : null,
          'connected', autoSyncEnabled ? 1 : 0, syncIntervalMinutes, syncTimezone,
          null, nextSyncAt, 'idle', 0, null,
          accountInfo.currency || 'USD', accountInfo.balance ?? null, accountInfo.equity ?? null,
          accountInfo.leverage || null, accountInfo.accountType || 'live', null,
        ],
      );

      const connId = Number(ins.insertId);
      try {
        await db.execute(
          'INSERT INTO tj_broker_sync_logs (user_id, connection_id, source, account_label, status, imported_count, skipped_count, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            user.id, connId, providerKey, `${label} (${maskedId})`.slice(0, 120),
            'connected', 0, 0,
            `Connected ${accountInfo.brokerName} (${accountInfo.platformName || provider.name}) in strictly read-only mode.`,
          ],
        );
      } catch {}

      const [savedRows] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
      let savedConn = savedRows[0];
      let initialSync = null;

      // Immediately retrieve initial trade history for polling-capable direct APIs / OAuth / bridge
      if (canPoll && body.skipInitialSync !== true) {
        try {
          const syncOut = await syncBrokerConnectionRecord({ userId: user.id, connRow: savedConn, trigger: 'initial', timeZoneOverride: syncTimezone });
          if (syncOut.connection) savedConn = null;
          initialSync = syncOut;
        } catch (syncErr) {
          initialSync = { error: syncErr.message };
        }
      }

      const [latestRows] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
      const finalConn = latestRows[0] ? formatBrokerConnectionRow(latestRows[0]) : (initialSync?.connection || null);

      const eaPayload = ingestTokenInfo
        ? {
            fileName: `TradeVera_${providerKey.toUpperCase()}_Sync.${providerKey === 'mt4' ? 'mq4' : 'mq5'}`,
            ingestUrl: `${publicOrigin(req)}/api/integrations/ingest/${providerKey}`,
            ingestToken: ingestTokenInfo.rawToken,
            ingestTokenMasked: ingestTokenInfo.masked,
          }
        : null;

      const savedNotice = accountInfo.vaultOnly
        ? `Read-only credentials for ${accountInfo.brokerName} encrypted with AES-256-GCM and saved securely on the server. Automated background polling is rolling out next; CSV upload stays available with duplicate protection.`
        : null;

      sendJson(res, 201, {
        ok: true,
        connection: finalConn,
        initialSummary: initialSync?.summary || null,
        initialSyncError: initialSync?.error || null,
        eaSetup: eaPayload,
        vaultOnly: Boolean(accountInfo.vaultOnly),
        savedNotice,
      });
    } catch (error) {
      if (error && error.code === 'ER_DUP_ENTRY') {
        return sendError(res, 409, 'This broker account is already saved. Click Reconnect or Manage on the existing connection card.');
      }
      sendError(res, error.status || 400, error.message);
    }
    return true;
  }

  const connPatchMatch = pathname.match(/^\/api\/integrations\/connections\/(\d+)$/);
  if (connPatchMatch && req.method === 'PATCH') {
    const connId = Number(connPatchMatch[1]);
    const [rows] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
    if (!rows[0]) return sendError(res, 404, 'Broker connection not found.');
    try {
      const body = await readBody(req);
      const cur = rows[0];
      const label = body.label !== undefined ? String(body.label || '').trim().slice(0, 120) : cur.label;
      if (!label) return sendError(res, 400, 'Connection label cannot be empty.');
      const autoSyncEnabled = body.autoSyncEnabled !== undefined ? Boolean(body.autoSyncEnabled) : Boolean(Number(cur.auto_sync_enabled));
      const syncIntervalMinutes = body.syncIntervalMinutes !== undefined
        ? Math.min(1440, Math.max(5, Number(body.syncIntervalMinutes || 15)))
        : Number(cur.sync_interval_minutes || 15);
      const syncTimezone = body.syncTimezone !== undefined
        ? (instruments.isValidTimeZone(body.syncTimezone) ? String(body.syncTimezone) : cur.sync_timezone)
        : (cur.sync_timezone || 'UTC');
      const provider = brokerIntegrations.getProvider(cur.provider_key);
      const canPoll = Boolean(provider && (provider.supportsPolling || (cur.provider_key === 'mt5' && mt5.isBridgeConfigured())));
      const nextSyncAt = cur.connection_status === 'connected' && canPoll && autoSyncEnabled
        ? computeNextSyncAt(true, syncIntervalMinutes)
        : null;

      await db.execute(
        'UPDATE tj_broker_connections SET label = ?, auto_sync_enabled = ?, sync_interval_minutes = ?, sync_timezone = ?, next_sync_at = ? WHERE id = ? AND user_id = ?',
        [label, autoSyncEnabled ? 1 : 0, syncIntervalMinutes, syncTimezone, nextSyncAt, connId, user.id],
      );
      const [updated] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
      sendJson(res, 200, { ok: true, connection: formatBrokerConnectionRow(updated[0]) });
    } catch (err) {
      sendError(res, 400, err.message);
    }
    return true;
  }

  if (connPatchMatch && req.method === 'DELETE') {
    const connId = Number(connPatchMatch[1]);
    const [result] = await db.execute('DELETE FROM tj_broker_connections WHERE id = ? AND user_id = ?', [connId, user.id]);
    if (!result.affectedRows) return sendError(res, 404, 'Broker connection not found.');
    sendJson(res, 200, { ok: true });
    return true;
  }

  const connSyncMatch = pathname.match(/^\/api\/integrations\/connections\/(\d+)\/sync$/);
  if (connSyncMatch && req.method === 'POST') {
    const connId = Number(connSyncMatch[1]);
    const [rows] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
    if (!rows[0]) return sendError(res, 404, 'Broker connection not found.');
    if (rows[0].connection_status === 'disconnected' || !rows[0].encrypted_credentials) {
      return sendError(res, 400, 'This connection is disconnected or revoked. Click Reconnect to restore credentials before syncing.');
    }
    try {
      const body = await readBody(req).catch(() => ({}));
      const connRow = body.fullResync ? { ...rows[0], last_sync_cursor: null } : rows[0];
      const result = await syncBrokerConnectionRecord({
        userId: user.id,
        connRow,
        trigger: 'manual',
        timeZoneOverride: body.timeZone || null,
      });
      sendJson(res, 200, { ok: true, ...result });
    } catch (error) {
      sendError(res, error.status || 400, error.message);
    }
    return true;
  }

  const connDisconnectMatch = pathname.match(/^\/api\/integrations\/connections\/(\d+)\/disconnect$/);
  if (connDisconnectMatch && req.method === 'POST') {
    const connId = Number(connDisconnectMatch[1]);
    const [rows] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
    if (!rows[0]) return sendError(res, 404, 'Broker connection not found.');
    await db.execute(
      'UPDATE tj_broker_connections SET connection_status = ?, last_sync_status = ?, last_error = ?, encrypted_credentials = NULL, ingest_token_hash = NULL, auto_sync_enabled = 0, next_sync_at = NULL WHERE id = ? AND user_id = ?',
      ['disconnected', 'idle', null, connId, user.id],
    );
    try {
      await db.execute(
        'INSERT INTO tj_broker_sync_logs (user_id, connection_id, source, account_label, status, imported_count, skipped_count, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          user.id, connId, rows[0].provider_key,
          `${rows[0].label} (${rows[0].account_identifier_masked})`.slice(0, 120),
          'disconnected', 0, 0,
          'Connection disconnected and stored credentials/ingest tokens revoked. Imported Journal trades preserved.',
        ],
      );
    } catch {}
    sendJson(res, 200, { ok: true, connectionStatus: 'disconnected' });
    return true;
  }

  const connReconnectMatch = pathname.match(/^\/api\/integrations\/connections\/(\d+)\/reconnect$/);
  if (connReconnectMatch && req.method === 'POST') {
    const connId = Number(connReconnectMatch[1]);
    const [rows] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
    if (!rows[0]) return sendError(res, 404, 'Broker connection not found.');
    const cur = rows[0];
    const adapter = brokerIntegrations.getAdapter(cur.provider_key);
    const provider = brokerIntegrations.getProvider(cur.provider_key);
    if (!adapter || !provider) return sendError(res, 400, 'Provider adapter unavailable.');

    try {
      const body = await readBody(req).catch(() => ({}));
      const rawCreds = body.credentials && typeof body.credentials === 'object'
        ? { ...body.credentials }
        : (cur.encrypted_credentials ? brokerIntegrations.vault.decryptJson(cur.encrypted_credentials) : null);

      if (!rawCreds) {
        return sendError(res, 400, 'Credentials were revoked when disconnecting. Re-enter your read-only API credentials to reconnect.');
      }
      if (!rawCreds.accountIdentifier && cur.account_identifier) rawCreds.accountIdentifier = cur.account_identifier;
      if (!rawCreds.serverName && cur.server_name) rawCreds.serverName = cur.server_name;
      if (!rawCreds.brokerName && cur.broker_name) rawCreds.brokerName = cur.broker_name;

      const accountInfo = await adapter.validateConnection(rawCreds, cur.provider_key);
      const encryptedCredentials = brokerIntegrations.vault.encryptJson(rawCreds);
      let newIngestToken = null;
      let newIngestHash = null;
      if ((cur.provider_key === 'mt5' || cur.provider_key === 'mt4') && !(rawCreds.investorPassword && mt5.isBridgeConfigured())) {
        newIngestToken = brokerIntegrations.vault.createIngestToken();
        newIngestHash = newIngestToken.tokenHash;
      }

      const canPoll = Boolean(provider.supportsPolling || (cur.provider_key === 'mt5' && rawCreds.investorPassword && mt5.isBridgeConfigured()));
      const nextSyncAt = canPoll ? computeNextSyncAt(true, Number(cur.sync_interval_minutes || 15)) : null;

      await db.execute(
        'UPDATE tj_broker_connections SET connection_status = ?, encrypted_credentials = COALESCE(?, encrypted_credentials), ingest_token_hash = COALESCE(?, ingest_token_hash), broker_name = COALESCE(?, broker_name), platform_name = COALESCE(?, platform_name), account_currency = COALESCE(?, account_currency), account_balance = COALESCE(?, account_balance), account_equity = COALESCE(?, account_equity), account_leverage = COALESCE(?, account_leverage), account_type = COALESCE(?, account_type), last_sync_status = ?, last_error = ?, last_sync_cursor = COALESCE(?, last_sync_cursor), last_imported_count = ?, next_sync_at = ?, last_synced_at = ? WHERE id = ? AND user_id = ?',
        [
          'connected', encryptedCredentials, newIngestHash,
          accountInfo.brokerName ?? null, accountInfo.platformName ?? null, accountInfo.currency ?? null,
          accountInfo.balance ?? null, accountInfo.equity ?? null, accountInfo.leverage ?? null, accountInfo.accountType ?? null,
          'idle', null, null, Number(cur.last_imported_count || 0), nextSyncAt, new Date(),
          connId, user.id,
        ],
      );

      const [updated] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
      sendJson(res, 200, {
        ok: true,
        connection: formatBrokerConnectionRow(updated[0]),
        eaSetup: newIngestToken
          ? {
              fileName: `TradeVera_${cur.provider_key.toUpperCase()}_Sync.${cur.provider_key === 'mt4' ? 'mq4' : 'mq5'}`,
              ingestUrl: `${publicOrigin(req)}/api/integrations/ingest/${cur.provider_key}`,
              ingestToken: newIngestToken.rawToken,
              ingestTokenMasked: newIngestToken.masked,
            }
          : null,
      });
    } catch (error) {
      sendError(res, error.status || 400, error.message);
    }
    return true;
  }

  const connEaMatch = pathname.match(/^\/api\/integrations\/connections\/(\d+)\/ea$/);
  if (connEaMatch && req.method === 'GET') {
    const connId = Number(connEaMatch[1]);
    const [rows] = await db.execute('SELECT * FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1', [connId, user.id]);
    if (!rows[0]) return sendError(res, 404, 'Broker connection not found.');
    const cur = rows[0];
    if (cur.provider_key !== 'mt5' && cur.provider_key !== 'mt4') {
      return sendError(res, 400, 'Expert Advisor download is only applicable to MT4 and MT5 connections.');
    }
    const tokenObj = brokerIntegrations.vault.createIngestToken();
    await db.execute(
      'UPDATE tj_broker_connections SET ingest_token_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
      [tokenObj.tokenHash, connId, user.id],
    );
    const ingestUrl = `${publicOrigin(req)}/api/integrations/ingest/${cur.provider_key}`;
    const fileName = `TradeVera_${cur.provider_key.toUpperCase()}_Sync.${cur.provider_key === 'mt4' ? 'mq4' : 'mq5'}`;
    const source = brokerIntegrations.metatrader.generateEaSource({
      platform: cur.provider_key,
      ingestUrl,
      ingestToken: tokenObj.rawToken,
      serverName: cur.server_name || '',
      accountLogin: cur.account_identifier || '',
    });

    if (url.searchParams.get('format') === 'json') {
      sendJson(res, 200, {
        fileName,
        ingestUrl,
        ingestToken: tokenObj.rawToken,
        ingestTokenMasked: tokenObj.masked,
        source,
      });
      return true;
    }

    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'no-store',
    });
    res.end(source);
    return true;
  }

  return sendError(res, 404, 'Integration route not found.');
}

async function handleAccountsApi(req, res, pathname) {
  if (!pathname.startsWith('/api/accounts')) return false;
  allowCrossOrigin(req, res, 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  const user = await requireUser(req, res);
  if (!user) return true;

  const formatAccount = (row, stats = null) => ({
    id: Number(row.id),
    name: row.name,
    brokerKey: row.broker_key || 'generic',
    brokerName: row.broker_name || 'Custom Broker',
    platform: row.platform || '',
    accountNumber: row.account_number || '',
    accountType: row.account_type || 'live',
    currency: row.currency || 'USD',
    startingBalance: row.starting_balance === null || row.starting_balance === undefined ? null : Number(row.starting_balance),
    createdAt: row.created_at,
    stats,
  });

  if (pathname === '/api/accounts' && req.method === 'GET') {
    const { accountRows } = await loadUserAccountsMap(user.id);
    const [tradeRows] = await db.execute(`SELECT ${tradeColumns} FROM tj_trades WHERE user_id = ? ORDER BY trade_date ASC, id ASC`, [user.id]);
    const allTrades = tradeRows.map((r) => formatTrade(r));

    const accounts = accountRows.map((acct) => {
      const acctTrades = allTrades.filter((t) => t.accountId === Number(acct.id));
      const closed = acctTrades.filter((t) => t.outcome !== 'open');
      const wins = closed.filter((t) => t.outcome === 'win').length;
      const losses = closed.filter((t) => t.outcome === 'loss').length;
      const pnlList = closed.filter((t) => t.pnl !== null);
      const netPnl = pnlList.length ? Number(pnlList.reduce((s, t) => s + t.pnl, 0).toFixed(2)) : null;
      const grossWin = Number(pnlList.filter((t) => t.pnl > 0).reduce((s, t) => s + t.pnl, 0).toFixed(2));
      const grossLoss = Number(pnlList.filter((t) => t.pnl < 0).reduce((s, t) => s + Math.abs(t.pnl), 0).toFixed(2));
      const commission = Number(acctTrades.reduce((s, t) => s + (t.commission || 0), 0).toFixed(2));
      const swap = Number(acctTrades.reduce((s, t) => s + (t.swap || 0), 0).toFixed(2));
      const otherFees = Number(acctTrades.reduce((s, t) => s + (t.otherFees || 0), 0).toFixed(2));
      const startBal = acct.starting_balance !== null && acct.starting_balance !== undefined ? Number(acct.starting_balance) : null;
      return formatAccount(acct, {
        totalTrades: acctTrades.length,
        closedTrades: closed.length,
        openTrades: acctTrades.length - closed.length,
        wins,
        losses,
        winRate: closed.length ? Number(((wins / closed.length) * 100).toFixed(2)) : 0,
        netPnl,
        profitFactor: grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(2)) : null,
        commission,
        swap,
        otherFees,
        currentEquity: startBal !== null && netPnl !== null ? Number((startBal + netPnl).toFixed(2)) : null,
      });
    });

    sendJson(res, 200, { accounts });
    return true;
  }

  if (pathname === '/api/accounts' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      const name = String(body.name || '').trim().slice(0, 120);
      if (name.length < 2) return sendError(res, 400, 'Enter an account name (at least 2 characters).');
      const brokerKey = String(body.brokerKey || 'generic').trim().toLowerCase().slice(0, 40);
      const profile = csvImport.getBrokerProfile(brokerKey);
      const brokerName = String(body.brokerName || profile.name || 'Custom Broker').trim().slice(0, 80);
      const platform = body.platform ? String(body.platform).trim().slice(0, 64) : null;
      const accountNumber = body.accountNumber ? String(body.accountNumber).trim().slice(0, 64) : null;
      const accountType = ['live', 'demo', 'prop', 'funded', 'challenge'].includes(body.accountType) ? body.accountType : 'live';
      const currency = String(body.currency || 'USD').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12) || 'USD';
      const rawBal = optionalNumber(body.startingBalance);
      const startingBalance = rawBal !== null && Number.isFinite(rawBal) && rawBal >= 0 ? Number(rawBal.toFixed(2)) : null;

      const [result] = await db.execute(
        'INSERT INTO tj_trading_accounts (user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [user.id, name, brokerKey, brokerName, platform, accountNumber, accountType, currency, startingBalance],
      );
      const [rows] = await db.execute(
        'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE id = ? AND user_id = ? LIMIT 1',
        [result.insertId, user.id],
      );
      sendJson(res, 201, { ok: true, account: formatAccount(rows[0], { totalTrades: 0, closedTrades: 0, openTrades: 0, wins: 0, losses: 0, winRate: 0, netPnl: null, profitFactor: null, commission: 0, swap: 0, otherFees: 0, currentEquity: startingBalance }) });
    } catch (error) {
      sendError(res, 400, error.message);
    }
    return true;
  }

  const acctMatch = pathname.match(/^\/api\/accounts\/(\d+)$/);
  if (acctMatch && ['PUT', 'PATCH'].includes(req.method)) {
    try {
      const accountId = Number(acctMatch[1]);
      const [existingRows] = await db.execute(
        'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE id = ? AND user_id = ? LIMIT 1',
        [accountId, user.id],
      );
      if (!existingRows[0]) return sendError(res, 404, 'Trading account not found.');
      const cur = existingRows[0];
      const body = await readBody(req);
      const name = body.name === undefined ? cur.name : String(body.name || '').trim().slice(0, 120);
      if (name.length < 2) return sendError(res, 400, 'Enter an account name (at least 2 characters).');
      const brokerKey = body.brokerKey === undefined ? cur.broker_key : String(body.brokerKey || 'generic').trim().toLowerCase().slice(0, 40);
      const brokerName = body.brokerName === undefined ? cur.broker_name : String(body.brokerName || 'Custom Broker').trim().slice(0, 80);
      const platform = body.platform === undefined ? cur.platform : (body.platform ? String(body.platform).trim().slice(0, 64) : null);
      const accountNumber = body.accountNumber === undefined ? cur.account_number : (body.accountNumber ? String(body.accountNumber).trim().slice(0, 64) : null);
      const accountType = body.accountType === undefined ? cur.account_type : (['live', 'demo', 'prop', 'funded', 'challenge'].includes(body.accountType) ? body.accountType : 'live');
      const currency = body.currency === undefined ? cur.currency : (String(body.currency || 'USD').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12) || 'USD');
      let startingBalance = cur.starting_balance;
      if (body.startingBalance !== undefined) {
        if (body.startingBalance === null || body.startingBalance === '') startingBalance = null;
        else {
          const val = Number(body.startingBalance);
          if (!Number.isFinite(val) || val < 0) return sendError(res, 400, 'Enter a valid non-negative starting balance.');
          startingBalance = Number(val.toFixed(2));
        }
      }
      await db.execute(
        'UPDATE tj_trading_accounts SET name = ?, broker_key = ?, broker_name = ?, platform = ?, account_number = ?, account_type = ?, currency = ?, starting_balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
        [name, brokerKey, brokerName, platform, accountNumber, accountType, currency, startingBalance, accountId, user.id],
      );
      const [rows] = await db.execute(
        'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE id = ? AND user_id = ? LIMIT 1',
        [accountId, user.id],
      );
      sendJson(res, 200, { ok: true, account: formatAccount(rows[0]) });
    } catch (error) {
      sendError(res, 400, error.message);
    }
    return true;
  }

  if (acctMatch && req.method === 'DELETE') {
    const accountId = Number(acctMatch[1]);
    await db.execute('UPDATE tj_trades SET account_id = NULL WHERE account_id = ? AND user_id = ?', [accountId, user.id]);
    const [result] = await db.execute('DELETE FROM tj_trading_accounts WHERE id = ? AND user_id = ?', [accountId, user.id]);
    if (!result.affectedRows) return sendError(res, 404, 'Trading account not found.');
    sendJson(res, 200, { ok: true });
    return true;
  }

  return sendError(res, 404, 'Accounts route not found.');
}

async function handleCsvImportsApi(req, res, pathname) {
  if (!pathname.startsWith('/api/imports')) return false;
  allowCrossOrigin(req, res, 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  if (['POST', 'DELETE'].includes(req.method) && !isSameOrigin(req)) {
    const hasPreviewBearer = usingMockDb && String(req.headers.authorization || '').startsWith('Bearer ');
    if (!hasPreviewBearer) return sendError(res, 403, 'Cross-origin import mutations are not permitted.');
  }
  const user = await requireUser(req, res);
  if (!user) return true;

  if (pathname === '/api/imports/brokers' && req.method === 'GET') {
    sendJson(res, 200, csvImport.getPublicBrokerCatalog());
    return true;
  }

  if (pathname === '/api/imports/analyze' && req.method === 'POST') {
    try {
      const body = await readBody(req, 6 * 1024 * 1024);
      const brokerKey = String(body.brokerKey || 'generic').trim().toLowerCase();
      const accountId = body.accountId ? Number(body.accountId) : null;
      let acct = null;
      if (accountId) {
        const [acctRows] = await db.execute(
          'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE id = ? AND user_id = ? LIMIT 1',
          [accountId, user.id],
        );
        if (!acctRows[0]) return sendError(res, 404, 'Selected trading account not found.');
        acct = acctRows[0];
      }

      const analysis = csvImport.analyzeCsvImport(body.content, {
        brokerKey,
        accountId: acct ? acct.id : null,
        accountLabel: acct ? acct.name : String(body.accountLabel || '').trim(),
        accountCurrency: acct ? acct.currency : String(body.accountCurrency || 'USD').trim().toUpperCase(),
        timeZone: String(body.timeZone || user.preferred_timezone || 'UTC').trim(),
        delimiter: body.delimiter || 'auto',
        decimalFormat: body.decimalFormat || 'auto',
        dateFormat: body.dateFormat || 'auto',
        columnMapping: body.columnMapping && typeof body.columnMapping === 'object' ? body.columnMapping : {},
      });

      const externalAccount = acct ? `acct-${acct.id}` : (analysis.trades[0]?.externalAccount || `${brokerKey}-default`);
      const [existingRows] = await db.execute(
        'SELECT id, external_ticket FROM tj_trades WHERE user_id = ? AND external_source = ? AND external_account = ?',
        [user.id, 'csv', externalAccount],
      );
      const existingByTicket = new Map(existingRows.map((r) => [String(r.external_ticket), Number(r.id)]));

      const trades = analysis.trades.map((t) => {
        const existingId = existingByTicket.get(String(t.externalTicket)) || null;
        if (existingId && t.validationStatus !== 'rejected') {
          return {
            ...t,
            isDuplicate: true,
            existingTradeId: existingId,
            validationStatus: 'duplicate',
            warnings: [...t.warnings, 'Matches an already imported trade in this account (duplicate protection).'],
          };
        }
        return { ...t, isDuplicate: false, existingTradeId: null };
      });

      const validCount = trades.filter((t) => t.validationStatus === 'valid').length;
      const duplicateCount = trades.filter((t) => t.validationStatus === 'duplicate').length;
      const flaggedCount = trades.filter((t) => t.validationStatus === 'flagged').length;
      const rejectedCount = trades.filter((t) => t.validationStatus === 'rejected').length;

      sendJson(res, 200, {
        ...analysis,
        externalAccount,
        summary: {
          totalRawRows: analysis.totalRawRows,
          reconstructedCount: trades.length,
          validCount,
          duplicateCount,
          flaggedCount,
          rejectedCount,
          skippedNonTradeCount: analysis.skippedNonTradeCount,
        },
        trades,
      });
    } catch (error) {
      sendError(res, 400, error.message);
    }
    return true;
  }

  if (pathname === '/api/imports/commit' && req.method === 'POST') {
    let conn = null;
    try {
      const body = await readBody(req, 6 * 1024 * 1024);
      const items = Array.isArray(body.trades) ? body.trades : [];
      if (!items.length) return sendError(res, 400, 'Select at least one trade to import.');
      if (items.length > 5000) return sendError(res, 400, 'Import up to 5,000 trades per batch.');

      const brokerKey = String(body.brokerKey || 'generic').trim().toLowerCase().slice(0, 40);
      const profile = csvImport.getBrokerProfile(brokerKey);
      const brokerName = String(body.brokerName || profile.name).trim().slice(0, 80);
      const fileName = String(body.fileName || 'import.csv').trim().slice(0, 200);
      const reconcileDuplicates = Boolean(body.reconcileDuplicates);

      let accountId = body.accountId ? Number(body.accountId) : null;
      let accountLabel = String(body.accountLabel || '').trim();
      let accountCurrency = String(body.accountCurrency || profile.defaultCurrency || 'USD').trim().toUpperCase().slice(0, 12);

      if (accountId) {
        const [acctRows] = await db.execute(
          'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE id = ? AND user_id = ? LIMIT 1',
          [accountId, user.id],
        );
        if (!acctRows[0]) return sendError(res, 404, 'Selected trading account not found.');
        accountLabel = acctRows[0].name;
        accountCurrency = acctRows[0].currency || accountCurrency;
      }

      const { rates } = await getUsdRatesMap();
      conn = await db.getConnection();
      await conn.beginTransaction();

      // Pre-create batch row so inserted trades carry import_batch_id
      const [batchResult] = await conn.execute(
        'INSERT INTO tj_import_batches (user_id, account_id, account_label, account_currency, file_name, broker_key, broker_name, status, total_raw_rows, reconstructed_count, imported_count, updated_count, skipped_count, rejected_count, flagged_count, column_mapping_json, summary_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          user.id, accountId, accountLabel || (accountId ? `Account #${accountId}` : 'Unassigned'), accountCurrency,
          fileName, brokerKey, brokerName, 'completed',
          Number(body.totalRawRows || items.length), items.length, 0, 0, 0, 0, 0,
          body.columnMapping ? JSON.stringify(body.columnMapping).slice(0, 4000) : null,
          null,
        ],
      );
      const batchId = batchResult.insertId;

      let importedCount = 0;
      let updatedCount = 0;
      let skippedDuplicates = 0;
      let rejectedCount = Number(body.preRejectedCount || 0);
      let flaggedCount = 0;
      const insertedIds = [];
      const rowErrors = [];

      for (const item of items) {
        if (item.validationStatus === 'rejected') {
          rejectedCount += 1;
          continue;
        }
        const externalAccount = String(item.externalAccount || (accountId ? `acct-${accountId}` : `${brokerKey}-default`)).trim().slice(0, 64);
        const externalTicket = String(item.externalTicket || '').trim().slice(0, 64);
        if (!externalTicket) {
          rejectedCount += 1;
          rowErrors.push({ symbol: item.pair || '—', reason: 'Missing external ticket/fingerprint.' });
          continue;
        }

        let parsed;
        try {
          parsed = parseTradePayload({
            ...item,
            accountId,
            brokerName,
            accountCurrency: item.accountCurrency || accountCurrency,
            pnlMode: item.pnl !== null && item.pnl !== undefined && item.pnl !== '' ? 'manual' : 'auto',
          }, rates, { allowNullStopLoss: true });
        } catch (err) {
          rejectedCount += 1;
          rowErrors.push({ symbol: item.pair || '—', ticket: externalTicket, reason: err.message });
          continue;
        }

        if (item.validationStatus === 'flagged') flaggedCount += 1;
        const pipsForDb = parsed.pipsResult !== null ? parsed.pipsResult : csvImport.computeForexPips(parsed.pair, parsed.assetClass || 'custom', parsed.direction, parsed.entry, parsed.exitPrice);

        try {
          const [result] = await conn.execute(
            `INSERT INTO tj_trades (user_id, pair, direction, entry, stop_loss, take_profit, exit_price, trade_date, trade_time, position_size, pnl, commission, swap, gross_pnl, pnl_mode, quote_to_usd_rate, trading_session, session_mode, trade_timezone, strategy, emotion, discipline, notes, planned_rr, realized_r, price_mode, stop_loss_pips, take_profit_pips, external_source, external_account, external_ticket, account_id, broker_name, asset_class, exit_date, exit_time, contract_size, other_fees, account_currency, pips_result, duration_seconds, order_id, position_id, trade_status, import_batch_id, raw_source_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              user.id, parsed.pair, parsed.direction, parsed.entry, parsed.stopLoss, parsed.takeProfit, parsed.exitPrice,
              parsed.date, parsed.time, parsed.positionSize, parsed.pnl, parsed.commission, parsed.swap, parsed.grossPnl, parsed.pnlMode, parsed.quoteToUsdRate,
              parsed.tradingSession, parsed.sessionMode, parsed.tradeTimezone,
              parsed.strategy, parsed.emotion, parsed.discipline, parsed.notes, parsed.plannedRR, parsed.realizedR, parsed.priceMode, parsed.stopLossPips, parsed.takeProfitPips,
              'csv', externalAccount, externalTicket,
              accountId, brokerName, parsed.assetClass, parsed.exitDate, parsed.exitTime, parsed.contractSize, parsed.otherFees,
              parsed.accountCurrency || accountCurrency, pipsForDb, parsed.durationSeconds, parsed.orderId, parsed.positionId,
              parsed.tradeStatus || (parsed.exitPrice !== null || parsed.pnl !== null ? 'closed' : 'open'),
              batchId, parsed.rawSourceJson,
            ],
          );
          importedCount += 1;
          insertedIds.push(result.insertId);
        } catch (insertError) {
          if (insertError && insertError.code === 'ER_DUP_ENTRY') {
            if (reconcileDuplicates) {
              const [upd] = await conn.execute(
                'UPDATE tj_trades SET exit_price = ?, exit_date = ?, exit_time = ?, position_size = COALESCE(?, position_size), pnl = ?, commission = ?, swap = ?, gross_pnl = ?, other_fees = ?, pips_result = ?, duration_seconds = ?, trade_status = ?, import_batch_id = ?, raw_source_json = ?, notes = COALESCE(NULLIF(?, \'\'), notes), stop_loss = COALESCE(?, stop_loss), take_profit = COALESCE(?, take_profit), planned_rr = COALESCE(?, planned_rr), realized_r = COALESCE(?, realized_r) WHERE user_id = ? AND external_source = ? AND external_account = ? AND external_ticket = ?',
                [
                  parsed.exitPrice, parsed.exitDate, parsed.exitTime, parsed.positionSize, parsed.pnl,
                  parsed.commission, parsed.swap, parsed.grossPnl, parsed.otherFees, pipsForDb,
                  parsed.durationSeconds, parsed.tradeStatus || (parsed.exitPrice !== null || parsed.pnl !== null ? 'closed' : 'open'),
                  batchId, parsed.rawSourceJson, parsed.notes, parsed.stopLoss, parsed.takeProfit, parsed.plannedRR, parsed.realizedR,
                  user.id, 'csv', externalAccount, externalTicket,
                ],
              );
              if (upd.affectedRows) updatedCount += 1;
              else skippedDuplicates += 1;
            } else {
              skippedDuplicates += 1;
            }
          } else {
            throw insertError;
          }
        }
      }

      const batchStatus = updatedCount > 0 ? 'reconciled' : (rejectedCount > 0 || flaggedCount > 0 ? 'partial' : 'completed');
      const summaryObj = {
        skippedNonTradeCount: Number(body.skippedNonTradeCount || 0),
        rowErrors: rowErrors.slice(0, 50),
      };
      await conn.execute(
        'UPDATE tj_import_batches SET status = ?, imported_count = ?, updated_count = ?, skipped_count = ?, rejected_count = ?, flagged_count = ?, summary_json = ? WHERE id = ? AND user_id = ?',
        [batchStatus, importedCount, updatedCount, skippedDuplicates, rejectedCount, flaggedCount, JSON.stringify(summaryObj), batchId, user.id],
      );

      await conn.commit();

      try {
        await db.execute(
          'INSERT INTO tj_broker_sync_logs (user_id, connection_id, source, account_label, status, imported_count, skipped_count, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            user.id, null, 'csv',
            `${brokerName} · ${accountLabel || accountCurrency}`.slice(0, 120),
            batchStatus === 'reconciled' ? 'success' : 'success',
            importedCount + updatedCount,
            skippedDuplicates,
            `${fileName}: ${importedCount} imported${updatedCount ? `, ${updatedCount} reconciled` : ''}${skippedDuplicates ? `, ${skippedDuplicates} duplicates skipped` : ''}${rejectedCount ? `, ${rejectedCount} rejected` : ''}.`.slice(0, 500),
          ],
        );
      } catch {}

      sendJson(res, 200, {
        ok: true,
        batchId,
        importedCount,
        updatedCount,
        skippedDuplicates,
        rejectedCount,
        flaggedCount,
        insertedIds,
        rowErrors,
      });
    } catch (error) {
      if (conn) await conn.rollback().catch(() => {});
      sendError(res, 400, error.message);
    } finally {
      if (conn) conn.release();
    }
    return true;
  }

  if (pathname === '/api/imports/history' && req.method === 'GET') {
    const [rows] = await db.execute(
      'SELECT id, account_id, account_label, account_currency, file_name, broker_key, broker_name, status, total_raw_rows, reconstructed_count, imported_count, updated_count, skipped_count, rejected_count, flagged_count, column_mapping_json, summary_json, created_at FROM tj_import_batches WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50',
      [user.id],
    );
    const batches = rows.map((b) => ({
      id: Number(b.id),
      accountId: b.account_id === null || b.account_id === undefined ? null : Number(b.account_id),
      accountLabel: b.account_label,
      accountCurrency: b.account_currency,
      fileName: b.file_name,
      brokerKey: b.broker_key,
      brokerName: b.broker_name,
      status: b.status,
      totalRawRows: Number(b.total_raw_rows || 0),
      reconstructedCount: Number(b.reconstructed_count || 0),
      importedCount: Number(b.imported_count || 0),
      updatedCount: Number(b.updated_count || 0),
      skippedCount: Number(b.skipped_count || 0),
      rejectedCount: Number(b.rejected_count || 0),
      flaggedCount: Number(b.flagged_count || 0),
      columnMapping: safeParseJson(b.column_mapping_json, {}),
      summary: safeParseJson(b.summary_json, {}),
      createdAt: b.created_at,
    }));
    sendJson(res, 200, { batches });
    return true;
  }

  const batchMatch = pathname.match(/^\/api\/imports\/history\/(\d+)$/);
  if (batchMatch && req.method === 'GET') {
    const batchId = Number(batchMatch[1]);
    const [rows] = await db.execute(
      'SELECT id, account_id, account_label, account_currency, file_name, broker_key, broker_name, status, total_raw_rows, reconstructed_count, imported_count, updated_count, skipped_count, rejected_count, flagged_count, column_mapping_json, summary_json, created_at FROM tj_import_batches WHERE id = ? AND user_id = ? LIMIT 1',
      [batchId, user.id],
    );
    if (!rows[0]) return sendError(res, 404, 'Import batch not found.');
    const [tradeRows] = await db.execute(`SELECT ${tradeColumns} FROM tj_trades WHERE import_batch_id = ? AND user_id = ? ORDER BY id ASC`, [batchId, user.id]);
    const { byId } = await loadUserAccountsMap(user.id);
    const b = rows[0];
    sendJson(res, 200, {
      batch: {
        id: Number(b.id),
        accountId: b.account_id === null || b.account_id === undefined ? null : Number(b.account_id),
        accountLabel: b.account_label,
        accountCurrency: b.account_currency,
        fileName: b.file_name,
        brokerKey: b.broker_key,
        brokerName: b.broker_name,
        status: b.status,
        totalRawRows: Number(b.total_raw_rows || 0),
        reconstructedCount: Number(b.reconstructed_count || 0),
        importedCount: Number(b.imported_count || 0),
        updatedCount: Number(b.updated_count || 0),
        skippedCount: Number(b.skipped_count || 0),
        rejectedCount: Number(b.rejected_count || 0),
        flaggedCount: Number(b.flagged_count || 0),
        columnMapping: safeParseJson(b.column_mapping_json, {}),
        summary: safeParseJson(b.summary_json, {}),
        createdAt: b.created_at,
      },
      trades: tradeRows.map((r) => formatTrade(r, {}, null, byId)),
    });
    return true;
  }

  if (batchMatch && req.method === 'DELETE') {
    const batchId = Number(batchMatch[1]);
    const [existing] = await db.execute(
      'SELECT id, account_id, account_label, account_currency, file_name, broker_key, broker_name, status, total_raw_rows, reconstructed_count, imported_count, updated_count, skipped_count, rejected_count, flagged_count, column_mapping_json, summary_json, created_at FROM tj_import_batches WHERE id = ? AND user_id = ? LIMIT 1',
      [batchId, user.id],
    );
    if (!existing[0]) return sendError(res, 404, 'Import batch not found.');
    const [delTrades] = await db.execute('DELETE FROM tj_trades WHERE import_batch_id = ? AND user_id = ?', [batchId, user.id]);
    await db.execute('DELETE FROM tj_import_batches WHERE id = ? AND user_id = ?', [batchId, user.id]);
    sendJson(res, 200, { ok: true, deletedTrades: Number(delTrades.affectedRows || 0) });
    return true;
  }

  return sendError(res, 404, 'CSV import route not found.');
}

async function initDatabase() {
  if (!process.env.DATABASE_URL) {
    console.warn('[AI Studio] DATABASE_URL not set — using in-memory store');
    db = createInMemoryDb();
    usingMockDb = true;
    return;
  }
  try {
    const mysql = require('mysql2/promise');
    db = mysql.createPool({
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 5,
      ssl: { minVersion: 'TLSv1.2' },
    });
    await db.query('SELECT 1');
    usingMockDb = false;
  } catch (error) {
    console.warn('[AI Studio] MySQL not connected — using in-memory store:', error.message);
    db = createInMemoryDb();
    usingMockDb = true;
    return;
  }
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_users (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(320) NOT NULL UNIQUE,
      name VARCHAR(120) NOT NULL,
      password_hash VARCHAR(255) NULL,
      google_sub VARCHAR(255) NULL UNIQUE,
      avatar_url TEXT NULL,
      referral_code VARCHAR(32) NULL UNIQUE,
      referred_by BIGINT UNSIGNED NULL,
      reminder_enabled TINYINT(1) NOT NULL DEFAULT 1,
      reminder_hour TINYINT UNSIGNED NOT NULL DEFAULT 18,
      reminder_weekly_day TINYINT UNSIGNED NOT NULL DEFAULT 0,
      starting_balance DECIMAL(20,2) NULL,
      preferred_timezone VARCHAR(64) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  for (const [column, definition] of [['referral_code', 'VARCHAR(32) NULL'], ['referred_by', 'BIGINT UNSIGNED NULL'], ['reminder_enabled', 'TINYINT(1) NOT NULL DEFAULT 1'], ['reminder_hour', 'TINYINT UNSIGNED NOT NULL DEFAULT 18'], ['reminder_weekly_day', 'TINYINT UNSIGNED NOT NULL DEFAULT 0'], ['starting_balance', 'DECIMAL(20,2) NULL'], ['preferred_timezone', 'VARCHAR(64) NULL']]) {
    try { await db.query(`ALTER TABLE tj_users ADD COLUMN ${column} ${definition}`); }
    catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error; }
  }
  await db.query("UPDATE tj_users SET referral_code = CONCAT('TV', UPPER(CONV(id, 10, 36))) WHERE referral_code IS NULL");
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_sessions (
      token_hash CHAR(64) NOT NULL PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_tj_sessions_user (user_id),
      CONSTRAINT fk_tj_sessions_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_trades (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      pair VARCHAR(40) NOT NULL,
      direction ENUM('long','short') NOT NULL,
      entry DECIMAL(20,8) NOT NULL,
      stop_loss DECIMAL(20,8) NOT NULL,
      take_profit DECIMAL(20,8) NULL,
      exit_price DECIMAL(20,8) NULL,
      trade_date DATE NOT NULL,
      notes TEXT NULL,
      planned_rr DECIMAL(20,8) NULL,
      realized_r DECIMAL(20,8) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_tj_trades_user_date (user_id, trade_date),
      CONSTRAINT fk_tj_trades_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  for (const [column, definition] of optionalTradeColumns) {
    try { await db.query(`ALTER TABLE tj_trades ADD COLUMN ${column} ${definition}`); }
    catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error; }
  }
  try { await db.query('ALTER TABLE tj_trades MODIFY COLUMN stop_loss DECIMAL(20,8) NULL'); }
  catch (error) { console.warn('Could not alter tj_trades.stop_loss nullable:', error.message); }
  for (const ddl of [
    'ALTER TABLE tj_trades ADD INDEX idx_tj_trades_user_session (user_id, trading_session)',
    'ALTER TABLE tj_trades ADD INDEX idx_tj_trades_user_account (user_id, account_id)',
    'ALTER TABLE tj_trades ADD INDEX idx_tj_trades_user_batch (user_id, import_batch_id)',
    'ALTER TABLE tj_trades ADD UNIQUE KEY uq_tj_trades_external (user_id, external_source, external_account, external_ticket)',
  ]) {
    try { await db.query(ddl); }
    catch (error) { if (error.code !== 'ER_DUP_KEYNAME' && error.errno !== 1061) throw error; }
  }
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_trading_accounts (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      name VARCHAR(120) NOT NULL,
      broker_key VARCHAR(40) NOT NULL DEFAULT 'generic',
      broker_name VARCHAR(80) NOT NULL DEFAULT 'Custom Broker',
      platform VARCHAR(64) NULL,
      account_number VARCHAR(64) NULL,
      account_type ENUM('live','demo','prop','funded','challenge') NOT NULL DEFAULT 'live',
      currency VARCHAR(12) NOT NULL DEFAULT 'USD',
      starting_balance DECIMAL(20,2) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_tj_accounts_user (user_id),
      CONSTRAINT fk_tj_accounts_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_import_batches (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      account_id BIGINT UNSIGNED NULL,
      account_label VARCHAR(120) NOT NULL DEFAULT '',
      account_currency VARCHAR(12) NOT NULL DEFAULT 'USD',
      file_name VARCHAR(200) NOT NULL DEFAULT 'import.csv',
      broker_key VARCHAR(40) NOT NULL DEFAULT 'generic',
      broker_name VARCHAR(80) NOT NULL DEFAULT 'Tradevera CSV',
      status ENUM('completed','partial','failed','reconciled') NOT NULL DEFAULT 'completed',
      total_raw_rows INT UNSIGNED NOT NULL DEFAULT 0,
      reconstructed_count INT UNSIGNED NOT NULL DEFAULT 0,
      imported_count INT UNSIGNED NOT NULL DEFAULT 0,
      updated_count INT UNSIGNED NOT NULL DEFAULT 0,
      skipped_count INT UNSIGNED NOT NULL DEFAULT 0,
      rejected_count INT UNSIGNED NOT NULL DEFAULT 0,
      flagged_count INT UNSIGNED NOT NULL DEFAULT 0,
      column_mapping_json TEXT NULL,
      summary_json TEXT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_tj_import_batches_user (user_id, created_at),
      CONSTRAINT fk_tj_import_batches_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_trade_images (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      trade_id BIGINT UNSIGNED NOT NULL,
      user_id BIGINT UNSIGNED NOT NULL,
      stage ENUM('before','after') NOT NULL,
      mime_type VARCHAR(64) NOT NULL,
      file_name VARCHAR(160) NOT NULL,
      image_data MEDIUMBLOB NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_tj_trade_image_stage (trade_id, stage),
      INDEX idx_tj_trade_images_user (user_id),
      CONSTRAINT fk_tj_trade_images_trade FOREIGN KEY (trade_id) REFERENCES tj_trades(id) ON DELETE CASCADE,
      CONSTRAINT fk_tj_trade_images_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_trade_voice_notes (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      trade_id BIGINT UNSIGNED NOT NULL,
      user_id BIGINT UNSIGNED NOT NULL,
      mime_type VARCHAR(64) NOT NULL,
      file_name VARCHAR(160) NOT NULL,
      duration_seconds DECIMAL(10,2) NULL,
      transcript TEXT NULL,
      audio_data MEDIUMBLOB NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_tj_trade_voice_note (trade_id),
      INDEX idx_tj_voice_notes_user (user_id),
      CONSTRAINT fk_tj_voice_notes_trade FOREIGN KEY (trade_id) REFERENCES tj_trades(id) ON DELETE CASCADE,
      CONSTRAINT fk_tj_voice_notes_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  try { await db.query('ALTER TABLE tj_trade_voice_notes ADD COLUMN transcript TEXT NULL'); }
  catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error; }
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_mt5_connections (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      label VARCHAR(120) NOT NULL,
      server_name VARCHAR(120) NOT NULL,
      account_login VARCHAR(64) NOT NULL,
      encrypted_investor_password TEXT NOT NULL,
      connection_status ENUM('pending','connected','syncing','error','expired','disconnected') NOT NULL DEFAULT 'pending',
      broker_name VARCHAR(120) NULL,
      account_currency VARCHAR(16) NULL,
      account_balance DECIMAL(20,2) NULL,
      account_equity DECIMAL(20,2) NULL,
      account_leverage VARCHAR(32) NULL,
      account_type VARCHAR(40) NULL,
      last_sync_status ENUM('idle','syncing','success','error') NOT NULL DEFAULT 'idle',
      last_error TEXT NULL,
      last_synced_at TIMESTAMP NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_tj_mt5_account (user_id, server_name, account_login),
      INDEX idx_tj_mt5_user (user_id),
      CONSTRAINT fk_tj_mt5_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  for (const [column, definition] of [
    ['connection_status', "ENUM('pending','connected','syncing','error','expired','disconnected') NOT NULL DEFAULT 'pending'"],
    ['broker_name', 'VARCHAR(120) NULL'],
    ['account_currency', 'VARCHAR(16) NULL'],
    ['account_balance', 'DECIMAL(20,2) NULL'],
    ['account_equity', 'DECIMAL(20,2) NULL'],
    ['account_leverage', 'VARCHAR(32) NULL'],
    ['account_type', 'VARCHAR(40) NULL'],
    ['last_sync_status', "ENUM('idle','syncing','success','error') NOT NULL DEFAULT 'idle'"],
    ['last_error', 'TEXT NULL'],
  ]) {
    try { await db.query(`ALTER TABLE tj_mt5_connections ADD COLUMN ${column} ${definition}`); }
    catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error; }
  }
  try { await db.query("ALTER TABLE tj_mt5_connections MODIFY COLUMN connection_status ENUM('pending','connected','syncing','error','expired','disconnected') NOT NULL DEFAULT 'pending'"); }
  catch {}
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_broker_connections (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      trading_account_id BIGINT UNSIGNED NULL,
      provider_key VARCHAR(32) NOT NULL,
      broker_id VARCHAR(64) NOT NULL,
      broker_name VARCHAR(120) NOT NULL,
      platform_name VARCHAR(120) NOT NULL,
      label VARCHAR(120) NOT NULL,
      auth_method VARCHAR(40) NOT NULL,
      environment VARCHAR(24) NOT NULL DEFAULT 'live',
      account_identifier VARCHAR(128) NOT NULL,
      account_identifier_masked VARCHAR(64) NOT NULL,
      server_name VARCHAR(120) NULL,
      encrypted_credentials TEXT NULL,
      ingest_token_hash CHAR(64) NULL,
      connection_status ENUM('pending','connected','syncing','error','expired','disconnected') NOT NULL DEFAULT 'pending',
      auto_sync_enabled TINYINT(1) NOT NULL DEFAULT 1,
      sync_interval_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 15,
      sync_timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
      last_sync_cursor VARCHAR(128) NULL,
      next_sync_at TIMESTAMP NULL,
      last_sync_status ENUM('idle','syncing','success','error') NOT NULL DEFAULT 'idle',
      last_imported_count INT UNSIGNED NOT NULL DEFAULT 0,
      last_error TEXT NULL,
      account_currency VARCHAR(16) NULL,
      account_balance DECIMAL(20,2) NULL,
      account_equity DECIMAL(20,2) NULL,
      account_leverage VARCHAR(32) NULL,
      account_type VARCHAR(40) NULL,
      last_synced_at TIMESTAMP NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_tj_broker_conn (user_id, provider_key, account_identifier),
      INDEX idx_tj_broker_conn_user (user_id),
      INDEX idx_tj_broker_conn_ingest (ingest_token_hash),
      CONSTRAINT fk_tj_broker_conn_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS tj_broker_sync_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      connection_id BIGINT UNSIGNED NULL,
      source VARCHAR(32) NOT NULL DEFAULT 'mt5',
      account_label VARCHAR(120) NOT NULL DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'success',
      imported_count INT UNSIGNED NOT NULL DEFAULT 0,
      skipped_count INT UNSIGNED NOT NULL DEFAULT 0,
      message VARCHAR(500) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_tj_broker_logs_user (user_id, created_at),
      CONSTRAINT fk_tj_broker_logs_user FOREIGN KEY (user_id) REFERENCES tj_users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function handleReferralApi(req, res, pathname) {
  if (pathname !== '/api/referrals/me') return false;
  allowCrossOrigin(req, res, 'GET, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  if (req.method !== 'GET') return sendError(res, 405, 'Method not allowed.');
  const user = await requireUser(req, res);
  if (!user) return true;
  let code = user.referral_code;
  if (!code) {
    code = referralCodeForUser(user.id);
    await db.execute('UPDATE tj_users SET referral_code = ? WHERE id = ?', [code, user.id]);
  }
  const [rows] = await db.execute('SELECT id, name, email, created_at FROM tj_users WHERE referred_by = ? ORDER BY created_at DESC', [user.id]);
  sendJson(res, 200, {
    referralCode: code,
    signUps: rows.length,
    referredTraders: rows.length,
    totalRewards: null,
    pendingRewards: null,
    referrals: rows.map((row) => ({ id: row.id, name: row.name, email: row.email, joinedAt: row.created_at })),
  });
  return true;
}
async function handleSettingsApi(req, res, pathname) {
  if (!pathname.startsWith('/api/settings')) return false;
  allowCrossOrigin(req, res, 'GET, PUT, POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  const user = await requireUser(req, res);
  if (!user) return true;
  if (pathname === '/api/settings' && req.method === 'GET') {
    const startingBalance = user.starting_balance === null || user.starting_balance === undefined ? null : Number(user.starting_balance);
    sendJson(res, 200, { user: { id: user.id, name: user.name, email: user.email, createdAt: user.created_at }, preferences: { remindersEnabled: Boolean(user.reminder_enabled), reminderHour: Number(user.reminder_hour ?? 18), weeklyDay: Number(user.reminder_weekly_day ?? 0), startingBalance, preferredTimezone: user.preferred_timezone || '' }, billing: resolveUserBilling(user) });
    return true;
  }
  if (pathname === '/api/settings' && req.method === 'PUT') {
    try {
      const body = await readBody(req);
      const name = body.name === undefined ? user.name : String(body.name || '').trim();
      const reminderHour = body.reminderHour === undefined ? Number(user.reminder_hour ?? 18) : Number(body.reminderHour);
      const weeklyDay = body.weeklyDay === undefined ? Number(user.reminder_weekly_day ?? 0) : Number(body.weeklyDay);
      const remindersEnabled = body.remindersEnabled === undefined ? Boolean(user.reminder_enabled) : Boolean(body.remindersEnabled);
      let startingBalance = user.starting_balance === null || user.starting_balance === undefined ? null : Number(user.starting_balance);
      if (body.startingBalance !== undefined) {
        if (body.startingBalance === null || body.startingBalance === '') {
          startingBalance = null;
        } else {
          const parsedBalance = Number(body.startingBalance);
          if (!Number.isFinite(parsedBalance) || parsedBalance < 0 || parsedBalance > 1000000000) {
            throw new Error('Enter a valid non-negative starting balance.');
          }
          startingBalance = Number(parsedBalance.toFixed(2));
        }
      }
      let preferredTimezone = user.preferred_timezone || null;
      if (body.preferredTimezone !== undefined) {
        const tzRaw = String(body.preferredTimezone || '').trim();
        if (!tzRaw) {
          preferredTimezone = null;
        } else if (!instruments.isValidTimeZone(tzRaw)) {
          throw new Error('Choose a valid IANA timezone.');
        } else {
          preferredTimezone = tzRaw.slice(0, 64);
        }
      }
      if (name.length < 2 || name.length > 120) throw new Error('Enter a name between 2 and 120 characters.');
      if (!Number.isInteger(reminderHour) || reminderHour < 0 || reminderHour > 23) throw new Error('Choose a reminder hour between 00:00 and 23:00.');
      if (!Number.isInteger(weeklyDay) || weeklyDay < 0 || weeklyDay > 6) throw new Error('Choose a valid weekly review day.');
      await db.execute('UPDATE tj_users SET name = ?, reminder_enabled = ?, reminder_hour = ?, reminder_weekly_day = ?, starting_balance = ?, preferred_timezone = ? WHERE id = ?', [name, remindersEnabled ? 1 : 0, reminderHour, weeklyDay, startingBalance, preferredTimezone, user.id]);
      sendJson(res, 200, { ok: true, user: { name }, preferences: { remindersEnabled, reminderHour, weeklyDay, startingBalance, preferredTimezone: preferredTimezone || '' } });
    } catch (error) { sendError(res, 400, error.message); }
    return true;
  }
  if (pathname === '/api/settings/password' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      const [rows] = await db.execute('SELECT password_hash FROM tj_users WHERE id = ? LIMIT 1', [user.id]);
      const existingHash = rows[0]?.password_hash;
      if (existingHash && !verifyPassword(currentPassword, existingHash)) throw new Error('Your current password is not correct.');
      if (newPassword.length < 8) throw new Error('Use at least 8 characters for your new password.');
      await db.execute('UPDATE tj_users SET password_hash = ? WHERE id = ?', [hashPassword(newPassword), user.id]);
      sendJson(res, 200, { ok: true });
    } catch (error) { sendError(res, 400, error.message); }
    return true;
  }
  return sendError(res, 404, 'Settings route not found.');
}
async function handleAuthApi(req, res, pathname, url) {
  if (pathname.startsWith('/api/auth/')) {
    allowCrossOrigin(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return true;
    }
  }

  if (pathname.startsWith('/api/auth/') && !['GET', 'POST'].includes(req.method)) {
    sendError(res, 405, 'Method not allowed.');
    return true;
  }

  if (pathname === '/api/auth/me' && req.method === 'GET') {
    const user = await currentUser(req);
    sendJson(res, 200, { authenticated: Boolean(user), user, billing: user ? resolveUserBilling(user) : null, previewMode: usingMockDb });
    return true;
  }

  if (pathname === '/api/auth/preview' && req.method === 'POST') {
    if (!usingMockDb) return sendError(res, 404, 'Not found.');
    const body = await readBody(req).catch(() => ({}));
    const next = safeNext(body.next);
    const demoEmail = 'demo@tradevera.local';
    const [existing] = await db.execute('SELECT id, password_hash FROM tj_users WHERE email = ? LIMIT 1', [demoEmail]);
    let userId = existing[0]?.id;
    if (!userId) {
      const [result] = await db.execute(
        'INSERT INTO tj_users (email, name, password_hash, referred_by) VALUES (?, ?, ?, ?)',
        [demoEmail, 'Demo Trader', hashPassword('TradeVeraPreview123!'), null],
      );
      userId = result.insertId;
      await db.execute('UPDATE tj_users SET referral_code = ? WHERE id = ?', [referralCodeForUser(userId), userId]);
    }
    const token = await createSession(req, res, userId);
    sendJson(res, 200, { ok: true, redirect: next, previewToken: token });
    return true;
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const token = requestSessionToken(req);
    if (token) await db.execute('DELETE FROM tj_sessions WHERE token_hash = ?', [tokenHash(token)]);
    setCookie(res, req, 'tj_session', '', 0);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if ((pathname === '/api/auth/signup' || pathname === '/api/auth/login') && req.method === 'POST') {
    const body = await readBody(req);
    const email = normalizeEmail(body.email);
    const password = String(body.password || '');
    const name = String(body.name || '').trim();
    const next = safeNext(body.next);

    if (!email || email.length > 320 || /[\s\u0000-\u001f\u007f]/.test(email)) return sendError(res, 400, 'Enter an email address.');
    if (pathname.endsWith('signup')) {
      if (name.length < 2 || name.length > 120) return sendError(res, 400, 'Enter your name so your journal has an owner.');
      if (password.length < 8) return sendError(res, 400, 'Use at least 8 characters for your password.');
      try {
        const referralCode = String(body.referralCode || '').trim().toUpperCase().slice(0, 32);
        let referrerId = null;
        if (referralCode) {
          const [referrers] = await db.execute('SELECT id FROM tj_users WHERE referral_code = ? LIMIT 1', [referralCode]);
          referrerId = referrers[0]?.id || null;
        }
        const [result] = await db.execute('INSERT INTO tj_users (email, name, password_hash, referred_by) VALUES (?, ?, ?, ?)', [email, name, hashPassword(password), referrerId]);
        const generatedCode = referralCodeForUser(result.insertId);
        await db.execute('UPDATE tj_users SET referral_code = ? WHERE id = ?', [generatedCode, result.insertId]);
        const token = await createSession(req, res, result.insertId);
        sendJson(res, 201, { ok: true, redirect: next, ...(usingMockDb ? { previewToken: token } : {}) });
      } catch (error) {
        if (error && error.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'An account with that email already exists. Try signing in instead.');
        throw error;
      }
      return true;
    }

    if (!password) return sendError(res, 400, 'Enter your password.');
    const [rows] = await db.execute('SELECT id, password_hash FROM tj_users WHERE email = ? LIMIT 1', [email]);
    const user = rows[0];
    if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) return sendError(res, 401, 'Email or password not recognized.');
    const token = await createSession(req, res, user.id);
    sendJson(res, 200, { ok: true, redirect: next, ...(usingMockDb ? { previewToken: token } : {}) });
    return true;
  }

  return false;
}

async function handleGoogle(req, res, pathname, url) {
  if (pathname === '/auth/google' && req.method === 'GET') {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      redirect(res, '/login.html?error=google_unavailable');
      return true;
    }
    const state = crypto.randomBytes(24).toString('hex');
    const nonce = crypto.randomBytes(24).toString('hex');
    setCookie(res, req, 'tj_google_state', `${state}.${nonce}`, 600);
    const callback = `${publicOrigin(req)}/auth/google/callback`;
    const googleUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    googleUrl.search = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: callback,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      prompt: 'select_account',
    }).toString();
    redirect(res, googleUrl.toString());
    return true;
  }

  if (pathname === '/auth/google/callback' && req.method === 'GET') {
    const cookies = parseCookies(req);
    const expected = cookies.tj_google_state || '';
    setCookie(res, req, 'tj_google_state', '', 0);
    if (!url.searchParams.get('code') || !url.searchParams.get('state') || url.searchParams.get('state') !== expected.split('.')[0]) {
      redirect(res, '/login.html?error=google_state');
      return true;
    }
    try {
      const callback = `${publicOrigin(req)}/auth/google/callback`;
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: url.searchParams.get('code'),
          client_id: process.env.GOOGLE_CLIENT_ID,
          client_secret: process.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: callback,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenResponse.ok) throw new Error(`Google token exchange failed: ${tokenResponse.status}`);
      const tokens = await tokenResponse.json();
      const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (!profileResponse.ok) throw new Error(`Google profile lookup failed: ${profileResponse.status}`);
      const profile = await profileResponse.json();
      const email = normalizeEmail(profile.email);
      if (!profile.sub || !email || profile.email_verified !== true) throw new Error('Google did not return a verified email.');

      const [existingRows] = await db.execute('SELECT id FROM tj_users WHERE google_sub = ? OR email = ? LIMIT 1', [profile.sub, email]);
      let userId;
      if (existingRows[0]) {
        userId = existingRows[0].id;
        await db.execute('UPDATE tj_users SET google_sub = ?, name = ?, avatar_url = ? WHERE id = ?', [profile.sub, String(profile.name || email.split('@')[0]).slice(0, 120), profile.picture || null, userId]);
      } else {
        const [result] = await db.execute('INSERT INTO tj_users (email, name, google_sub, avatar_url) VALUES (?, ?, ?, ?)', [email, String(profile.name || email.split('@')[0]).slice(0, 120), profile.sub, profile.picture || null]);
        userId = result.insertId;
      }
      await createSession(req, res, userId);
      redirect(res, '/dashboard.html');
    } catch (error) {
      console.error('Google OAuth error:', error.message);
      redirect(res, '/login.html?error=google_failed');
    }
    return true;
  }

  return false;
}

function serveStatic(req, res, pathname) {
  const requested = pathname || '/';
  const fileName = requested === '/' ? 'index.html' : requested.replace(/^\/+/, '');
  const rootPath = path.resolve(root);
  const filePath = path.resolve(rootPath, fileName);
  if (filePath !== rootPath && !filePath.startsWith(`${rootPath}${path.sep}`)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': path.extname(filePath) === '.webp' ? 'public, max-age=31536000, immutable' : 'no-cache',
      'Permissions-Policy': 'microphone=(self)',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname || '/');
  } catch {
    sendError(res, 400, 'Invalid URL.');
    return;
  }
  try {
    if (await handleAuthApi(req, res, pathname, url)) return;
    if (await handleReferralApi(req, res, pathname)) return;
    if (await handleSettingsApi(req, res, pathname)) return;
    if (await handleReminderApi(req, res, pathname)) return;
    if (await handleDashboardApi(req, res, pathname, url)) return;
    if (await handleAnalyticsApi(req, res, pathname, url)) return;
    if (await handleInstrumentApi(req, res, pathname, url)) return;
    if (await handleAccountsApi(req, res, pathname)) return;
    if (await handleCsvImportsApi(req, res, pathname)) return;
    if (await handleBrokerIntegrationsApi(req, res, pathname, url)) return;
    if (await handleMt5Api(req, res, pathname)) return;
    if (await handleJournalApi(req, res, pathname)) return;
    if (await handleGoogle(req, res, pathname, url)) return;
    if (!usingMockDb && ['/dashboard.html', '/analytics.html', '/journal.html', '/playbook.html', '/risk-tools.html', '/backtesting.html', '/broker-integration.html', '/import-trades.html', '/settings.html'].includes(pathname) && ['GET', 'HEAD'].includes(req.method)) {
      const user = await currentUser(req);
      if (!user) {
        redirect(res, `/signup.html?next=${encodeURIComponent(pathname)}`);
        return;
      }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendError(res, 405, 'Method not allowed.');
      return;
    }
    serveStatic(req, res, pathname);
  } catch (error) {
    console.error('Request error:', error);
    if (!res.headersSent) sendError(res, 500, 'Something went wrong. Please try again.');
  }
});

server.on('error', (error) => {
  console.error('Server listen error:', error);
  process.exit(1);
});

const shutdownScheduler = () => {
  if (syncSchedulerTimer) {
    clearInterval(syncSchedulerTimer);
    syncSchedulerTimer = null;
  }
};
process.on('SIGTERM', shutdownScheduler);
process.on('SIGINT', shutdownScheduler);

initDatabase()
  .then(() => {
    startBrokerSyncScheduler();
    server.listen(port, '0.0.0.0', () => console.log(`Trade Vera app listening on 0.0.0.0:${port}`));
  })
  .catch((error) => {
    console.error('Database initialization failed:', error);
    process.exit(1);
  });
