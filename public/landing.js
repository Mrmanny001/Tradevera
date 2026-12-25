(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Sticky Header Elevation
  const header = document.querySelector('.site-header');
  const syncHeader = () => {
    header?.classList.toggle('is-scrolled', window.scrollY > 12);
  };
  syncHeader();
  window.addEventListener('scroll', syncHeader, { passive: true });

  // 2. Smooth 3D Hero App Window Perspective Settle
  const heroWindow = document.getElementById('hero-app-window');
  if (heroWindow && !reducedMotion) {
    const updateTilt = () => {
      const rect = heroWindow.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (window.innerHeight * 0.85 - rect.top) / 340));
      const tilt = (1 - progress) * 3.2;
      const scale = 0.985 + progress * 0.015;
      heroWindow.style.setProperty('--hero-tilt', `${tilt.toFixed(2)}deg`);
      heroWindow.style.setProperty('--hero-scale', scale.toFixed(4));
    };
    updateTilt();
    window.addEventListener('scroll', updateTilt, { passive: true });
  }

  // 3. Cursor-Responsive Spotlight Glow on App Window & Bento Cards
  document.querySelectorAll('.tv-app-window, .lp-bento-card').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 100;
      const y = ((event.clientY - rect.top) / rect.height) * 100;
      card.style.setProperty('--mx', `${x.toFixed(1)}%`);
      card.style.setProperty('--my', `${y.toFixed(1)}%`);
    });
  });

  // 4. Interactive Hero Equity Curve (Daily / Weekly / Overall + USD / R + Crosshair Scrub)
  const HERO_CURVES = {
    overall: {
      subtitle: 'Realized equity across your closed trades',
      pointsUsd: [
        { label: 'Nov 01', usd: 0, r: 0 },
        { label: 'Nov 04', usd: 620, r: 2.1 },
        { label: 'Nov 06', usd: 480, r: 1.5 },
        { label: 'Nov 08', usd: 1490, r: 4.8 },
        { label: 'Nov 10', usd: 1018, r: 3.2 },
        { label: 'Nov 11', usd: 1636, r: 5.5 },
        { label: 'Nov 12', usd: 3777, r: 11.4 },
        { label: 'Nov 14', usd: 4820.5, r: 14.85 },
      ],
      winRate: '62.5%',
      expectancy: '+0.46R',
    },
    weekly: {
      subtitle: 'Selected week · Nov 10 – Nov 14, 2026',
      pointsUsd: [
        { label: 'Mon 10', usd: -471.4, r: -1.6 },
        { label: 'Tue 11', usd: 146.8, r: 0.7 },
        { label: 'Wed 12', usd: 2288.2, r: 6.6 },
        { label: 'Thu 13', usd: 3178.2, r: 9.2 },
        { label: 'Fri 14', usd: 4820.5, r: 14.85 },
      ],
      winRate: '66.7%',
      expectancy: '+0.62R',
    },
    daily: {
      subtitle: 'Session curve · Nov 12, 2026 (5 trades)',
      pointsUsd: [
        { label: '08:00', usd: -2.92, r: -0.05 },
        { label: '13:46', usd: 338.47, r: 1.45 },
        { label: '13:51', usd: 1968.49, r: 5.2 },
        { label: '14:37', usd: 1922.99, r: 4.8 },
        { label: '15:15', usd: 2141.39, r: 5.85 },
      ],
      winRate: '60.0%',
      expectancy: '+1.17R',
    },
  };

  let heroPeriod = 'overall';
  let heroUnit = 'usd';

  const heroPath = document.getElementById('hero-eq-line');
  const heroArea = document.getElementById('hero-eq-area');
  const heroSvg = document.getElementById('hero-eq-svg');
  const heroCross = document.getElementById('hero-eq-crosshair');
  const heroDot = document.getElementById('hero-eq-dot');
  const heroTooltip = document.getElementById('hero-eq-tooltip');
  const heroSubtitle = document.getElementById('hero-eq-subtitle');

  function formatHeroVal(val, unit) {
    if (unit === 'r') return `${val >= 0 ? '+' : '−'}${Math.abs(val).toFixed(2)}R`;
    return `${val >= 0 ? '+' : '−'}$${Math.abs(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  let mappedPoints = [];

  function renderHeroChart() {
    const spec = HERO_CURVES[heroPeriod];
    if (!spec || !heroPath || !heroArea) return;
    if (heroSubtitle) heroSubtitle.textContent = spec.subtitle;

    const pts = spec.pointsUsd;
    const vals = pts.map((p) => (heroUnit === 'r' ? p.r : p.usd));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = Math.max(0.5, (max - min) * 0.14);
    const lo = min - pad;
    const hi = max + pad;

    const W = 600;
    const H = 150;
    mappedPoints = pts.map((p, idx) => {
      const x = pts.length === 1 ? W / 2 : (idx / (pts.length - 1)) * (W - 20) + 10;
      const v = heroUnit === 'r' ? p.r : p.usd;
      const y = H - 14 - ((v - lo) / (hi - lo)) * (H - 28);
      return { x, y, label: p.label, val: v };
    });

    const lineD = mappedPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L${mappedPoints[mappedPoints.length - 1].x.toFixed(1)} ${H} L${mappedPoints[0].x.toFixed(1)} ${H} Z`;
    heroPath.setAttribute('d', lineD);
    heroArea.setAttribute('d', areaD);

    const endPt = mappedPoints[mappedPoints.length - 1];
    const startPt = mappedPoints[0];
    document.getElementById('hero-eq-start').textContent = formatHeroVal(startPt.val, heroUnit);
    document.getElementById('hero-eq-end').textContent = formatHeroVal(endPt.val, heroUnit);
    document.getElementById('hero-eq-peak').textContent = formatHeroVal(Math.max(...vals), heroUnit);

    if (heroDot && heroCross && heroTooltip) {
      heroDot.setAttribute('cx', endPt.x.toFixed(1));
      heroDot.setAttribute('cy', endPt.y.toFixed(1));
      heroCross.setAttribute('x1', endPt.x.toFixed(1));
      heroCross.setAttribute('x2', endPt.x.toFixed(1));
      heroTooltip.textContent = `${endPt.label} · ${formatHeroVal(endPt.val, heroUnit)}`;
    }
  }

  heroSvg?.addEventListener('pointermove', (event) => {
    if (!mappedPoints.length || !heroDot || !heroCross || !heroTooltip) return;
    const rect = heroSvg.getBoundingClientRect();
    const relX = ((event.clientX - rect.left) / rect.width) * 600;
    let nearest = mappedPoints[0];
    mappedPoints.forEach((pt) => {
      if (Math.abs(pt.x - relX) < Math.abs(nearest.x - relX)) nearest = pt;
    });
    heroDot.setAttribute('cx', nearest.x.toFixed(1));
    heroDot.setAttribute('cy', nearest.y.toFixed(1));
    heroCross.setAttribute('x1', nearest.x.toFixed(1));
    heroCross.setAttribute('x2', nearest.x.toFixed(1));
    heroTooltip.textContent = `${nearest.label} · ${formatHeroVal(nearest.val, heroUnit)}`;
  });

  document.querySelectorAll('[data-hero-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      heroPeriod = btn.dataset.heroPeriod;
      document.querySelectorAll('[data-hero-period]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderHeroChart();
    });
  });

  document.querySelectorAll('[data-hero-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      heroUnit = btn.dataset.heroUnit;
      document.querySelectorAll('[data-hero-unit]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderHeroChart();
    });
  });

  renderHeroChart();

  // 5. Interactive Hero Calendar Week Selection
  const calDetailOut = document.getElementById('hero-cal-summary');
  document.querySelectorAll('[data-cal-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-cal-day]').forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      if (calDetailOut) calDetailOut.textContent = btn.dataset.calSummary;
    });
  });

  // 6. Hero Sidebar Nav Quick-Switch (Syncs to Showcase)
  document.querySelectorAll('[data-hero-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.heroNav;
      activateShowcase(target);
      document.getElementById('showcase')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    });
  });

  // 7. Bento Interactive Before / After Playbook Switch
  const pbLabel = document.getElementById('bento-pb-label');
  const pbPathBefore = document.getElementById('pb-path-before');
  const pbPathAfter = document.getElementById('pb-path-after');
  document.querySelectorAll('[data-pb-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.pbView;
      document.querySelectorAll('[data-pb-view]').forEach((b) => b.classList.toggle('is-active', b === btn));
      if (pbLabel) pbLabel.textContent = mode === 'after' ? 'After exit · +2.40R' : 'Before entry · London sweep';
      if (pbPathAfter) pbPathAfter.style.opacity = mode === 'after' ? '1' : '0.18';
      if (pbPathBefore) pbPathBefore.style.opacity = mode === 'after' ? '0.45' : '1';
    });
  });

  // 8. Bento Interactive USD ($) / NGN (₦) Prop Risk Toggle
  document.querySelectorAll('[data-bento-curr]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const isNgn = btn.dataset.bentoCurr === 'NGN';
      document.querySelectorAll('[data-bento-curr]').forEach((b) => b.classList.toggle('is-active', b === btn));
      document.getElementById('bento-risk-balance').textContent = isNgn ? '₦5,000,000' : '$50,000';
      document.getElementById('bento-risk-amt').textContent = isNgn ? '₦50,000 (1%)' : '$500 (1%)';
      document.getElementById('bento-risk-lots').textContent = isNgn ? '0.67 lots' : '1.00 lots';
    });
  });

  // 9. Interactive 5-Screen Product Showcase Tabs
  const scTabs = [...document.querySelectorAll('[data-sc-tab]')];
  const scPanels = [...document.querySelectorAll('[data-sc-panel]')];
  const scCaption = document.getElementById('sc-caption-text');
  const scRouteUrl = document.getElementById('sc-route-url');
  const SC_CAPTIONS = {
    dashboard: 'Daily P&L calendar, pair frequencies, and closed equity progression inside one overview.',
    analytics: 'Profit factor, drawdown curves, and session-by-session edge diagnostics without manual spreadsheets.',
    journal: 'Structured trade logs with Before/After visuals, strategy tags, and Voice-to-Text execution notes.',
    risk: 'Instrument-aware position sizing in USD ($) and Nigerian Naira (₦) before you open the trade.',
    brokers: 'Automated MetaTrader 5 bridge and verified history imports from major global brokers.',
  };
  const SC_ROUTES = {
    dashboard: 'tradevera.app / calendar',
    analytics: 'tradevera.app / analytics',
    journal: 'tradevera.app / journal',
    risk: 'tradevera.app / risk-calculator',
    brokers: 'tradevera.app / brokers',
  };

  function activateShowcase(id) {
    if (!SC_CAPTIONS[id]) return;
    scTabs.forEach((tab) => {
      const active = tab.dataset.scTab === id;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    scPanels.forEach((panel) => {
      const active = panel.dataset.scPanel === id;
      panel.hidden = !active;
    });
    if (scCaption) scCaption.textContent = SC_CAPTIONS[id];
    if (scRouteUrl && SC_ROUTES[id]) scRouteUrl.textContent = SC_ROUTES[id];
  }

  scTabs.forEach((tab) => {
    tab.addEventListener('click', () => activateShowcase(tab.dataset.scTab));
  });

  // Showcase Calendar Day Inspection inside Panel 1
  const scCalDays = [...document.querySelectorAll('[data-sc-cal-day]')];
  const scCalDetail = document.getElementById('sc-cal-detail');
  scCalDays.forEach((btn) => {
    btn.addEventListener('click', () => {
      scCalDays.forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      if (scCalDetail && btn.dataset.scCalInfo) {
        scCalDetail.textContent = btn.dataset.scCalInfo;
      }
    });
  });

  // Showcase Risk Calculator USD/NGN toggle inside Panel 4
  document.querySelectorAll('[data-sc-curr]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const isNgn = btn.dataset.scCurr === 'NGN';
      document.querySelectorAll('[data-sc-curr]').forEach((b) => b.classList.toggle('is-active', b === btn));
      document.getElementById('sc-risk-bal').textContent = isNgn ? '₦5,000,000.00' : '$25,000.00';
      document.getElementById('sc-risk-out').textContent = isNgn ? '₦50,000.00' : '$250.00';
      document.getElementById('sc-risk-lot').textContent = isNgn ? '0.67 lots' : '0.50 lots';
      document.getElementById('sc-risk-profit').textContent = isNgn ? '+₦150,000.00' : '+$750.00';
    });
  });

  // 10. Animated KPI Count-Up on Initial View
  if (!reducedMotion) {
    document.querySelectorAll('[data-countup]').forEach((el) => {
      const target = Number(el.dataset.countup);
      const prefix = el.dataset.prefix || '';
      const suffix = el.dataset.suffix || '';
      const decimals = Number(el.dataset.decimals || 0);
      const start = performance.now();
      const duration = 680;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const current = target * eased;
        const formatted = decimals > 0
          ? current.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
          : Math.round(current).toLocaleString('en-US');
        el.textContent = `${prefix}${formatted}${suffix}`;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
})();
