const crypto = require('crypto');
const instruments = require('./public/instruments.js');

class BridgeNotConfiguredError extends Error {
  constructor(message = 'Live MT5 investor-password sync requires an external MT5 bridge (MT5_BRIDGE_URL). Use MT5 Report Import (.csv, .html, .xml) or configure a bridge.') {
    super(message);
    this.name = 'BridgeNotConfiguredError';
    this.status = 501;
  }
}

class BridgeAuthExpiredError extends Error {
  constructor(message = 'Broker connection credentials or session expired. Reconnect with your updated read-only investor password.') {
    super(message);
    this.name = 'BridgeAuthExpiredError';
    this.status = 401;
    this.isExpired = true;
  }
}

function getEncryptionKey() {
  const raw = String(process.env.CREDENTIALS_ENCRYPTION_KEY || '').trim();
  if (!raw) return null;
  if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, 'hex');
  try {
    const b64 = Buffer.from(raw, 'base64');
    if (b64.length === 32) return b64;
  } catch {}
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function encryptSecret(plaintext) {
  const key = getEncryptionKey();
  if (!key) {
    throw new Error('CREDENTIALS_ENCRYPTION_KEY must be configured on the server before storing MT5 credentials.');
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptSecret(payload) {
  const key = getEncryptionKey();
  if (!key) {
    throw new Error('CREDENTIALS_ENCRYPTION_KEY is not configured.');
  }
  const [ivB64, tagB64, dataB64] = String(payload || '').split(':');
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('Invalid encrypted credential payload.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
  return decrypted.toString('utf8');
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]*>/g, ' '));
}

function parseNumber(value) {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/\s+/g, '').replace(/,/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '—') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseMt5DateTime(raw) {
  const text = String(raw || '').trim();
  const match = text.match(/(\d{4})[.\-/](\d{2})[.\-/](\d{2})(?:[T\s]+(\d{2}):(\d{2}))?/);
  if (!match) return { date: '', time: '' };
  return {
    date: `${match[1]}-${match[2]}-${match[3]}`,
    time: match[4] && match[5] ? `${match[4]}:${match[5]}` : '',
  };
}

function parseCsvLines(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sample = lines[0];
  const counts = [
    ['\t', (sample.match(/\t/g) || []).length],
    [';', (sample.match(/;/g) || []).length],
    [',', (sample.match(/,/g) || []).length],
  ].sort((a, b) => b[1] - a[1]);
  const delimiter = counts[0][1] > 0 ? counts[0][0] : ',';
  return lines.map((line) => {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

function extractHtmlRows(html) {
  const rows = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch;
  while ((trMatch = trRegex.exec(html)) !== null) {
    const cells = [];
    const tdRegex = /<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi;
    let tdMatch;
    while ((tdMatch = tdRegex.exec(trMatch[1])) !== null) {
      cells.push(stripTags(tdMatch[1]));
    }
    if (cells.length) rows.push(cells);
  }
  return rows;
}

function extractXmlRows(xml) {
  const rows = [];
  const rowRegex = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(xml)) !== null) {
    const cells = [];
    const cellRegex = /<Cell\b[^>]*>([\s\S]*?)<\/Cell>/gi;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
      const dataMatch = cellMatch[1].match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/i);
      cells.push(decodeHtmlEntities(dataMatch ? dataMatch[1] : stripTags(cellMatch[1])));
    }
    if (cells.length) rows.push(cells);
  }
  return rows;
}

function extractAccountFromText(text) {
  const match = String(text || '').match(/Account:\s*([0-9]{4,16})/i);
  return match ? match[1] : '';
}

