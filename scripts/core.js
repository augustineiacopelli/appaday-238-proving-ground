/* Proving Ground (AppADay 238) engine. Pure: no DOM, no clock, no network, no storage.
   Rule zero: a decision made on day i uses prices up to the close of day i and fills at the OPEN of day i+1. */
(function (root) {
'use strict';
var KINDS = {
  always:    { side: 'entry', p: {} },
  change:    { side: 'both', p: { days: [1, 250], pct: [-90, 300] }, op: 1 },   // % change over N trading days
  average:   { side: 'both', p: { days: [2, 250] }, op: 1 },                    // close vs its N-day average
  cross:     { side: 'both', p: { fast: [2, 200], slow: [3, 250] }, op: 1 },    // fast average vs slow average
  rsi:       { side: 'both', p: { days: [2, 50], level: [1, 99] }, op: 1 },     // Wilder RSI
  offHigh:   { side: 'both', p: { days: [5, 250], pct: [0.5, 95] }, op: 1 },    // % below the highest close in N days
  months:    { side: 'both', p: {}, months: 1 },                                // calendar month of the decision day
  gain:      { side: 'exit', p: { pct: [0.5, 1000] } },                         // since the fill price
  loss:      { side: 'exit', p: { pct: [0.5, 95] } },
  trail:     { side: 'exit', p: { pct: [0.5, 95] } },                           // below the best close since buying
  held:      { side: 'exit', p: { days: [1, 1000] } }                           // trading days since the fill
};
var INT = { days: 1, fast: 1, slow: 1 };
var MAX_SYMBOLS = 5, MAX_CONDS = 4;

function num(x) { return typeof x === 'number' && isFinite(x); }
function cleanCond(c, side, errs) {
  var k = c && KINDS[c.kind], out, key;
  if (!k || !Object.prototype.hasOwnProperty.call(KINDS, c.kind)) { errs.push('Unknown rule.'); return null; }
  if (k.side !== 'both' && k.side !== side) { errs.push('The rule "' + c.kind + '" cannot be used to ' + (side === 'entry' ? 'buy' : 'sell') + '.'); return null; }
  out = { kind: c.kind };
  for (key in k.p) {
    var v = c[key];
    if (!num(v)) { errs.push('The rule "' + c.kind + '" is missing a number.'); return null; }
    if (INT[key]) v = Math.round(v);
    if (v < k.p[key][0] || v > k.p[key][1]) { errs.push('The rule "' + c.kind + '" needs ' + key + ' from ' + k.p[key][0] + ' to ' + k.p[key][1] + '.'); return null; }
    out[key] = v;
  }
  if (k.op) { if (c.op !== 'above' && c.op !== 'below') { errs.push('The rule "' + c.kind + '" needs above or below.'); return null; } out.op = c.op; }
  if (k.months) {
    var m = (Array.isArray(c.months) ? c.months : []).filter(function (x, i, a) { return Number.isInteger(x) && x >= 1 && x <= 12 && a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
    if (!m.length) { errs.push('Pick at least one month.'); return null; }
    out.months = m;
  }
  if (c.kind === 'cross' && out.fast >= out.slow) { errs.push('The fast average must be shorter than the slow one.'); return null; }
  return out;
}
function cleanStrategy(raw) {
  var errs = [], s = raw || {}, out = { v: 1 };
  out.name = String(s.name || 'My idea').slice(0, 60);
  out.symbols = (Array.isArray(s.symbols) ? s.symbols : []).map(function (x) { return String(x).trim().toUpperCase(); })
    .filter(function (x, i, a) { return /^[A-Z][A-Z0-9.\-]{0,9}$/.test(x) && a.indexOf(x) === i; });
  if (!out.symbols.length) errs.push('Add at least one stock or fund symbol.');
  if (out.symbols.length > MAX_SYMBOLS) errs.push('Use at most ' + MAX_SYMBOLS + ' symbols.');
  ['entry', 'exit'].forEach(function (side) {
    var g = s[side] || {}, list = Array.isArray(g.rules) ? g.rules : [];
    if (list.length > MAX_CONDS) errs.push('Use at most ' + MAX_CONDS + ' rules to ' + (side === 'entry' ? 'buy' : 'sell') + '.');
    out[side] = { match: g.match === 'any' || g.match === 'all' ? g.match : (side === 'entry' ? 'all' : 'any'),
      rules: list.slice(0, MAX_CONDS).map(function (c) { return cleanCond(c, side, errs); }).filter(Boolean) };
  });
  if (!out.entry.rules.length) errs.push('Add a rule for when to buy.');
  return { ok: !errs.length, strategy: out, errors: errs };
}
function strategyKey(s) { return JSON.stringify([s.symbols.slice().sort(), s.entry, s.exit]); } // name is not part of it

/* ---------- plain English ---------- */
var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function condText(c) {
  var d = c.days + (c.days === 1 ? ' trading day' : ' trading days');
  switch (c.kind) {
    case 'always': return 'right away';
    case 'change': return 'its price change over ' + d + ' is ' + (c.op === 'above' ? '+' : '') + c.pct + '% or ' + (c.op === 'above' ? 'more' : 'lower');
    case 'average': return 'it closes ' + c.op + ' its ' + c.days + '-day average';
    case 'cross': return 'its ' + c.fast + '-day average is ' + c.op + ' its ' + c.slow + '-day average';
    case 'rsi': return 'its ' + c.days + '-day RSI is ' + c.op + ' ' + c.level;
    case 'offHigh': return 'it is ' + (c.op === 'above' ? 'more' : 'less') + ' than ' + c.pct + '% below its ' + c.days + '-day high';
    case 'months': return 'the month is ' + c.months.map(function (m) { return MON[m - 1]; }).join(', ');
    case 'gain': return 'it is up ' + c.pct + '% or more since buying';
    case 'loss': return 'it is down ' + c.pct + '% or more since buying';
    case 'trail': return 'it falls ' + c.pct + '% from its best close since buying';
    case 'held': return 'it has been held ' + d;
  }
  return '';
}
function describe(s) {
  function j(g) { return g.rules.map(condText).join(g.match === 'all' ? ' and ' : ' or '); }
  return { buy: 'Buy ' + s.symbols.join(', ') + (s.entry.rules[0].kind === 'always' ? ' ' : ' when ') + j(s.entry) + '.',
    sell: s.exit.rules.length ? 'Sell when ' + j(s.exit) + '.' : 'Never sell.' };
}

/* ---------- prices ---------- */
function cleanBars(rows) { // [{d,o,h,l,c}] any order -> column arrays, oldest first, bad rows dropped
  var seen = {}, out = { d: [], o: [], c: [] }, dropped = 0;
  rows.filter(function (r) {
    var ok = r && /^\d{4}-\d\d-\d\d$/.test(r.d) && num(r.o) && num(r.c) && r.o > 0 && r.c > 0 && !seen[r.d];
    if (ok) seen[r.d] = 1; else dropped++;
    return ok;
  }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }).forEach(function (r) { out.d.push(r.d); out.o.push(r.o); out.c.push(r.c); });
  out.dropped = dropped;
  return out;
}
function jumps(bars, pct) { // overnight or one-day moves so big they may be unadjusted splits
  var r = [], i, x;
  for (i = 1; i < bars.d.length; i++) { x = bars.c[i] / bars.c[i - 1] - 1; if (Math.abs(x) > pct / 100) r.push({ d: bars.d[i], pct: x * 100 }); }
  return r;
}
function align(map, symbols) { // only dates every symbol has
  var count = {}, dates, out = { d: [], s: {} };
  symbols.forEach(function (s) { map[s].d.forEach(function (d) { count[d] = (count[d] || 0) + 1; }); });
  dates = Object.keys(count).filter(function (d) { return count[d] === symbols.length; }).sort();
  out.d = dates;
  symbols.forEach(function (s) {
    var ix = {}, b = map[s], o = [], c = [];
    b.d.forEach(function (d, i) { ix[d] = i; });
    dates.forEach(function (d) { o.push(b.o[ix[d]]); c.push(b.c[ix[d]]); });
    out.s[s] = { o: o, c: c };
  });
  return out;
}

/* ---------- indicators: null until there is enough history ---------- */
function sma(c, n) { var r = [], t = 0, i; for (i = 0; i < c.length; i++) { t += c[i]; if (i >= n) t -= c[i - n]; r.push(i >= n - 1 ? t / n : null); } return r; }
function change(c, n) { return c.map(function (x, i) { return i >= n ? (x / c[i - n] - 1) * 100 : null; }); }
function offHigh(c, n) { return c.map(function (x, i) { if (i < n - 1) return null; var h = 0, k; for (k = i - n + 1; k <= i; k++) if (c[k] > h) h = c[k]; return (1 - x / h) * 100; }); }
function rsi(c, n) {
  var r = [], g = 0, l = 0, i, x;
  for (i = 0; i < c.length; i++) {
    if (i === 0) { r.push(null); continue; }
    x = c[i] - c[i - 1];
    if (i <= n) { g += Math.max(x, 0) / n; l += Math.max(-x, 0) / n; }
    else { g = (g * (n - 1) + Math.max(x, 0)) / n; l = (l * (n - 1) + Math.max(-x, 0)) / n; }
    r.push(i < n ? null : (g + l === 0 ? 50 : 100 * g / (g + l)));
  }
  return r;
}
function warmup(s) { // first index where every rule can be read
  var w = 0;
  s.entry.rules.concat(s.exit.rules).forEach(function (c) {
    var n = c.kind === 'change' || c.kind === 'rsi' ? c.days : c.kind === 'average' || c.kind === 'offHigh' ? c.days - 1 : c.kind === 'cross' ? c.slow - 1 : 0;
    if (n > w) w = n;
  });
  return w;
}
var POS = { gain: 1, loss: 1, trail: 1, held: 1 };
function prep(rule, c, dates) { // -> function(i, pos) true/false
  var a, b;
  function cmp(x, y) { return x !== null && y !== null && (rule.op === 'above' ? x > y : x < y); }
  switch (rule.kind) {
    case 'always': return function () { return true; };
    case 'change': a = change(c, rule.days); return function (i) { return a[i] !== null && (rule.op === 'above' ? a[i] >= rule.pct - 1e-9 : a[i] <= rule.pct + 1e-9); };
    case 'average': a = sma(c, rule.days); return function (i) { return cmp(c[i], a[i]); };
    case 'cross': a = sma(c, rule.fast); b = sma(c, rule.slow); return function (i) { return cmp(a[i], b[i]); };
    case 'rsi': a = rsi(c, rule.days); return function (i) { return cmp(a[i], rule.level); };
    case 'offHigh': a = offHigh(c, rule.days); return function (i) { return cmp(a[i], rule.pct); };
    case 'months': return function (i) { return rule.months.indexOf(+dates[i].slice(5, 7)) >= 0; };
    case 'gain': return function (i, p) { return (c[i] / p.price - 1) * 100 >= rule.pct - 1e-9; };
    case 'loss': return function (i, p) { return (1 - c[i] / p.price) * 100 >= rule.pct - 1e-9; };
    case 'trail': return function (i, p) { return (1 - c[i] / p.best) * 100 >= rule.pct - 1e-9; };
    case 'held': return function (i, p) { return i - p.at + 1 >= rule.days; };
  }
}

/* ---------- the test ----------
   data: align() output. from/to: inclusive indexes. The first decision is at the close of `from`, so the first fill is at the open of from+1.
   Returns equity by day, closed trades, open positions, the plan for the next open (intents), and weights for the luck check. */
function simulate(s, data, opt) {
  var n = s.symbols.length, from = opt.from, to = opt.to, cost = (opt.costPct === undefined ? 0.05 : opt.costPct) / 100;
  var start = opt.cash || 10000, cash = start, pos = {}, pend = [], equity = [], trades = [], W = {}, inDays = 0, paid = 0, i;
  var R = {};
  s.symbols.forEach(function (x) {
    var c = data.s[x].c;
    R[x] = { entry: s.entry.rules.map(function (r) { return prep(r, c, data.d); }),
      exit: s.exit.rules.map(function (r) { return { f: prep(r, c, data.d), pos: !!POS[r.kind] }; }) };
    W[x] = [];
  });
  function value(i, k) { var v = cash; Object.keys(pos).forEach(function (x) { v += pos[x].shares * data.s[x][k][i]; }); return v; }
  function hit(g, list) { return list.length > 0 && (g.match === 'all' ? list.every(Boolean) : list.some(Boolean)); }
  for (i = from; i <= to; i++) {
    var eq;
    pend.filter(function (o) { return o.side === 'sell'; }).forEach(function (o) {
      var p = pos[o.symbol], gross = p.shares * data.s[o.symbol].o[i], px = data.s[o.symbol].o[i] * (1 - cost);
      cash += p.shares * px; paid += gross * cost;
      trades.push({ symbol: o.symbol, buy: data.d[p.at], sell: data.d[i], inPrice: p.price, outPrice: px, pct: (px / p.price - 1) * 100, money: p.shares * (px - p.price), days: i - p.at, why: o.why });
      delete pos[o.symbol];
    });
    eq = value(i, 'o');
    pend.filter(function (o) { return o.side === 'buy'; }).forEach(function (o) {
      var px = data.s[o.symbol].o[i] * (1 + cost), spend = Math.min(eq / n, cash);
      if (spend < 0.01) return;
      cash -= spend; paid += spend - spend / (1 + cost);
      pos[o.symbol] = { shares: spend / px, price: px, at: i, best: data.s[o.symbol].c[i] };
    });
    eq = value(i, 'o');
    s.symbols.forEach(function (x) { W[x].push(pos[x] ? pos[x].shares * data.s[x].o[i] / eq : 0); });
    if (Object.keys(pos).length) inDays++;
    equity.push(value(i, 'c'));
    pend = [];
    s.symbols.forEach(function (x) {
      var p = pos[x], r = R[x], ex;
      if (p) {
        p.best = Math.max(p.best, data.s[x].c[i]);
        ex = r.exit.map(function (e) { return e.f(i, p); });
        if (hit(s.exit, ex)) pend.push({ symbol: x, side: 'sell', why: ex.indexOf(true) });
      } else if (hit(s.entry, r.entry.map(function (f) { return f(i); }))) {
        // Do not buy what the sell rules would sell at once: count only the sell rules that can be read without a position.
        ex = r.exit.map(function (e) { return e.pos ? false : e.f(i); });
        if (!hit(s.exit, ex)) pend.push({ symbol: x, side: 'buy', fraction: 1 / n });
      }
    });
  }
  return { from: from, to: to, start: start, dates: data.d.slice(from, to + 1), equity: equity, trades: trades,
    open: Object.keys(pos).map(function (x) { return { symbol: x, buy: data.d[pos[x].at], price: pos[x].price, shares: pos[x].shares, pct: (data.s[x].c[to] / pos[x].price - 1) * 100 }; }),
    intents: pend, decidedOn: data.d[to], weights: W, inMarket: equity.length > 1 ? inDays / (equity.length - 1) : 0, costs: paid };
}
function hold(symbols, data, opt) { return simulate({ symbols: symbols, entry: { match: 'all', rules: [{ kind: 'always' }] }, exit: { match: 'any', rules: [] } }, data, opt); }

function years(a, b) { return (Date.parse(b) - Date.parse(a)) / 31557600000; }
function metrics(r) {
  var e = r.equity, i, peak = r.start, dd = 0, ddAt = null, under = 0, longest = 0, rets = [], m, sd, y, wins;
  for (i = 0; i < e.length; i++) {
    if (e[i] >= peak) { peak = e[i]; under = 0; } else { under++; if (under > longest) longest = under; }
    if (1 - e[i] / peak > dd) { dd = 1 - e[i] / peak; ddAt = r.dates[i]; }
    if (i) rets.push(e[i] / e[i - 1] - 1);
  }
  m = rets.reduce(function (a, b) { return a + b; }, 0) / (rets.length || 1);
  sd = Math.sqrt(rets.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / Math.max(1, rets.length - 1));
  y = years(r.dates[0], r.dates[r.dates.length - 1]);
  wins = r.trades.filter(function (t) { return t.pct > 0; }).length;
  return { end: e[e.length - 1], total: (e[e.length - 1] / r.start - 1) * 100, yearly: y >= 1 ? (Math.pow(e[e.length - 1] / r.start, 1 / y) - 1) * 100 : null, years: y,
    worstDrop: dd * 100, worstDropOn: ddAt, longestUnder: longest, bumpiness: sd * Math.sqrt(252) * 100, sharpe: sd > 0 ? m / sd * Math.sqrt(252) : null,
    trades: r.trades.length, winRate: r.trades.length ? wins / r.trades.length * 100 : null, avgTrade: r.trades.length ? r.trades.reduce(function (a, t) { return a + t.pct; }, 0) / r.trades.length : null, inMarket: r.inMarket * 100, costs: r.costs };
}

/* ---------- luck check ----------
   edge: yearly growth from WHEN it was invested, in log percent points: its own growth less what holding its average amount every day would have earned.
   shuffled(): the same market with its days in a random order, so any real pattern is gone. Every symbol moves by the same order, so they still rise and fall together.
   luck(): run the very same rules on many shuffled markets. p = share that did at least as well.
   Only shuffles with at least minTrades count, because requiring 10 trades of the real run and not of the shuffles flatters rules like "sell after a 10% gain"
   (on patternless prices, 22% of those passed a 10% bar before this was matched).
   tries: how many different versions were tested, this one included. Versions resemble each other, so pTries leans strict. */
function edge(r, data) {
  var sy = Object.keys(r.weights), T = r.equity.length - 2, g = 0, h = 0, i, x, avg, d, e;
  if (T < 20) return null;
  avg = sy.map(function (s) { var t = 0, k; for (k = 1; k <= T; k++) t += r.weights[s][k]; return t / T; });
  for (i = 0; i < T; i++) {
    x = r.from + 1 + i; d = e = 0;
    sy.forEach(function (s, j) { var q = data.s[s].o[x + 1] / data.s[s].o[x] - 1; d += r.weights[s][1 + i] * q; e += avg[j] * q; });
    g += Math.log(1 + d); h += Math.log(1 + e);
  }
  return (g - h) / T * 252 * 100;
}
function shuffled(data, to, rand) {
  var n = to + 1, ord = [], i, j, t, out = { d: data.d.slice(0, n), s: {} };
  for (i = 1; i < n; i++) ord.push(i);
  for (i = ord.length - 1; i > 0; i--) { j = Math.floor(rand() * (i + 1)); t = ord[i]; ord[i] = ord[j]; ord[j] = t; }
  Object.keys(data.s).forEach(function (s) {
    var b = data.s[s], o = [b.o[0]], c = [b.c[0]], k, q;
    for (k = 0; k < ord.length; k++) { q = ord[k]; o.push(c[k] * b.o[q] / b.c[q - 1]); c.push(c[k] * b.c[q] / b.c[q - 1]); }
    out.s[s] = { o: o, c: c };
  });
  return out;
}
function luckStart(s, data, opt, real, seed, minTrades) { // stepwise, so a page can run a few at a time and stay responsive
  var st = { runs: 0, used: 0, asGood: 0 }, rand = rng(seed || 238), target = edge(real, data), min = minTrades === undefined ? 10 : minTrades;
  st.step = function (count) {
    var k, d, r, e;
    for (k = 0; k < count; k++) {
      d = shuffled(data, opt.to, rand); r = simulate(s, d, opt); st.runs++;
      if (r.trades.length < min) continue;
      e = edge(r, d); st.used++; if (e >= target - 1e-9) st.asGood++;
    }
    return st;
  };
  st.result = function (tries) { // null when too few shuffles could be compared
    if (target === null || st.used < 100) return null;
    var p = (st.asGood + 1) / (st.used + 1);
    return { p: p, pTries: 1 - Math.pow(1 - p, Math.max(1, tries || 1)), edge: target, used: st.used, asGood: st.asGood, runs: st.runs };
  };
  return st;
}
function luck(s, data, opt, real, tries, seed) { return luckStart(s, data, opt, real, seed).step(500).result(tries); }

/* ---------- nudge check: does it survive slightly different numbers? ---------- */
function nudges(s) {
  var out = [];
  ['entry', 'exit'].forEach(function (side) {
    s[side].rules.forEach(function (c, i) {
      Object.keys(KINDS[c.kind].p).forEach(function (key) {
        [0.8, 1.2].forEach(function (f) {
          var t = JSON.parse(JSON.stringify(s)), v = c[key] * f, q;
          if (INT[key]) { v = Math.round(v); if (v === c[key]) v += f < 1 ? -1 : 1; } else v = Math.round(v * 100) / 100;
          t[side].rules[i][key] = v;
          q = cleanStrategy(t);
          if (q.ok && v !== c[key]) out.push({ side: side, rule: i, key: key, value: v, strategy: q.strategy });
        });
      });
    });
  });
  return out;
}
function sturdy(s, data, opt) {
  var base = edge(simulate(s, data, opt), data), list = nudges(s).filter(function (x) { return warmup(x.strategy) <= opt.from; }), kept = 0;
  if (base === null) return null;
  list.forEach(function (x) { x.edge = edge(simulate(x.strategy, data, opt), data); x.kept = base > 0 && x.edge >= base / 2; if (x.kept) kept++; });
  return { edge: base, tested: list.length, kept: kept, share: list.length ? kept / list.length : null, list: list };
}

/* ---------- the split and the verdict ---------- */
function split(s, data, share, cutDate) { // cutDate: pass the saved date so new prices never move the line
  // practice part and sealed part. Both start after the same warm-up; the sealed part may look back for its averages.
  // `first` keeps the line in one place while numbers change: 250 is the longest look-back any rule allows.
  var w = Math.max(warmup(s), Math.min(250, Math.floor(data.d.length / 5))), last = data.d.length - 1, cut = w + Math.floor((last - w) * (1 - (share || 0.3))), k;
  if (cutDate) { for (k = last; k > 0 && data.d[k] > cutDate; k--); cut = Math.max(w, k); }
  return { practice: { from: w, to: cut }, sealed: { from: cut, to: last }, ok: last - w >= 500 };
}
function verdict(x) { // x: {trades, luck, sturdy, sealed: null | the edge on the sealed part}
  if (x.trades < 10 || !x.luck) return 'too-few';
  if (x.luck.pTries > 0.1) return 'luck';
  if (x.sturdy && x.sturdy.share !== null && x.sturdy.share < 0.7) return 'fragile';
  if (x.sealed === null || x.sealed === undefined) return 'unseal';
  return x.sealed >= x.luck.edge / 2 ? 'held-up' : 'faded';
}

/* ---------- forward test ---------- */
function rng(seed) { return function () { seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function fan(equity, days, seed, paths) { // what the past test would lead you to expect: 20-day blocks of its own days, reshuffled
  var r = [], i, k, P = paths || 1000, rand = rng(seed || 238), at = [], out = { lo: [1], mid: [1], hi: [1] }, B = 20, v;
  for (i = 1; i < equity.length; i++) r.push(equity[i] / equity[i - 1]);
  if (r.length < B * 3) return null;
  for (k = 0; k < P; k++) at.push({ v: 1, j: 0 });
  for (i = 0; i < days; i++) {
    for (k = 0; k < P; k++) { if (i % B === 0) at[k].j = Math.floor(rand() * (r.length - B + 1)); at[k].v *= r[at[k].j++]; }
    v = at.map(function (a) { return a.v; }).sort(function (a, b) { return a - b; });
    out.lo.push(v[Math.floor(P * 0.1)]); out.mid.push(v[Math.floor(P * 0.5)]); out.hi.push(v[Math.floor(P * 0.9)]);
  }
  return out;
}
function forward(s, data, lockDate, opt) { // replays the locked rules on days after the lock. Same engine, same fills, so nothing is missed while the app is closed.
  var i = data.d.length - 1, r, h, f, n, g;
  while (i >= 0 && data.d[i] > lockDate) i--;
  if (i < warmup(s)) return null;
  r = simulate(s, data, { from: i, to: data.d.length - 1, cash: opt.cash, costPct: opt.costPct });
  h = hold(s.symbols, data, { from: i, to: data.d.length - 1, cash: opt.cash, costPct: opt.costPct });
  n = r.equity.length - 1; f = n > 0 ? fan(opt.pastEquity, n, opt.seed) : null; g = r.equity[n] / r.start;
  return { run: r, hold: h, days: n, fan: f, status: n < 60 || !f ? 'early' : g < f.lo[n] ? 'below' : g > f.hi[n] ? 'above' : 'inside' };
}

/* ---------- made-up sample prices ---------- */
function samplePrices() { // 2,600 weekdays ending 2026-12-31. Not real companies, not real prices.
  var N = 2600, d = [], t = Date.parse('2026-12-31'), out = {}, kinds = { SAMPLEA: 11, SAMPLEB: 22, SAMPLEC: 33 };
  while (d.length < N) { var g = new Date(t).getUTCDay(); if (g && g < 6) d.unshift(new Date(t).toISOString().slice(0, 10)); t -= 864e5; }
  Object.keys(kinds).forEach(function (s) {
    var R = rng(kinds[s]), rows = [], trend = Math.log(50), gap = 0, vol = 0.01, p = 50, i;
    function z() { return Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R()); }
    for (i = 0; i < N; i++) {
      var o = p * Math.exp(0.002 * z()), e = z();
      vol = Math.sqrt(0.000004 + 0.9 * vol * vol + 0.06 * Math.min(9, e * e) * vol * vol);
      if (s === 'SAMPLEA') { trend += 0.0003 + vol * e; p = Math.exp(trend); }                                   // steady grower, no pattern
      if (s === 'SAMPLEB') { trend += 0.0002 + 0.003 * z(); gap = 0.94 * gap + 0.014 * e; p = Math.exp(trend + gap); } // swings that really do snap back
      if (s === 'SAMPLEC') { trend += (i > 1300 && i < 1420 ? -0.006 : 0.0005) + 1.3 * vol * e; p = Math.exp(trend); } // one long crash, no pattern
      rows.push({ d: d[i], o: o, c: p });
    }
    out[s] = cleanBars(rows);
  });
  return out;
}

var api = { KINDS: KINDS, MAX_SYMBOLS: MAX_SYMBOLS, MAX_CONDS: MAX_CONDS, cleanStrategy: cleanStrategy, strategyKey: strategyKey, condText: condText, describe: describe, cleanBars: cleanBars, jumps: jumps, align: align,
  sma: sma, change: change, offHigh: offHigh, rsi: rsi, warmup: warmup, simulate: simulate, hold: hold, metrics: metrics, edge: edge, shuffled: shuffled, luckStart: luckStart, luck: luck, nudges: nudges, sturdy: sturdy, split: split, verdict: verdict, fan: fan, forward: forward, samplePrices: samplePrices, rng: rng };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ProvingGroundCore = api;
})(typeof window !== 'undefined' ? window : this);
