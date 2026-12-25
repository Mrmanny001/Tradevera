(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TVVoiceNormalizer = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const PAIR_RULES = [
    [/(?<![a-z0-9])(?:e\.?\s*u\.?\s*r\.?\s*u\.?\s*s\.?\s*d\.?|eur\s*\/\s*usd|eur\s+usd|euro\s*\/\s*usd|euro\s+usd|euro\s+dollar|eurousd)(?![a-z0-9])/gi, 'EURUSD'],
    [/(?<![a-z0-9])(?:g\.?\s*b\.?\s*p\.?\s*u\.?\s*s\.?\s*d\.?|gbp\s*\/\s*usd|gbp\s+usd|pound\s+dollar)(?![a-z0-9])/gi, 'GBPUSD'],
    [/(?<![a-z0-9])(?:u\.?\s*s\.?\s*d\.?\s*j\.?\s*p\.?\s*y\.?|usd\s*\/\s*jpy|usd\s+jpy|dollar\s+yen)(?![a-z0-9])/gi, 'USDJPY'],
    [/(?<![a-z0-9])(?:x\.?\s*a\.?\s*u\.?\s*u\.?\s*s\.?\s*d\.?|xau\s*\/\s*usd|xau\s+usd|xauusd|spot\s+gold)(?![a-z0-9])/gi, 'XAUUSD'],
    [/(?<![a-z0-9])(?:x\.?\s*a\.?\s*g\.?\s*u\.?\s*s\.?\s*d\.?|xag\s*\/\s*usd|xag\s+usd|xagusd|spot\s+silver)(?![a-z0-9])/gi, 'XAGUSD'],
    [/(?<![a-z0-9])(?:u\.?\s*s\.?\s*d\.?\s*c\.?\s*a\.?\s*d\.?|usd\s*\/\s*cad|usd\s+cad|dollar\s+cad)(?![a-z0-9])/gi, 'USDCAD'],
    [/(?<![a-z0-9])(?:a\.?\s*u\.?\s*d\.?\s*u\.?\s*s\.?\s*d\.?|aud\s*\/\s*usd|aud\s+usd|aussie\s+dollar)(?![a-z0-9])/gi, 'AUDUSD'],
    [/(?<![a-z0-9])(?:n\.?\s*z\.?\s*d\.?\s*u\.?\s*s\.?\s*d\.?|nzd\s*\/\s*usd|nzd\s+usd|kiwi\s+dollar)(?![a-z0-9])/gi, 'NZDUSD'],
    [/(?<![a-z0-9])(?:u\.?\s*s\.?\s*d\.?\s*c\.?\s*h\.?\s*f\.?|usd\s*\/\s*chf|usd\s+chf|dollar\s+swiss)(?![a-z0-9])/gi, 'USDCHF'],
    [/(?<![a-z0-9])(?:e\.?\s*u\.?\s*r\.?\s*j\.?\s*p\.?\s*y\.?|eur\s*\/\s*jpy|eur\s+jpy)(?![a-z0-9])/gi, 'EURJPY'],
    [/(?<![a-z0-9])(?:g\.?\s*b\.?\s*p\.?\s*j\.?\s*p\.?\s*y\.?|gbp\s*\/\s*jpy|gbp\s+jpy)(?![a-z0-9])/gi, 'GBPJPY'],
    [/(?<![a-z0-9])(?:e\.?\s*u\.?\s*r\.?\s*g\.?\s*b\.?\s*p\.?|eur\s*\/\s*gbp|eur\s+gbp)(?![a-z0-9])/gi, 'EURGBP'],
    [/(?<![a-z0-9])(?:n\.?\s*a\.?\s*s\.?\s*100|nas\s+100|nasdaq\s+100)(?![a-z0-9])/gi, 'NAS100'],
    [/(?<![a-z0-9])(?:u\.?\s*s\.?\s*30|us\s+30|dow\s+30)(?![a-z0-9])/gi, 'US30'],
    [/(?<![a-z0-9])(?:s\.?\s*p\.?\s*x\.?\s*500|spx\s+500|u\.?\s*s\.?\s*500|us\s+500|s\s*(?:and|&)\s*p\s*500)(?![a-z0-9])/gi, 'US500'],
    [/(?<![a-z0-9])(?:g\.?\s*e\.?\s*r\.?\s*40|ger\s+40|dax\s+40)(?![a-z0-9])/gi, 'GER40'],
    [/(?<![a-z0-9])(?:b\.?\s*t\.?\s*c\.?\s*u\.?\s*s\.?\s*d\.?(?:\s*t\.?)?|btc\s*\/\s*usd(?:t)?|btc\s+usd(?:t)?|bitcoin\s+usd)(?![a-z0-9])/gi, 'BTCUSD'],
    [/(?<![a-z0-9])(?:e\.?\s*t\.?\s*h\.?\s*u\.?\s*s\.?\s*d\.?(?:\s*t\.?)?|eth\s*\/\s*usd(?:t)?|eth\s+usd(?:t)?|ethereum\s+usd)(?![a-z0-9])/gi, 'ETHUSD'],
    [/(?<![a-z0-9])(?:s\.?\s*o\.?\s*l\.?\s*u\.?\s*s\.?\s*d\.?(?:\s*t\.?)?|sol\s*\/\s*usd(?:t)?|sol\s+usd(?:t)?)(?![a-z0-9])/gi, 'SOLUSD'],
  ];

  const TERM_RULES = [
    [/(?<![a-z0-9])(?:b\.\s*o\.\s*s\.?|b\.o\.s\.?|break\s+of\s+structure)(?![a-z0-9])/gi, 'BOS'],
    [/(?<![a-z0-9])(?:c\.?\s*h\.?\s*o\.?\s*c\.?\s*h\.?|choch|change\s+of\s+character)(?![a-z0-9])/gi, 'CHoCH'],
    [/(?<![a-z0-9])(bullish|bearish|internal|external)\s+(?:chalk|chock)(?![a-z0-9])/gi, '$1 CHoCH'],
    [/(?<![a-z0-9])(?:f\.\s*v\.\s*g\.?|f\.v\.g\.?|fair\s+value\s+gap)(?![a-z0-9])/gi, 'FVG'],
    [/(?<![a-z0-9])(?:o\.\s*b\.|o\.b)(?![a-z0-9])/gi, 'OB'],
    [/(?<![a-z0-9])(?:s\.\s*m\.\s*t\.?|s\.m\.t\.?)(?![a-z0-9])/gi, 'SMT'],
    [/(?<![a-z0-9])(?:s\.\s*l\.|s\.l)(?![a-z0-9])/gi, 'SL'],
    [/(?<![a-z0-9])(?:t\.\s*p\.|t\.p)(?![a-z0-9])/gi, 'TP'],
    [/(?<![a-z0-9])(?:r\s*(?:to|:)\s*r|risk[\s-]+to[\s-]+reward)(?![a-z0-9])/gi, 'R:R'],
    [/(?<![a-z0-9])break[\s-]+even(?![a-z0-9])/gi, 'breakeven'],
  ];

  function normalizeTradingTranscript(raw) {
    let out = String(raw || '').replace(/\r\n?/g, '\n');
    if (!out.trim()) return '';

    for (let i = 0; i < PAIR_RULES.length; i += 1) {
      out = out.replace(PAIR_RULES[i][0], PAIR_RULES[i][1]);
    }
    for (let i = 0; i < TERM_RULES.length; i += 1) {
      out = out.replace(TERM_RULES[i][0], TERM_RULES[i][1]);
    }

    // Normalize spoken R-multiples like "2.5 r" or "+3 r" -> "2.5R", "+3R"
    out = out.replace(/(^|[\s(])([+-]?\d+(?:\.\d+)?)\s*r\b(?![a-z0-9])/gi, '$1$2R');

    // Clean whitespace & spacing before punctuation
    out = out
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\s+([,.;!?])/g, '$1')
      .replace(/^\s+|\s+$/g, '');

    if (/^[a-z]/.test(out)) {
      out = out.charAt(0).toUpperCase() + out.slice(1);
    }

    return out;
  }

  function joinNotesAndTranscript(existingNotes, transcript, mode = 'append') {
    const cleanTranscript = String(transcript || '').trim();
    const cleanExisting = String(existingNotes || '').trim();
    if (!cleanTranscript) return String(existingNotes || '');
    if (mode === 'replace' || !cleanExisting) return cleanTranscript;
    if (cleanExisting.endsWith(cleanTranscript)) return cleanExisting;
    const separator = /\n$/.test(existingNotes || '') ? '' : '\n\n';
    return `${cleanExisting}${separator}${cleanTranscript}`;
  }

  return {
    normalizeTradingTranscript,
    joinNotesAndTranscript,
  };
}));