function mapRowsToTrades(rows, { defaultAccount = 'mt5-report', timeZone = 'UTC', externalSource = 'mt5' } = {}) {
  const parsed = [];
  let headerMap = null;
  let inDealsOrOrdersSection = false;
  const sourceTag = externalSource === 'csv' ? 'csv' : 'mt5';
  const sourceLabel = sourceTag === 'csv' ? 'CSV' : 'MT5';

  for (const rawRow of rows) {
    const row = rawRow.map((c) => String(c || '').trim());
    const joined = row.join(' ').toLowerCase();

    if (row.length <= 2 && /^(orders|deals|balance|open positions|working orders)$/i.test(joined.trim())) {
      inDealsOrOrdersSection = /^(orders|deals)$/i.test(joined.trim());
      headerMap = null;
      continue;
    }
    if (row.length <= 2 && /^positions$/i.test(joined.trim())) {
      inDealsOrOrdersSection = false;
      headerMap = null;
      continue;
    }

    const lower = row.map((c) => c.toLowerCase().replace(/[\s_-]+/g, ''));
    const hasSymbol = lower.some((c) => ['symbol', 'item', 'pair', 'instrument'].includes(c));
    const hasType = lower.some((c) => ['type', 'direction', 'side'].includes(c));
    const hasVolume = lower.some((c) => ['volume', 'size', 'lots', 'lotsize', 'quantity', 'qty', 'positionsize'].includes(c));
    if (hasSymbol && hasType && hasVolume) {
      if (inDealsOrOrdersSection && !lower.some((c) => c === 'position')) {
        headerMap = null;
        continue;
      }
      const priceIndices = [];
      const timeIndices = [];
      lower.forEach((col, idx) => {
        if (['price', 'openprice', 'entryprice', 'entry'].includes(col)) priceIndices.push(idx);
        if (['time', 'opentime', 'entrytime', 'date', 'tradedate'].includes(col)) timeIndices.push(idx);
      });
      const closePriceIdx = lower.findIndex((c) => ['closeprice', 'exitprice', 'exit'].includes(c));
      const closeTimeIdx = lower.findIndex((c) => ['closetime', 'exittime'].includes(c));
      const timeColIdx = lower.findIndex((c) => c === 'tradetime' || (c === 'time' && lower.includes('date')));

      headerMap = {
        ticket: lower.findIndex((c) => ['position', 'ticket', 'deal', 'order', 'id', 'tradeid'].includes(c)),
        symbol: lower.findIndex((c) => ['symbol', 'item', 'pair', 'instrument'].includes(c)),
        type: lower.findIndex((c) => ['type', 'direction', 'side'].includes(c)),
        volume: lower.findIndex((c) => ['volume', 'size', 'lots', 'lotsize', 'quantity', 'qty', 'positionsize'].includes(c)),
        openTime: timeIndices[0] ?? -1,
        openHourMin: timeColIdx >= 0 && timeColIdx !== (timeIndices[0] ?? -1) ? timeColIdx : -1,
        closeTime: closeTimeIdx >= 0 ? closeTimeIdx : (timeIndices[1] ?? -1),
        entry: priceIndices[0] ?? -1,
        exit: closePriceIdx >= 0 ? closePriceIdx : (priceIndices[1] ?? -1),
        sl: lower.findIndex((c) => ['s/l', 'sl', 'stoploss'].includes(c)),
        tp: lower.findIndex((c) => ['t/p', 'tp', 'takeprofit'].includes(c)),
        commission: lower.findIndex((c) => ['commission', 'commissions', 'fee', 'fees'].includes(c)),
        swap: lower.findIndex((c) => ['swap', 'swaps'].includes(c)),
        profit: lower.findIndex((c) => ['profit', 'pnl', 'netprofit', 'netpnl', 'realizedpnl'].includes(c)),
        notes: lower.findIndex((c) => ['notes', 'comment', 'comments'].includes(c)),
      };
      continue;
    }

    if (!headerMap) continue;
    if (row.every((c) => !c)) continue;

    const rawType = String(row[headerMap.type] || '').toLowerCase().trim();
    if (!['buy', 'sell', 'long', 'short'].includes(rawType)) continue;
    const direction = rawType === 'sell' || rawType === 'short' ? 'short' : 'long';

    const rawSymbol = row[headerMap.symbol] || '';
    const pair = instruments.normalizeSymbol(rawSymbol);
    const entry = parseNumber(row[headerMap.entry]);
    const positionSize = parseNumber(row[headerMap.volume]);
    if (!pair || !Number.isFinite(entry) || !Number.isFinite(positionSize) || positionSize <= 0) continue;

    const exitPrice = headerMap.exit >= 0 ? parseNumber(row[headerMap.exit]) : null;
    const rawSl = headerMap.sl >= 0 ? parseNumber(row[headerMap.sl]) : null;
    const rawTp = headerMap.tp >= 0 ? parseNumber(row[headerMap.tp]) : null;
    const stopLoss = rawSl && rawSl > 0 ? rawSl : null;
    const takeProfit = rawTp && rawTp > 0 ? rawTp : null;

    const rawCommission = headerMap.commission >= 0 ? (parseNumber(row[headerMap.commission]) ?? 0) : 0;
    const rawSwap = headerMap.swap >= 0 ? (parseNumber(row[headerMap.swap]) ?? 0) : 0;
    const rawProfit = headerMap.profit >= 0 ? parseNumber(row[headerMap.profit]) : null;

    // MT5 reports commission costs as negative numbers (e.g. -7.00); positive values represent rebates in MT5 or explicit fee magnitude in CSV.
    const commission = sourceTag === 'mt5'
      ? (rawCommission < 0 ? Number(Math.abs(rawCommission).toFixed(2)) : 0)
      : Number(Math.abs(rawCommission).toFixed(2));
    const rebate = sourceTag === 'mt5' && rawCommission > 0 ? Number(rawCommission.toFixed(2)) : 0;
    const swap = Number(rawSwap.toFixed(2));
    const grossPnl = rawProfit === null ? null : Number(rawProfit.toFixed(2));
    const netPnl = grossPnl === null ? null : Number((grossPnl - commission + rebate + swap).toFixed(2));

    const openDt = headerMap.openTime >= 0 ? parseMt5DateTime(row[headerMap.openTime]) : { date: '', time: '' };
    const closeDt = headerMap.closeTime >= 0 ? parseMt5DateTime(row[headerMap.closeTime]) : { date: '', time: '' };
    const explicitTime = headerMap.openHourMin >= 0 ? String(row[headerMap.openHourMin] || '').trim().match(/^(\d{2}):(\d{2})/) : null;
    const date = openDt.date || closeDt.date || new Date().toISOString().slice(0, 10);
    const time = openDt.time || (explicitTime ? `${explicitTime[1]}:${explicitTime[2]}` : '') || closeDt.time || '';

    const rawTicket = headerMap.ticket >= 0 ? String(row[headerMap.ticket] || '').trim() : '';
    const ticket = rawTicket || crypto
      .createHash('sha1')
      .update(`${sourceTag}|${pair}|${direction}|${date}|${time}|${entry}|${positionSize}|${exitPrice ?? ''}|${grossPnl ?? ''}`)
      .digest('hex')
      .slice(0, 20);

    const sessionInfo = time ? instruments.detectTradingSession(date, time, timeZone) : { session: null };

    let plannedRR = null;
    let realizedR = null;
    if (stopLoss !== null && stopLoss !== entry) {
      const validSl = (direction === 'long' && stopLoss < entry) || (direction === 'short' && stopLoss > entry);
      if (validSl) {
        const risk = Math.abs(entry - stopLoss);
        if (takeProfit !== null && ((direction === 'long' && takeProfit > entry) || (direction === 'short' && takeProfit < entry))) {
          plannedRR = Number((Math.abs(takeProfit - entry) / risk).toFixed(4));
        }
        if (exitPrice !== null) {
          realizedR = Number((((exitPrice - entry) * (direction === 'short' ? -1 : 1)) / risk).toFixed(4));
        }
      }
    }

    const rowNotes = headerMap.notes >= 0 ? String(row[headerMap.notes] || '').trim().slice(0, 400) : '';

    parsed.push({
      externalSource: sourceTag,
      externalAccount: defaultAccount || (sourceTag === 'csv' ? 'csv-import' : 'mt5-report'),
      externalTicket: ticket,
      pair,
      direction,
      entry,
      stopLoss,
      takeProfit,
      exitPrice,
      positionSize,
      commission: Math.max(0, commission),
      swap,
      grossPnl,
      pnl: netPnl,
      pnlMode: netPnl === null ? 'auto' : 'manual',
      date,
      time,
      tradeTimezone: instruments.isValidTimeZone(timeZone) ? timeZone : 'UTC',
      session: sessionInfo.session,
      sessionMode: sessionInfo.session ? 'auto' : null,
      plannedRR,
      realizedR,
      notes: rowNotes ? `${rowNotes} (${sourceLabel} #${ticket})` : `Imported from ${sourceLabel} (#${ticket})`,
    });
  }

  return parsed;
}

