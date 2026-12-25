(() => {
  const CURRENCY_STORAGE_KEY = 'trade-vera-risk-currency';
  const CURRENCIES = {
    USD: { code: 'USD', symbol: '$', placeholder: '10000', name: 'US Dollar' },
    NGN: { code: 'NGN', symbol: '₦', placeholder: '5000000', name: 'Nigerian Naira' },
  };

  const balance = document.getElementById('account-balance');
  const currencyToggle = document.getElementById('account-currency-toggle');
  const currencySuffix = document.getElementById('account-currency-suffix');
  const currencyRateNote = document.getElementById('currency-rate-note');
  const directionToggle = document.getElementById('position-direction');
  const riskPercentage = document.getElementById('risk-percentage');
  const instrumentSearch = document.getElementById('instrument-search');
  const instrumentInput = document.getElementById('instrument');
  const instrumentMenu = document.getElementById('instrument-menu');
  const instrumentToggle = document.getElementById('instrument-toggle');
  const selectedInstrument = document.getElementById('selected-instrument');
  const entryPrice = document.getElementById('entry-price');
  const targetPrice = document.getElementById('target-price');
  const exitPrice = document.getElementById('exit-price');
  const lotSizeOutput = document.getElementById('lot-size-output');
  const lotSizeCaption = document.getElementById('lot-size-caption');
  const unitsOutput = document.getElementById('units-output');
  const riskOutput = document.getElementById('risk-output');
  const riskPerLotOutput = document.getElementById('risk-per-lot-output');
  const stopDistanceOutput = document.getElementById('stop-distance-output');
  const rewardRiskOutput = document.getElementById('reward-risk-output');
  const potentialProfitOutput = document.getElementById('potential-profit-output');
  const ruleNote = document.getElementById('instrument-rule-note');
  const status = document.getElementById('calculator-status');

  const instruments = [
    { symbol: 'EURUSD', group: 'Forex', type: 'forex', quote: 'USD', pipSize: 0.0001 },
    { symbol: 'GBPUSD', group: 'Forex', type: 'forex', quote: 'USD', pipSize: 0.0001 },
    { symbol: 'AUDUSD', group: 'Forex', type: 'forex', quote: 'USD', pipSize: 0.0001 },
    { symbol: 'NZDUSD', group: 'Forex', type: 'forex', quote: 'USD', pipSize: 0.0001 },
    { symbol: 'USDCAD', group: 'Forex', type: 'forex', quote: 'CAD', pipSize: 0.0001 },
    { symbol: 'USDCHF', group: 'Forex', type: 'forex', quote: 'CHF', pipSize: 0.0001 },
    { symbol: 'USDJPY', group: 'Forex', type: 'forex', quote: 'JPY', pipSize: 0.01 },
    { symbol: 'EURGBP', group: 'Forex', type: 'forex', quote: 'GBP', pipSize: 0.0001 },
    { symbol: 'EURJPY', group: 'Forex', type: 'forex', quote: 'JPY', pipSize: 0.01 },
    { symbol: 'GBPJPY', group: 'Forex', type: 'forex', quote: 'JPY', pipSize: 0.01 },
    { symbol: 'XAUUSD', group: 'Metals', type: 'metal', quote: 'USD', contractSize: 100, unit: 'oz' },
    { symbol: 'US30', group: 'Indices', type: 'index', quote: 'USD', contractSize: 1, unit: 'contracts' },
    { symbol: 'NAS100', group: 'Indices', type: 'index', quote: 'USD', contractSize: 1, unit: 'contracts' },
    { symbol: 'US500', group: 'Indices', type: 'index', quote: 'USD', contractSize: 1, unit: 'contracts' },
    { symbol: 'BTCUSD', group: 'Crypto', type: 'crypto', quote: 'USD', contractSize: 1, unit: 'contracts' },
    { symbol: 'ETHUSD', group: 'Crypto', type: 'crypto', quote: 'USD', contractSize: 1, unit: 'contracts' },
  ];

  let direction = 'long';
  let selected = null;
  let hasCalculated = false;
  let ratesMap = {};
  let ratesSource = 'loading';
  let ratesLoading = true;

  let accountCurrency = (() => {
    try {
      return localStorage.getItem(CURRENCY_STORAGE_KEY) === 'NGN' ? 'NGN' : 'USD';
    } catch {
      return 'USD';
    }
  })();

  const fmt = (value, digits = 2) => Number(value).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

  const formatMoney = (value, currency = accountCurrency) => {
    const meta = CURRENCIES[currency] || CURRENCIES.USD;
    return `${meta.symbol}${fmt(value, 2)}`;
  };

  const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));

  const clearCalculatedOutputs = () => {
    [lotSizeOutput, unitsOutput, riskOutput, riskPerLotOutput, stopDistanceOutput, rewardRiskOutput, potentialProfitOutput]
      .forEach((element) => { element.textContent = '—'; });
    lotSizeCaption.textContent = 'Enter values and calculate';
  };

  const updateRuleNote = () => {
    if (!selected) {
      ruleNote.textContent = 'Instrument rules appear here after selection. Results are estimates, not trading advice.';
      return;
    }
    if (accountCurrency === 'NGN') {
      const ngnRate = Number(ratesMap.NGN);
      const hasNgnRate = Number.isFinite(ngnRate) && ngnRate > 0;
      const rateSuffix = hasNgnRate ? `$1 = ₦${fmt(ngnRate, 2)}` : 'live USD/NGN rate unavailable';
      if (selected.type === 'forex') {
        if (selected.quote === 'USD') {
          ruleNote.textContent = `${selected.symbol} converts USD pip risk to NGN using live FX (${rateSuffix}).`;
        } else if (selected.symbol.startsWith('USD')) {
          ruleNote.textContent = `${selected.symbol} converts ${selected.quote} risk at your stop price to USD, then to NGN (${rateSuffix}).`;
        } else {
          const quoteRate = Number(ratesMap[selected.quote]);
          const crossTxt = hasNgnRate && Number.isFinite(quoteRate) && quoteRate > 0
            ? `1 ${selected.quote} = ₦${fmt(ngnRate / quoteRate, 2)}`
            : `live ${selected.quote}/NGN rate unavailable`;
          ruleNote.textContent = `${selected.symbol} converts ${selected.quote} pip risk to NGN via live cross rate (${crossTxt}).`;
        }
      } else {
        ruleNote.textContent = `${selected.symbol} (${selected.contractSize} ${selected.unit}/lot) converts USD risk to NGN using live FX (${rateSuffix}).`;
      }
      return;
    }

    ruleNote.textContent = selected.type === 'forex'
      ? 'Forex calculation uses the selected pair’s pip size and an approximate quote-currency conversion from the exit price.'
      : `${selected.symbol} uses ${selected.contractSize} ${selected.unit} per lot.`;
  };

  const updateCurrencyRateNote = () => {
    if (!currencyRateNote) return;
    if (accountCurrency !== 'NGN') {
      currencyRateNote.hidden = true;
      currencyRateNote.classList.remove('is-error');
      currencyRateNote.innerHTML = '';
      return;
    }

    currencyRateNote.hidden = false;
    const ngnRate = Number(ratesMap.NGN);
    if (ratesLoading) {
      currencyRateNote.classList.remove('is-error');
      currencyRateNote.textContent = 'Fetching live USD/NGN exchange rate…';
      return;
    }
    if (Number.isFinite(ngnRate) && ngnRate > 0) {
      currencyRateNote.classList.remove('is-error');
      currencyRateNote.innerHTML = `Live FX: <strong class="mono">$1 = ₦${esc(fmt(ngnRate, 2))}</strong> <button class="currency-refresh-btn" type="button" data-refresh-fx>Refresh</button>`;
      return;
    }
    currencyRateNote.classList.add('is-error');
    currencyRateNote.innerHTML = 'Live USD/NGN exchange rate is unavailable right now. <button class="currency-refresh-btn" type="button" data-refresh-fx>Retry</button>';
  };

  const applyCurrencyUi = () => {
    const meta = CURRENCIES[accountCurrency] || CURRENCIES.USD;
    if (currencyToggle) {
      [...currencyToggle.querySelectorAll('[data-currency]')].forEach((btn) => {
        const isActive = btn.dataset.currency === accountCurrency;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      });
    }
    if (currencySuffix) currencySuffix.textContent = meta.code;
    if (balance) balance.placeholder = meta.placeholder;
    updateCurrencyRateNote();
    updateRuleNote();
  };

  const setCurrency = (nextCurrency) => {
    const normalized = nextCurrency === 'NGN' ? 'NGN' : 'USD';
    if (normalized === accountCurrency) return;
    accountCurrency = normalized;
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, accountCurrency);
    } catch {}
    applyCurrencyUi();
    if (accountCurrency === 'NGN' && !(Number(ratesMap.NGN) > 0) && !ratesLoading) {
      fetchRates(true);
    }
    if (hasCalculated) {
      calculateLotSize();
    } else if (status.textContent !== 'Enter your values to calculate.') {
      status.textContent = 'Ready to calculate.';
    }
  };

  const fetchRates = async (forceRefresh = false) => {
    ratesLoading = true;
    updateCurrencyRateNote();
    try {
      const endpoint = forceRefresh ? '/api/instruments/rates?refresh=1' : '/api/instruments/rates';
      const data = await window.TJ.api(endpoint);
      ratesMap = (data && data.rates && typeof data.rates === 'object') ? data.rates : {};
      ratesSource = data?.source || 'unavailable';
    } catch {
      ratesMap = {};
      ratesSource = 'unavailable';
    } finally {
      ratesLoading = false;
      updateCurrencyRateNote();
      updateRuleNote();
      if (hasCalculated && accountCurrency === 'NGN') {
        calculateLotSize();
      }
    }
  };

  const renderOptions = (query = '') => {
    const normalized = query.trim().toUpperCase();
    const matches = instruments.filter((item) => !normalized || item.symbol.includes(normalized) || item.group.toUpperCase().includes(normalized));
    instrumentMenu.innerHTML = matches.length
      ? matches.map((item) => `<button class="instrument-option" type="button" role="option" data-symbol="${item.symbol}"><span class="instrument-option-symbol">${item.symbol}</span><span class="instrument-option-group">${item.group}</span></button>`).join('')
      : '<div class="instrument-empty">No matching instruments</div>';
    instrumentMenu.hidden = false;
    instrumentSearch.setAttribute('aria-expanded', 'true');
  };

  const closeOptions = () => {
    instrumentMenu.hidden = true;
    instrumentSearch.setAttribute('aria-expanded', 'false');
  };

  const selectInstrument = (symbol) => {
    selected = instruments.find((item) => item.symbol === symbol) || null;
    instrumentInput.value = selected?.symbol || '';
    instrumentSearch.value = selected?.symbol || '';
    selectedInstrument.textContent = selected
      ? `${selected.group} · ${selected.type === 'forex' ? '100,000-unit contract' : `${selected.contractSize} ${selected.unit} per lot`}`
      : 'Choose an instrument to set its contract and pip rules.';
    updateRuleNote();
    closeOptions();
  };

  const calculateLotSize = () => {
    hasCalculated = true;
    const engine = window.TVInstruments?.calculatePositionSizing;
    const targetValue = targetPrice.value.trim() === '' ? null : Number(targetPrice.value);

    const result = engine
      ? engine({
        accountBalance: balance.value,
        riskPercent: riskPercentage.value,
        currency: accountCurrency,
        instrument: selected,
        direction,
        entryPrice: entryPrice.value,
        stopLossPrice: exitPrice.value,
        targetPrice: targetValue,
        ratesMap,
      })
      : { ok: false, reason: 'invalid_inputs' };

    if (!result.ok) {
      if (result.reason === 'fx_unavailable') {
        lotSizeOutput.textContent = '—';
        unitsOutput.textContent = '—';
        riskPerLotOutput.textContent = '—';
        potentialProfitOutput.textContent = '—';
        riskOutput.textContent = formatMoney(result.amountAtRisk, accountCurrency);
        stopDistanceOutput.textContent = fmt(result.distance, selected?.type === 'forex' ? 5 : 2);
        rewardRiskOutput.textContent = result.rr === null ? '—' : `1 : ${fmt(result.rr)}`;
        lotSizeCaption.textContent = 'Live FX rate required for NGN sizing';
        status.textContent = ratesLoading
          ? 'Fetching live USD/NGN exchange rate…'
          : `Live USD/${result.missingCurrency || 'NGN'} exchange rate is unavailable right now. Retry above or switch to USD.`;
        return;
      }
      clearCalculatedOutputs();
      status.textContent = !selected
        ? 'Select an instrument to continue.'
        : 'Check direction, stop/target placement, and use risk up to 100%.';
      return;
    }

    const priceDecimals = selected.type === 'forex' ? 5 : 2;
    lotSizeOutput.textContent = `${fmt(result.lots)} lots`;
    lotSizeCaption.textContent = `${selected.symbol} · ${fmt(result.distance, priceDecimals)} price distance`;
    unitsOutput.textContent = `${fmt(result.units, 0)} ${result.unitLabel}`;
    riskOutput.textContent = formatMoney(result.amountAtRisk, accountCurrency);
    riskPerLotOutput.textContent = `${formatMoney(result.riskPerLot, accountCurrency)} / lot`;
    stopDistanceOutput.textContent = fmt(result.distance, priceDecimals);
    rewardRiskOutput.textContent = result.rr === null ? '—' : `1 : ${fmt(result.rr)}`;
    potentialProfitOutput.textContent = result.potentialProfit === null ? '—' : formatMoney(result.potentialProfit, accountCurrency);

    if (accountCurrency === 'NGN') {
      const usdEquiv = Number.isFinite(result.amountAtRiskUsd) ? ` (~$${fmt(result.amountAtRiskUsd, 2)} at $1 = ₦${fmt(result.usdToAccount, 2)})` : '';
      status.textContent = `Risking ${formatMoney(result.amountAtRisk, 'NGN')}${usdEquiv} at ${fmt(Number(riskPercentage.value))}% of your account.`;
    } else {
      status.textContent = `Risking ${formatMoney(result.amountAtRisk, 'USD')} at ${fmt(Number(riskPercentage.value))}% of your account.`;
    }
    updateRuleNote();
  };

  const resetLotSize = () => {
    hasCalculated = false;
    balance.value = '';
    riskPercentage.value = '';
    entryPrice.value = '';
    exitPrice.value = '';
    targetPrice.value = '';
    direction = 'long';
    [...directionToggle.children].forEach((item) => item.classList.toggle('active', item.dataset.value === direction));
    selected = null;
    instrumentInput.value = '';
    instrumentSearch.value = '';
    selectedInstrument.textContent = 'Choose an instrument to set its contract and pip rules.';
    updateRuleNote();
    clearCalculatedOutputs();
    status.textContent = 'Enter your values to calculate.';
    closeOptions();
  };

  currencyToggle?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-currency]');
    if (!button) return;
    setCurrency(button.dataset.currency);
  });

  currencyRateNote?.addEventListener('click', (event) => {
    if (event.target.closest('[data-refresh-fx]')) {
      fetchRates(true);
    }
  });

  instrumentSearch.addEventListener('focus', () => renderOptions(instrumentSearch.value === selected?.symbol ? '' : instrumentSearch.value));
  directionToggle.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    direction = button.dataset.value;
    [...directionToggle.children].forEach((item) => item.classList.toggle('active', item === button));
  });
  instrumentSearch.addEventListener('input', () => {
    selected = null;
    instrumentInput.value = '';
    selectedInstrument.textContent = 'Choose an instrument to set its contract and pip rules.';
    updateRuleNote();
    renderOptions(instrumentSearch.value);
  });
  instrumentToggle.addEventListener('click', () => (instrumentMenu.hidden ? renderOptions('') : closeOptions()));
  instrumentMenu.addEventListener('click', (event) => {
    const option = event.target.closest('[data-symbol]');
    if (option) selectInstrument(option.dataset.symbol);
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('#instrument-picker')) closeOptions();
  });
  document.getElementById('calculate-lot-size').addEventListener('click', calculateLotSize);
  document.getElementById('reset-lot-size').addEventListener('click', resetLotSize);
  [balance, riskPercentage, entryPrice, exitPrice, targetPrice].forEach((element) => element.addEventListener('input', () => {
    if (status.textContent !== 'Enter your values to calculate.') status.textContent = 'Ready to calculate.';
  }));

  const readOptionalNumber = (id) => {
    const value = document.getElementById(id).value.trim();
    return value === '' ? null : Number(value);
  };
  const calculateRR = () => {
    const entry = readOptionalNumber('qrr-entry');
    const stop = readOptionalNumber('qrr-stop');
    const target = readOptionalNumber('qrr-target');
    const output = document.getElementById('qrr-out');
    if (entry === null || stop === null || target === null || ![entry, stop, target].every(Number.isFinite) || entry === stop) {
      output.textContent = '—';
      output.style.color = 'var(--gold-soft)';
      return;
    }
    const rr = Math.abs(target - entry) / Math.abs(entry - stop);
    output.textContent = `1 : ${rr.toFixed(2)}`;
    output.style.color = rr >= 2 ? 'var(--green)' : rr >= 1 ? 'var(--gold-soft)' : 'var(--red)';
  };

  ['qrr-entry', 'qrr-stop', 'qrr-target'].forEach((id) => document.getElementById(id).addEventListener('input', calculateRR));

  applyCurrencyUi();
  renderOptions('');
  closeOptions();
  window.TJ.ready.then(() => {
    calculateRR();
    fetchRates(false);
  }).catch(() => {
    ratesLoading = false;
    updateCurrencyRateNote();
  });
})();
