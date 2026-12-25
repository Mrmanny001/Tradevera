(() => {
  const TOOL_IDS = ['expectancy', 'breakeven', 'risk-of-ruin', 'profit-factor', 'position-size'];
  const tabs = [...document.querySelectorAll('[data-tool-tab]')];
  const panels = [...document.querySelectorAll('[data-tool-panel]')];

  function activateTool(rawId, pushHash = false) {
    const id = TOOL_IDS.includes(rawId) ? rawId : 'expectancy';
    tabs.forEach((tab) => {
      const active = tab.dataset.toolTab === id;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    panels.forEach((panel) => {
      const active = panel.dataset.toolPanel === id;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
    if (pushHash && window.location.hash !== `#${id}`) {
      history.replaceState(null, '', `#${id}`);
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => activateTool(tab.dataset.toolTab, true));
  });

  document.querySelectorAll('[data-tool-link]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.dataset.toolLink;
      if (TOOL_IDS.includes(id)) {
        event.preventDefault();
        activateTool(id, true);
      }
    });
  });

  window.addEventListener('hashchange', () => {
    activateTool(window.location.hash.replace('#', ''), false);
  });

  activateTool(window.location.hash.replace('#', ''), false);

  const fmtMoney = (val, currency = 'USD') => {
    const num = Number.isFinite(val) ? val : 0;
    const sym = currency === 'NGN' ? '₦' : '$';
    const abs = Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${num < 0 ? '−' : ''}${sym}${abs}`;
  };

  const fmtSignedMoney = (val, currency = 'USD') => {
    if (!Number.isFinite(val)) return '—';
    const prefix = val > 0 ? '+' : '';
    return `${prefix}${fmtMoney(val, currency)}`;
  };

  const setTone = (el, state) => {
    if (!el) return;
    el.classList.remove('is-positive', 'is-negative', 'is-warning');
    if (state) el.classList.add(state);
  };

  // 1. Expectancy calculator
  const expWinRate = document.getElementById('exp-win-rate');
  const expAvgWin = document.getElementById('exp-avg-win');
  const expAvgLoss = document.getElementById('exp-avg-loss');
  const expTrades = document.getElementById('exp-trades');

  function updateExpectancy() {
    const wr = Math.min(100, Math.max(0, Number(expWinRate.value) || 0)) / 100;
    const avgW = Math.max(0, Number(expAvgWin.value) || 0);
    const avgL = Math.max(0.01, Number(expAvgLoss.value) || 0.01);
    const n = Math.max(1, Math.round(Number(expTrades.value) || 100));

    const lr = 1 - wr;
    const expDollar = wr * avgW - lr * avgL;
    const rr = avgW / avgL;
    const expR = wr * rr - lr;
    const projected = expDollar * n;
    const grossLoss = lr * avgL;
    const pf = grossLoss > 0 ? (wr * avgW) / grossLoss : Infinity;

    const perTradeEl = document.getElementById('exp-per-trade');
    const rEl = document.getElementById('exp-r-value');
    const projEl = document.getElementById('exp-projected-value');
    perTradeEl.textContent = fmtSignedMoney(expDollar);
    rEl.textContent = `${expR > 0 ? '+' : expR < 0 ? '−' : ''}${Math.abs(expR).toFixed(2)}R`;
    document.getElementById('exp-rr-value').textContent = `${rr.toFixed(2)} : 1`;
    document.getElementById('exp-projected-label').textContent = `Projected ${n}-trade P&L`;
    projEl.textContent = fmtSignedMoney(projected);
    document.getElementById('exp-pf-value').textContent = Number.isFinite(pf) ? pf.toFixed(2) : '∞';

    const tone = expDollar > 0 ? 'is-positive' : expDollar < 0 ? 'is-negative' : 'is-warning';
    setTone(perTradeEl, tone);
    setTone(rEl, tone);
    setTone(projEl, tone);

    document.getElementById('exp-caption').textContent = expDollar >= 0
      ? `Positive edge: ${expR >= 0 ? '+' : ''}${expR.toFixed(2)}R expected per trade`
      : `Negative edge: losing ${Math.abs(expR).toFixed(2)}R per trade on average`;

    const beRate = (1 / (1 + rr)) * 100;
    document.getElementById('exp-insight').innerHTML = `<strong>What this tells you</strong><p>At a ${rr.toFixed(2)}:1 payoff ratio, your breakeven win rate is ${beRate.toFixed(1)}%. You are currently ${(wr * 100 - beRate) >= 0 ? 'above' : 'below'} breakeven by ${Math.abs(wr * 100 - beRate).toFixed(1)} percentage points.</p>`;
  }

  [expWinRate, expAvgWin, expAvgLoss, expTrades].forEach((input) => input?.addEventListener('input', updateExpectancy));

  // 2. Breakeven win rate
  let beMode = 'rr';
  const beRr = document.getElementById('be-rr');
  const beWin = document.getElementById('be-win');
  const beLoss = document.getElementById('be-loss');
  const beActual = document.getElementById('be-actual-wr');
  const beRrFields = document.getElementById('be-rr-fields');
  const beMoneyFields = document.getElementById('be-money-fields');

  document.querySelectorAll('[data-be-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      beMode = btn.dataset.beMode;
      document.querySelectorAll('[data-be-mode]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      beRrFields.hidden = beMode !== 'rr';
      beMoneyFields.hidden = beMode !== 'money';
      updateBreakeven();
    });
  });

  function updateBreakeven() {
    let rr = 2;
    if (beMode === 'rr') {
      rr = Math.max(0.05, Number(beRr.value) || 0.05);
    } else {
      const w = Math.max(0.01, Number(beWin.value) || 0.01);
      const l = Math.max(0.01, Number(beLoss.value) || 0.01);
      rr = w / l;
    }

    const beRate = (1 / (1 + rr)) * 100;
    const actual = Math.min(100, Math.max(0, Number(beActual.value) || 0));
    const cushion = actual - beRate;

    document.getElementById('be-rate-out').textContent = `${beRate.toFixed(1)}%`;
    document.getElementById('be-effective-rr').textContent = `${rr.toFixed(2)} : 1`;

    const cushionEl = document.getElementById('be-cushion-out');
    cushionEl.textContent = `${cushion >= 0 ? '+' : '−'}${Math.abs(cushion).toFixed(1)}%`;
    setTone(cushionEl, cushion > 0 ? 'is-positive' : cushion < 0 ? 'is-negative' : 'is-warning');

    const neededWins = Math.ceil((beRate / 100) * 10);
    document.getElementById('be-caption').textContent = `At ${rr.toFixed(2)}R payoff, winning ${neededWins}+ out of 10 trades stays profitable before fees`;

    const benchmarks = [1, 1.5, 2, 3, 4];
    let closest = benchmarks[0];
    benchmarks.forEach((b) => {
      if (Math.abs(b - rr) < Math.abs(closest - rr)) closest = b;
    });
    document.getElementById('be-matrix').innerHTML = benchmarks.map((b) => {
      const pct = ((1 / (1 + b)) * 100).toFixed(1);
      return `<div class="${b === closest ? 'is-highlighted' : ''}"><span>${b.toFixed(1)} : 1 R:R</span><b class="tabular">${pct}%</b></div>`;
    }).join('');
  }

  [beRr, beWin, beLoss, beActual].forEach((input) => input?.addEventListener('input', updateBreakeven));

  // 3. Risk of ruin (Absorbing Markov dynamic programming over risk units)
  const rorWinRate = document.getElementById('ror-win-rate');
  const rorRr = document.getElementById('ror-rr');
  const rorRisk = document.getElementById('ror-risk');
  const rorLimit = document.getElementById('ror-limit');

  document.querySelectorAll('[data-ror-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rorLimit.value = btn.dataset.rorPreset;
      updateRiskOfRuin();
    });
  });

  function solveRuinProbability(p, rr, startUnits) {
    const q = 1 - p;
    const edge = p * rr - q;
    if (edge <= 0) return 1;
    if (startUnits <= 0) return 1;
    // Upper reflecting/escape target sufficiently above startUnits so positive-drift paths escape cleanly
    const escapeUnits = Math.min(400, Math.max(startUnits * 4, startUnits + 60));
    const prob = new Float64Array(escapeUnits + 1);
    for (let u = 0; u <= startUnits; u += 1) {
      prob[u] = Math.max(0, 1 - u / escapeUnits);
    }
    prob[0] = 1;

    const getProb = (pos) => {
      if (pos <= 0) return 1;
      if (pos >= escapeUnits) return 0;
      const lo = Math.floor(pos);
      const hi = Math.ceil(pos);
      if (lo === hi) return prob[lo];
      const t = pos - lo;
      return prob[lo] * (1 - t) + prob[hi] * t;
    };

    for (let iter = 0; iter < 500; iter += 1) {
      let maxDiff = 0;
      for (let u = 1; u < escapeUnits; u += 1) {
        const nextVal = p * getProb(u + rr) + q * prob[u - 1];
        const diff = Math.abs(nextVal - prob[u]);
        if (diff > maxDiff) maxDiff = diff;
        prob[u] = nextVal;
      }
      if (maxDiff < 1e-7) break;
    }
    return Math.min(1, Math.max(0, getProb(startUnits)));
  }

  function streakProbability(q, trades, streak) {
    if (streak <= 0) return 1;
    if (q <= 0) return 0;
    if (q >= 1) return trades >= streak ? 1 : 0;
    // Exact Markov DP over current consecutive losses: 0 .. streak (absorbing)
    let state = new Float64Array(streak + 1);
    state[0] = 1;
    for (let t = 0; t < trades; t += 1) {
      const next = new Float64Array(streak + 1);
      next[streak] = state[streak];
      for (let s = 0; s < streak; s += 1) {
        const cur = state[s];
        if (cur === 0) continue;
        next[0] += cur * (1 - q);
        if (s + 1 >= streak) next[streak] += cur * q;
        else next[s + 1] += cur * q;
      }
      state = next;
    }
    return Math.min(1, Math.max(0, state[streak]));
  }

  function updateRiskOfRuin() {
    const p = Math.min(99, Math.max(1, Number(rorWinRate.value) || 1)) / 100;
    const rr = Math.min(20, Math.max(0.1, Number(rorRr.value) || 0.1));
    const risk = Math.min(100, Math.max(0.1, Number(rorRisk.value) || 0.1));
    const limit = Math.min(100, Math.max(1, Number(rorLimit.value) || 1));

    const units = Math.max(1, Math.round(limit / risk));
    const edge = p * rr - (1 - p);
    const ruinProb = solveRuinProbability(p, rr, units) * 100;
    const s5 = streakProbability(1 - p, 100, 5) * 100;
    const s8 = streakProbability(1 - p, 100, 8) * 100;

    const probEl = document.getElementById('ror-probability');
    const edgeEl = document.getElementById('ror-edge');
    probEl.textContent = ruinProb < 0.05 ? '< 0.1%' : `${ruinProb.toFixed(1)}%`;
    edgeEl.textContent = `${edge >= 0 ? '+' : '−'}${Math.abs(edge).toFixed(2)}R`;

    setTone(probEl, ruinProb <= 5 ? 'is-positive' : ruinProb <= 20 ? 'is-warning' : 'is-negative');
    setTone(edgeEl, edge > 0 ? 'is-positive' : 'is-negative');

    document.getElementById('ror-units').textContent = `${units} ${units === 1 ? 'trade' : 'trades'}`;
    document.getElementById('ror-streak5').textContent = `${s5.toFixed(1)}%`;
    document.getElementById('ror-streak8').textContent = `${s8.toFixed(1)}%`;

    document.getElementById('ror-caption').textContent = edge <= 0
      ? 'Zero or negative expectancy makes eventual drawdown breach mathematically certain'
      : `Survival buffer: ${units} full-R losses from starting equity to ${limit}% limit`;

    const halfRiskUnits = Math.max(1, Math.round(limit / (risk * 0.5)));
    const halfRuin = solveRuinProbability(p, rr, halfRiskUnits) * 100;
    document.getElementById('ror-insight').innerHTML = edge <= 0
      ? '<strong>Risk takeaway</strong><p>Focus on raising win rate or reward-to-risk above breakeven first—lowering position size alone cannot fix a negative expectancy system.</p>'
      : `<strong>Risk takeaway</strong><p>Cutting risk per trade from ${risk.toFixed(1)}% to ${(risk * 0.5).toFixed(2)}% expands your buffer to ${halfRiskUnits} units and drops ruin risk to ${halfRuin < 0.1 ? '< 0.1%' : `${halfRuin.toFixed(1)}%`}.</p>`;
  }

  [rorWinRate, rorRr, rorRisk, rorLimit].forEach((input) => input?.addEventListener('input', updateRiskOfRuin));

  // 4. Profit factor
  let pfMode = 'totals';
  const pfGrossWin = document.getElementById('pf-gross-win');
  const pfGrossLoss = document.getElementById('pf-gross-loss');
  const pfCount = document.getElementById('pf-count');
  const pfWr = document.getElementById('pf-wr');
  const pfAvgW = document.getElementById('pf-avg-w');
  const pfAvgL = document.getElementById('pf-avg-l');
  const pfTotalsFields = document.getElementById('pf-totals-fields');
  const pfAveragesFields = document.getElementById('pf-averages-fields');

  document.querySelectorAll('[data-pf-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pfMode = btn.dataset.pfMode;
      document.querySelectorAll('[data-pf-mode]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      pfTotalsFields.hidden = pfMode !== 'totals';
      pfAveragesFields.hidden = pfMode !== 'averages';
      updateProfitFactor();
    });
  });

  function updateProfitFactor() {
    let grossWin = 0;
    let grossLoss = 0;
    if (pfMode === 'totals') {
      grossWin = Math.max(0, Number(pfGrossWin.value) || 0);
      grossLoss = Math.max(0, Number(pfGrossLoss.value) || 0);
    } else {
      const count = Math.max(1, Number(pfCount.value) || 1);
      const wr = Math.min(100, Math.max(0, Number(pfWr.value) || 0)) / 100;
      const aw = Math.max(0, Number(pfAvgW.value) || 0);
      const al = Math.max(0, Number(pfAvgL.value) || 0);
      grossWin = count * wr * aw;
      grossLoss = count * (1 - wr) * al;
    }

    const pf = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? Infinity : 0);
    const net = grossWin - grossLoss;

    const pfOut = document.getElementById('pf-value-out');
    const netOut = document.getElementById('pf-net-out');
    const bandOut = document.getElementById('pf-band-out');

    pfOut.textContent = Number.isFinite(pf) ? pf.toFixed(2) : '∞';
    netOut.textContent = fmtSignedMoney(net);

    let band = 'Unprofitable (< 1.0)';
    let tone = 'is-negative';
    if (!Number.isFinite(pf) || pf >= 2) {
      band = 'Strong (2.0+)';
      tone = 'is-positive';
    } else if (pf >= 1.5) {
      band = 'Solid (1.5–1.99)';
      tone = 'is-positive';
    } else if (pf >= 1) {
      band = 'Marginal (1.0–1.49)';
      tone = 'is-warning';
    }

    bandOut.textContent = band;
    setTone(pfOut, tone);
    setTone(netOut, net >= 0 ? 'is-positive' : 'is-negative');

    document.getElementById('pf-caption').textContent = Number.isFinite(pf)
      ? `${fmtMoney(pf)} earned for every $1.00 lost across your trades`
      : 'Zero gross losses recorded across winning trades';
  }

  [pfGrossWin, pfGrossLoss, pfCount, pfWr, pfAvgW, pfAvgL].forEach((input) => input?.addEventListener('input', updateProfitFactor));

  // 5. Position size & R:R
  let psCurrency = 'USD';
  const psContract = document.getElementById('ps-contract');
  const psBalance = document.getElementById('ps-balance');
  const psRiskPct = document.getElementById('ps-risk-pct');
  const psEntry = document.getElementById('ps-entry');
  const psStop = document.getElementById('ps-stop');
  const psTarget = document.getElementById('ps-target');

  document.querySelectorAll('[data-ps-currency]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.psCurrency === 'NGN' ? 'NGN' : 'USD';
      if (next === psCurrency) return;
      psCurrency = next;
      document.querySelectorAll('[data-ps-currency]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      document.getElementById('ps-currency-tag').textContent = psCurrency;
      if (psCurrency === 'NGN' && Number(psBalance.value) === 10000) psBalance.value = '5000000';
      if (psCurrency === 'USD' && Number(psBalance.value) === 5000000) psBalance.value = '10000';
      updatePositionSize();
    });
  });

  function updatePositionSize() {
    const contract = Math.max(1, Number(psContract.value) || 100000);
    const balance = Math.max(0, Number(psBalance.value) || 0);
    const riskPct = Math.max(0, Number(psRiskPct.value) || 0);
    const entry = Number(psEntry.value) || 0;
    const stop = Number(psStop.value) || 0;
    const target = Number(psTarget.value);

    const riskAmount = balance * (riskPct / 100);
    const stopDist = Math.abs(entry - stop);
    const units = stopDist > 0 ? riskAmount / stopDist : 0;
    const lots = units / contract;

    const lotsOut = document.getElementById('ps-lots-out');
    const riskOut = document.getElementById('ps-risk-amt');
    const unitsOut = document.getElementById('ps-units-out');
    const rrOut = document.getElementById('ps-rr-out');
    const profitOut = document.getElementById('ps-profit-out');

    riskOut.textContent = fmtMoney(riskAmount, psCurrency);

    if (stopDist <= 0 || entry <= 0 || stop <= 0) {
      lotsOut.textContent = '—';
      unitsOut.textContent = '—';
      rrOut.textContent = '—';
      profitOut.textContent = '—';
      document.getElementById('ps-caption').textContent = 'Enter distinct entry and stop-loss prices to size the position';
      return;
    }

    lotsOut.textContent = contract === 1 ? `${units.toLocaleString('en-US', { maximumFractionDigits: 2 })} units` : `${lots.toFixed(2)} lots`;
    unitsOut.textContent = Math.round(units).toLocaleString('en-US');
    document.getElementById('ps-caption').textContent = `${Math.round(units).toLocaleString('en-US')} units · risking ${fmtMoney(riskAmount, psCurrency)} across ${stopDist.toPrecision(4)} price distance`;

    if (Number.isFinite(target) && target > 0) {
      const rewardDist = Math.abs(target - entry);
      const rr = rewardDist / stopDist;
      const profit = riskAmount * rr;
      rrOut.textContent = `${rr.toFixed(2)} : 1`;
      profitOut.textContent = fmtSignedMoney(profit, psCurrency);
      setTone(rrOut, rr >= 1.5 ? 'is-positive' : 'is-warning');
      setTone(profitOut, 'is-positive');
    } else {
      rrOut.textContent = 'Optional';
      profitOut.textContent = '—';
      setTone(rrOut, '');
      setTone(profitOut, '');
    }
  }

  [psContract, psBalance, psRiskPct, psEntry, psStop, psTarget].forEach((input) => input?.addEventListener('input', updatePositionSize));

  // Reset buttons
  const DEFAULTS = {
    expectancy: () => {
      expWinRate.value = '48';
      expAvgWin.value = '420';
      expAvgLoss.value = '180';
      expTrades.value = '100';
      updateExpectancy();
    },
    breakeven: () => {
      beRr.value = '2.0';
      beWin.value = '400';
      beLoss.value = '200';
      beActual.value = '45';
      updateBreakeven();
    },
    'risk-of-ruin': () => {
      rorWinRate.value = '48';
      rorRr.value = '1.8';
      rorRisk.value = '1.0';
      rorLimit.value = '10';
      updateRiskOfRuin();
    },
    'profit-factor': () => {
      pfGrossWin.value = '8450';
      pfGrossLoss.value = '4200';
      pfCount.value = '50';
      pfWr.value = '52';
      pfAvgW.value = '325';
      pfAvgL.value = '175';
      updateProfitFactor();
    },
    'position-size': () => {
      psContract.value = '100000';
      psBalance.value = psCurrency === 'NGN' ? '5000000' : '10000';
      psRiskPct.value = '1';
      psEntry.value = '1.1000';
      psStop.value = '1.0950';
      psTarget.value = '1.1125';
      updatePositionSize();
    },
  };

  document.querySelectorAll('[data-reset]').forEach((btn) => {
    btn.addEventListener('click', () => DEFAULTS[btn.dataset.reset]?.());
  });

  updateExpectancy();
  updateBreakeven();
  updateRiskOfRuin();
  updateProfitFactor();
  updatePositionSize();
})();