function parseMt5Report(content, { fileName = '', accountLabel = '', timeZone = 'UTC', source = 'mt5' } = {}) {
  const text = String(content || '');
  if (!text.trim()) throw new Error('The uploaded trade history file is empty.');
  const ext = String(fileName || '').toLowerCase();
  const isCsvMode = source === 'csv';
  const detectedAccount = extractAccountFromText(text) || accountLabel.trim() || (isCsvMode ? 'csv-import' : 'mt5-report');

  let rows = [];
  if (!isCsvMode && (ext.endsWith('.xml') || text.includes('<Workbook') || text.includes('<Row'))) {
    rows = extractXmlRows(text);
  } else if (!isCsvMode && (ext.endsWith('.html') || ext.endsWith('.htm') || /<tr\b/i.test(text))) {
    rows = extractHtmlRows(text);
  } else {
    rows = parseCsvLines(text);
  }

  const trades = mapRowsToTrades(rows, {
    defaultAccount: detectedAccount,
    timeZone,
    externalSource: isCsvMode ? 'csv' : 'mt5',
  });
  if (!trades.length) {
    throw new Error(
      isCsvMode
        ? 'No trades could be recognized in that CSV file. Include columns such as Symbol/Pair, Side/Type (Buy/Sell), Volume/Lots, Entry Price, and Exit Price.'
        : 'No MT5 positions or closed trades could be recognized in that file. Export Positions/History as HTML, XML, or CSV from MetaTrader 5.',
    );
  }
  return { account: detectedAccount, trades };
}

