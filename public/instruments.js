((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TVInstruments = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const KNOWN_CRYPTO_BASES = new Set(['BTC', 'ETH', 'SOL', 'XRP', 'LTC', 'ADA', 'BNB', 'DOGE', 'AVAX', 'DOT', 'LINK', 'MATIC']);
  const INDEX_SPECS = {
    US30: { symbol: 'US30', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'USD' },
    DJI: { symbol: 'US30', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'USD' },
    NAS100: { symbol: 'NAS100', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'USD' },
    USTEC: { symbol: 'NAS100', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'USD' },
    US500: { symbol: 'US500', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'USD' },
    SPX500: { symbol: 'US500', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'USD' },
    GER40: { symbol: 'GER40', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'EUR' },
    DAX: { symbol: 'GER40', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'EUR' },
    UK100: { symbol: 'UK100', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'GBP' },
    FTSE: { symbol: 'UK100', group: 'Indices', type: 'index', contractSize: 1, pipSize: 1, decimals: 0, unit: 'points', quote: 'GBP' },
  };
  const CURRENCIES = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'NOK', 'SEK']);

  const SESSION_LABELS = {
    sydney: 'Sydney',
    tokyo: 'Tokyo',
    london: 'London',
    new_york: 'New York',
    other: 'Other',
  };

  function normalizeSymbol(rawPair) {
    return String(rawPair || '')
      .toUpperCase()
      .replace(/\.(M|PRO|RAW|ECN|STD|CASH|I|A|C)$/i, '')
      .replace(/[^A-Z0-9]/g, '');
  }

  function instrumentSpec(rawPair) {
    const symbol = normalizeSymbol(rawPair);
    if (!symbol) {
      return { symbol: '', group: 'Forex', type: 'forex', contractSize: 100000, pipSize: 0.0001, decimals: 5, unit: 'pips', base: '', quote: 'USD', known: false };
    }

    if (/^(XAU|GOLD)/.test(symbol)) {
      const quote = symbol.length >= 6 && CURRENCIES.has(symbol.slice(3, 6)) ? symbol.slice(3, 6) : 'USD';
      return { symbol, group: 'Metals', type: 'metal', contractSize: 100, pipSize: 0.01, decimals: 2, unit: 'points', base: 'XAU', quote, known: true };
    }
    if (/^(XAG|SILVER)/.test(symbol)) {
      const quote = symbol.length >= 6 && CURRENCIES.has(symbol.slice(3, 6)) ? symbol.slice(3, 6) : 'USD';
      return { symbol, group: 'Metals', type: 'metal', contractSize: 5000, pipSize: 0.001, decimals: 3, unit: 'points', base: 'XAG', quote, known: true };
    }

    for (const [key, spec] of Object.entries(INDEX_SPECS)) {
      if (symbol === key || symbol.startsWith(key)) {
        return { ...spec, base: spec.symbol, known: true };
      }
    }

    const cryptoMatch = symbol.match(/^([A-Z]{2,5})(USDT|USDC|USD)$/);
    if (cryptoMatch && KNOWN_CRYPTO_BASES.has(cryptoMatch[1])) {
      return {
        symbol,
        group: 'Crypto',
        type: 'crypto',
        contractSize: 1,
        pipSize: cryptoMatch[1] === 'SOL' || cryptoMatch[1] === 'XRP' ? 0.001 : 0.01,
        decimals: cryptoMatch[1] === 'SOL' || cryptoMatch[1] === 'XRP' ? 3 : 2,
        unit: 'points',
        base: cryptoMatch[1],
        quote: 'USD',
        known: true,
      };
    }

    if (symbol.length >= 6) {
      const base = symbol.slice(0, 3);
      const quote = symbol.slice(3, 6);
      if (CURRENCIES.has(base) && CURRENCIES.has(quote)) {
        const isJpy = quote === 'JPY';
        return {
          symbol: `${base}${quote}`,
          group: 'Forex',
          type: 'forex',
          contractSize: 100000,
          pipSize: isJpy ? 0.01 : 0.0001,
          decimals: isJpy ? 3 : 5,
          unit: 'pips',
          base,
          quote,
          known: true,
        };
      }
    }

    const isJpy = symbol.includes('JPY');
    return {
      symbol,
      group: 'Custom',
      type: 'custom',
      contractSize: 1,
      pipSize: isJpy ? 0.01 : 0.0001,
      decimals: isJpy ? 3 : 5,
      unit: 'pips',
      base: symbol,
      quote: 'USD',
      known: false,
    };
  }

  function roundCurrency(value) {
    return Number(Number(value).toFixed(2));
  }

  function resolveQuoteToUsdRate({ spec, exitPrice, quoteToUsdRate, ratesMap }) {
    if (quoteToUsdRate !== null && quoteToUsdRate !== undefined && quoteToUsdRate !== '') {
      const explicit = Number(quoteToUsdRate);
      if (Number.isFinite(explicit) && explicit > 0) return explicit;
    }
    if (!spec.quote || spec.quote === 'USD' || spec.quote === 'USDT' || spec.quote === 'USDC') return 1;
    if (spec.type === 'forex' && spec.base === 'USD' && Number.isFinite(exitPrice) && exitPrice > 0) {
      return 1 / exitPrice;
    }
    if (ratesMap && Number.isFinite(Number(ratesMap[spec.quote])) && Number(ratesMap[spec.quote]) > 0) {
      return 1 / Number(ratesMap[spec.quote]);
    }
    return null;
  }

  function calculateTradePnl({ pair, direction, entry, exitPrice, positionSize, commission = 0, swap = 0, quoteToUsdRate = null, ratesMap = null }) {
    const spec = instrumentSpec(pair);
    const entryNum = Number(entry);
    const exitNum = Number(exitPrice);
    const sizeNum = Number(positionSize);
    const commNum = commission === null || commission === undefined || commission === '' ? 0 : Number(commission);
    const swapNum = swap === null || swap === undefined || swap === '' ? 0 : Number(swap);

    if (!spec.known) {
      return { calculable: false, reason: 'unknown_instrument', spec };
    }
    if (!Number.isFinite(entryNum) || !Number.isFinite(exitNum) || !Number.isFinite(sizeNum) || sizeNum <= 0) {
      return { calculable: false, reason: 'missing_inputs', spec };
    }
    if (!Number.isFinite(commNum) || commNum < 0 || !Number.isFinite(swapNum)) {
      return { calculable: false, reason: 'invalid_costs', spec };
    }
    const dirSign = direction === 'short' ? -1 : direction === 'long' ? 1 : 0;
    if (!dirSign) {
      return { calculable: false, reason: 'missing_direction', spec };
    }

    const rate = resolveQuoteToUsdRate({ spec, exitPrice: exitNum, quoteToUsdRate, ratesMap });
    if (rate === null) {
      return { calculable: false, reason: 'needs_rate', spec };
    }

    const grossPnl = (exitNum - entryNum) * dirSign * sizeNum * spec.contractSize * rate;
    const netPnl = grossPnl - commNum + swapNum;

    return {
      calculable: true,
      grossPnl: roundCurrency(grossPnl),
      netPnl: roundCurrency(netPnl),
      commission: roundCurrency(commNum),
      swap: roundCurrency(swapNum),
      quoteToUsdRate: Number(rate.toFixed(8)),
      spec,
    };
  }

  function isValidTimeZone(timeZone) {
    if (!timeZone || typeof timeZone !== 'string') return false;
    try {
      new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
      return true;
    } catch {
      return false;
    }
  }

  function getPartsInZone(date, timeZone) {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = {};
    for (const part of fmt.formatToParts(date)) {
      if (part.type !== 'literal') parts[part.type] = Number(part.value);
    }
    return parts;
  }

  function zonedWallTimeToUtc(dateStr, timeStr, timeZone = 'UTC') {
    const [year, month, day] = String(dateStr).split('-').map(Number);
    const [hour, minute] = String(timeStr).split(':').map(Number);
    const zone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
    const target = Date.UTC(year, month - 1, day, hour, minute, 0);
    let instant = target;
    for (let i = 0; i < 2; i += 1) {
      const p = getPartsInZone(new Date(instant), zone);
      const observed = Date.UTC(p.year, p.month - 1, p.day, p.hour === 24 ? 0 : p.hour, p.minute, 0);
      instant += target - observed;
    }
    return new Date(instant);
  }

  function detectTradingSession(dateStr, timeStr, timeZone = 'UTC') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) || !/^\d{2}:\d{2}$/.test(String(timeStr || ''))) {
      return { session: null, activeSessions: [], utcTime: null };
    }
    const utcDate = zonedWallTimeToUtc(dateStr, timeStr, timeZone);
    const centers = [
      { key: 'new_york', tz: 'America/New_York', start: 8, end: 17 },
      { key: 'london', tz: 'Europe/London', start: 8, end: 17 },
      { key: 'tokyo', tz: 'Asia/Tokyo', start: 9, end: 18 },
      { key: 'sydney', tz: 'Australia/Sydney', start: 7, end: 16 },
    ];
    const activeSessions = [];
    for (const center of centers) {
      const p = getPartsInZone(utcDate, center.tz);
      const hour = p.hour === 24 ? 0 : p.hour;
      if (hour >= center.start && hour < center.end) {
        activeSessions.push(center.key);
      }
    }
    return {
      session: activeSessions[0] || 'other',
      activeSessions,
      utcTime: utcDate.toISOString(),
    };
  }

  function formatInZone(date, timeZone = 'UTC') {
    const zone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
    const p = getPartsInZone(date, zone);
    const hour = p.hour === 24 ? 0 : p.hour;
    return {
      date: `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`,
      time: `${String(hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`,
      timeZone: zone,
    };
  }

  function shiftDateStr(dateStr, deltaDays) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + Number(deltaDays || 0)));
    return dt.toISOString().slice(0, 10);
  }

  function getMondayOfDate(dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const offset = (dt.getUTCDay() + 6) % 7;
    dt.setUTCDate(dt.getUTCDate() - offset);
    return dt.toISOString().slice(0, 10);
  }

  function convertTradeTimestamp(dateStr, timeStr, sourceTimeZone = 'UTC', targetTimeZone = 'UTC') {
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? String(dateStr) : null;
    if (!safeDate) return null;
    const hasTime = /^\d{2}:\d{2}$/.test(String(timeStr || ''));
    const safeTime = hasTime ? String(timeStr) : '00:00';
    const srcZone = isValidTimeZone(sourceTimeZone) ? sourceTimeZone : 'UTC';
    const dstZone = isValidTimeZone(targetTimeZone) ? targetTimeZone : 'UTC';
    const utcDate = zonedWallTimeToUtc(safeDate, safeTime, srcZone);
    const converted = hasTime ? formatInZone(utcDate, dstZone) : { date: safeDate, time: '', timeZone: dstZone };
    return {
      utcMs: utcDate.getTime(),
      utcIso: utcDate.toISOString(),
      localDate: converted.date,
      localTime: converted.time,
      localWeekStart: getMondayOfDate(converted.date),
      hasTime,
    };
  }

  function calculatePositionSizing({
    accountBalance,
    riskPercent,
    currency = 'USD',
    instrument,
    direction = 'long',
    entryPrice,
    stopLossPrice,
    targetPrice = null,
    ratesMap = {},
  }) {
    const accountCurrency = currency === 'NGN' ? 'NGN' : 'USD';
    const selected = instrument && typeof instrument === 'object' ? instrument : null;
    const account = Number(accountBalance);
    const riskPct = Number(riskPercent);
    const entry = Number(entryPrice);
    const stop = Number(stopLossPrice);
    const target = targetPrice === null || targetPrice === undefined || targetPrice === '' ? null : Number(targetPrice);

    if (
      !selected
      || ![account, riskPct, entry, stop].every((v) => Number.isFinite(v) && v > 0)
      || riskPct > 100
      || entry === stop
      || (direction === 'long' && stop >= entry)
      || (direction === 'short' && stop <= entry)
      || (target !== null && (!Number.isFinite(target) || target <= 0 || (direction === 'long' && target <= entry) || (direction === 'short' && target >= entry)))
    ) {
      return { ok: false, reason: 'invalid_inputs', currency: accountCurrency };
    }

    const amountAtRisk = (account * riskPct) / 100;
    const distance = Math.abs(entry - stop);
    const rewardDistance = target === null ? null : Math.abs(target - entry);
    const rr = rewardDistance === null ? null : rewardDistance / distance;
    const quoteCurrency = selected.quote || 'USD';
    const isForex = selected.type === 'forex';
    const unitsPerLot = isForex ? 100000 : Number(selected.contractSize || 1);
    const unitLabel = isForex ? 'units' : (selected.unit || 'contracts');

    let quoteToAccount = null;
    let usdToAccount = 1;
    let conversionPath = 'direct';

    if (accountCurrency === 'USD') {
      if (isForex) {
        quoteToAccount = quoteCurrency === 'USD' ? 1 : 1 / stop;
        conversionPath = quoteCurrency === 'USD' ? 'direct' : 'stop_inverse';
      } else {
        quoteToAccount = 1;
        conversionPath = 'direct';
      }
    } else {
      const usdToNgn = ratesMap && Number.isFinite(Number(ratesMap.NGN)) && Number(ratesMap.NGN) > 0
        ? Number(ratesMap.NGN)
        : null;
      usdToAccount = usdToNgn;

      let quoteToUsd = null;
      if (quoteCurrency === 'USD' || quoteCurrency === 'USDT' || quoteCurrency === 'USDC') {
        quoteToUsd = 1;
        conversionPath = 'usd_to_ngn';
      } else if (isForex && String(selected.symbol || '').startsWith('USD')) {
        quoteToUsd = 1 / stop;
        conversionPath = 'stop_inverse_to_ngn';
      } else if (ratesMap && Number.isFinite(Number(ratesMap[quoteCurrency])) && Number(ratesMap[quoteCurrency]) > 0) {
        quoteToUsd = 1 / Number(ratesMap[quoteCurrency]);
        conversionPath = 'cross_rate_to_ngn';
      }

      if (quoteCurrency === 'NGN') {
        quoteToAccount = 1;
        conversionPath = 'direct';
      } else if (usdToNgn === null || quoteToUsd === null) {
        return {
          ok: false,
          reason: 'fx_unavailable',
          currency: accountCurrency,
          missingCurrency: usdToNgn === null ? 'NGN' : quoteCurrency,
          amountAtRisk,
          distance,
          rr,
        };
      } else {
        quoteToAccount = quoteToUsd * usdToNgn;
      }
    }

    const riskPerLot = isForex
      ? (distance / selected.pipSize) * (unitsPerLot * selected.pipSize * quoteToAccount)
      : distance * unitsPerLot * quoteToAccount;

    if (!Number.isFinite(riskPerLot) || riskPerLot <= 0) {
      return { ok: false, reason: 'invalid_inputs', currency: accountCurrency };
    }

    const lots = amountAtRisk / riskPerLot;
    const units = lots * unitsPerLot;
    const potentialProfit = rr === null ? null : amountAtRisk * rr;
    const amountAtRiskUsd = accountCurrency === 'NGN' && usdToAccount ? amountAtRisk / usdToAccount : amountAtRisk;

    return {
      ok: true,
      currency: accountCurrency,
      quoteCurrency,
      amountAtRisk,
      amountAtRiskUsd,
      distance,
      riskPerLot,
      lots,
      units,
      unitLabel,
      rr,
      potentialProfit,
      quoteToAccount,
      usdToAccount,
      conversionPath,
    };
  }

  return {
    SESSION_LABELS,
    normalizeSymbol,
    instrumentSpec,
    calculateTradePnl,
    calculatePositionSizing,
    isValidTimeZone,
    zonedWallTimeToUtc,
    formatInZone,
    shiftDateStr,
    getMondayOfDate,
    convertTradeTimestamp,
    detectTradingSession,
  };
});