function parseCsvReport(content, options = {}) {
  return parseMt5Report(content, { ...options, source: 'csv' });
}

function maskAccountNumber(accountLogin) {
  const raw = String(accountLogin || '').trim();
  if (!raw) return '—';
  if (raw.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(6, raw.length - 4))}${raw.slice(-4)}`;
}

function getBridgeConfig() {
  const rawUrl = String(process.env.MT5_BRIDGE_URL || '').trim().replace(/\/+$/, '');
  if (!rawUrl) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('MT5_BRIDGE_URL is invalid.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('MT5_BRIDGE_URL must use http or https.');
  }
  return {
    url: parsed.toString().replace(/\/+$/, ''),
    token: String(process.env.MT5_BRIDGE_TOKEN || '').trim(),
  };
}

function normalizeBridgeAccountInfo(accountPayload) {
  if (!accountPayload || typeof accountPayload !== 'object') return {};
  const numOrNull = (val) => (val === null || val === undefined || val === '' || !Number.isFinite(Number(val)) ? null : Number(Number(val).toFixed(2)));
  return {
    brokerName: accountPayload.brokerName ? String(accountPayload.brokerName).trim().slice(0, 120) : null,
    currency: accountPayload.currency ? String(accountPayload.currency).trim().toUpperCase().slice(0, 16) : null,
    balance: numOrNull(accountPayload.balance),
    equity: numOrNull(accountPayload.equity),
    leverage: accountPayload.leverage ? String(accountPayload.leverage).trim().slice(0, 32) : null,
    accountType: accountPayload.accountType ? String(accountPayload.accountType).trim().slice(0, 40) : null,
  };
}

function isBridgeExpiredResponse(status, payload) {
  if (status === 401 || status === 403) return true;
  if (!payload || typeof payload !== 'object') return false;
  const code = String(payload.code || payload.status || '').toLowerCase();
  const msg = String(payload.error || payload.message || '').toLowerCase();
  return Boolean(payload.expired) || code === 'expired' || code === 'session_expired' || /expired|invalid investor password|authorization failed/i.test(msg);
}

async function verifyBridgeConnection({ serverName, accountLogin, investorPassword }) {
  const bridge = getBridgeConfig();
  if (!bridge) throw new BridgeNotConfiguredError();
  const response = await fetch(`${bridge.url}/v1/mt5/connect`, {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: {
      'Content-Type': 'application/json',
      ...(bridge.token ? { Authorization: `Bearer ${bridge.token}` } : {}),
    },
    body: JSON.stringify({ serverName, accountLogin, investorPassword }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (isBridgeExpiredResponse(response.status, payload)) {
      throw new BridgeAuthExpiredError(payload.error || 'MT5 investor credentials expired or were rejected by the broker server.');
    }
    throw new Error(payload.error || `MT5 bridge rejected connection (HTTP ${response.status}).`);
  }
  return normalizeBridgeAccountInfo(payload.account || payload);
}

async function syncFromBridge({ serverName, accountLogin, investorPassword, timeZone = 'UTC' }) {
  const bridge = getBridgeConfig();
  if (!bridge) {
    throw new BridgeNotConfiguredError();
  }
  const response = await fetch(`${bridge.url}/v1/mt5/history`, {
    method: 'POST',
    signal: AbortSignal.timeout(15000),
    headers: {
      'Content-Type': 'application/json',
      ...(bridge.token ? { Authorization: `Bearer ${bridge.token}` } : {}),
    },
    body: JSON.stringify({ serverName, accountLogin, investorPassword }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (isBridgeExpiredResponse(response.status, payload)) {
      throw new BridgeAuthExpiredError(payload.error || 'MT5 connection session expired. Reconnect your read-only investor password.');
    }
    throw new Error(payload.error || `MT5 bridge returned HTTP ${response.status}.`);
  }
  const rawTrades = Array.isArray(payload.trades) ? payload.trades : [];
  const rows = [
    ['Position', 'Symbol', 'Type', 'Volume', 'Open Time', 'Open Price', 'S / L', 'T / P', 'Close Time', 'Close Price', 'Commission', 'Swap', 'Profit'],
    ...rawTrades.map((t) => [
      t.ticket, t.symbol, t.type, t.volume, t.openTime, t.openPrice, t.sl ?? 0, t.tp ?? 0, t.closeTime ?? '', t.closePrice ?? '', t.commission ?? 0, t.swap ?? 0, t.profit ?? 0,
    ]),
  ];
  return {
    trades: rawTrades.length ? mapRowsToTrades(rows, { defaultAccount: String(accountLogin), timeZone }) : [],
    accountInfo: normalizeBridgeAccountInfo(payload.account),
  };
}

module.exports = {
  BridgeNotConfiguredError,
  BridgeAuthExpiredError,
  encryptSecret,
  decryptSecret,
  maskAccountNumber,
  parseMt5Report,
  parseCsvReport,
  verifyBridgeConnection,
  syncFromBridge,
  hasEncryptionKey: () => Boolean(getEncryptionKey()),
  isBridgeConfigured: () => Boolean(String(process.env.MT5_BRIDGE_URL || '').trim()),
};

