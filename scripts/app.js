(function () {
'use strict';
var H = window.ProvingGroundCore, D = window.ProvingGroundData, AI = window.ProvingGroundAI;
var KEY = 'appaday.238.v1', AKEY = 'appaday.238.alpaca';
var VERDICT = { 'too-few': 'Too few trades to tell.', 'luck': 'This could easily be luck.', 'fragile': 'It falls apart when the numbers change a little.',
  'unseal': 'Nothing wrong found yet. The sealed years are the real test.', 'faded': 'It did not hold up in the years it had not seen.',
  'held-up': 'It held up so far. Follow it forward before you believe it.' };
var STARTERS = [
  ['Buy and hold', 'all', [{ kind: 'always' }], []],
  ['Buy the dip', 'all', [{ kind: 'change', days: 5, op: 'below', pct: -3 }], [{ kind: 'change', days: 5, op: 'above', pct: 3 }]],
  ['Follow the trend (200-day)', 'all', [{ kind: 'average', days: 200, op: 'above' }], [{ kind: 'average', days: 200, op: 'below' }]],
  ['Fast over slow (50 and 200)', 'all', [{ kind: 'cross', fast: 50, slow: 200, op: 'above' }], [{ kind: 'cross', fast: 50, slow: 200, op: 'below' }]],
  ['Oversold bounce (RSI)', 'all', [{ kind: 'rsi', days: 14, op: 'below', level: 30 }], [{ kind: 'rsi', days: 14, op: 'above', level: 55 }]],
  ['Skip the summer', 'all', [{ kind: 'months', months: [1, 2, 3, 4, 10, 11, 12] }], [{ kind: 'months', months: [5, 6, 7, 8, 9] }]]
];
var KIND_NAME = { always: 'Right away', change: 'Price change', average: 'Average price', cross: 'Two averages', rsi: 'RSI', offHigh: 'Below its high', months: 'Month of the year', gain: 'Gain since buying', loss: 'Loss since buying', trail: 'Drop from best since buying', held: 'Days held' };
var DEFAULTS = { always: {}, change: { days: 5, pct: -3, op: 'below' }, average: { days: 50, op: 'above' }, cross: { fast: 50, slow: 200, op: 'above' }, rsi: { days: 14, level: 30, op: 'below' },
  offHigh: { days: 60, pct: 10, op: 'above' }, months: { months: [1] }, gain: { pct: 10 }, loss: { pct: 8 }, trail: { pct: 8 }, held: { days: 20 } };
var LABEL = { days: 'Trading days', pct: 'Percent', level: 'RSI level', fast: 'Fast days', slow: 'Slow days' };
var NOTE = 'A test on past prices, not investment advice.';
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var SAMPLE = null;
function samples() { return SAMPLE || (SAMPLE = H.samplePrices()); }

/* ---------- DOM ---------- */
function $(id) { return document.getElementById(id); }
function h(tag, p, kids) {
  var el = document.createElement(tag);
  if (p) Object.keys(p).forEach(function (k) {
    var v = p[k];
    if (v === null || v === undefined || v === false) return;
    if (k === 'text') el.textContent = v; else if (k === 'cls') el.className = v; else if (k === 'value') el.value = v;
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  });
  [].concat(kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return el;
}
function s(tag, p, text) { var el = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(p || {}).forEach(function (k) { el.setAttribute(k, p[k]); }); if (text !== undefined) el.textContent = text; return el; }
function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
function btn(text, cls, fn, extra) { var p = { type: 'button', cls: 'btn' + (cls ? ' ' + cls : ''), text: text, onclick: fn }; if (extra) Object.keys(extra).forEach(function (k) { p[k] = extra[k]; }); return h('button', p); }
function pct(x, plus) { return (plus !== false && x > 0 ? '+' : '') + (Math.abs(x) >= 100 ? Math.round(x).toLocaleString('en-US') : x.toFixed(1)) + '%'; }
function cash(x) { return '$' + Math.round(x).toLocaleString('en-US'); }
function niceDate(d) { return MONTHS[+d.slice(5, 7) - 1] + ' ' + +d.slice(8, 10) + ', ' + d.slice(0, 4); }
function say(text) { $('live').textContent = ''; setTimeout(function () { $('live').textContent = text; }, 30); }

/* ---------- state ---------- */
var state, blocked = false;
function load() { try { state = D.cleanState(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { state = D.blank(); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { if (!blocked) { blocked = true; banner('This browser is blocking storage, so nothing will be kept after you close the page.'); } } }
function alpacaKeys() { try { var k = JSON.parse(localStorage.getItem(AKEY) || 'null') || mkeys; return k && typeof k.id === 'string' && typeof k.secret === 'string' ? k : null; } catch (e) { return mkeys; } }
var mkeys = null;
function banner(t) { $('banner').textContent = t; $('banner').hidden = !t; }

var ui = { tab: 'idea', draft: null, edit: null, notes: null, run: null, msg: '', csv: null, token: 0 };
function idea(id) { return state.ideas.filter(function (i) { return i.id === id; })[0] || null; }
function copy(o) { return JSON.parse(JSON.stringify(o)); }
function newDraft(source, symbols, starter) {
  var t = STARTERS[starter === undefined ? 1 : starter];
  return { id: null, source: source, text: '', strategy: { v: 1, name: t[0], symbols: symbols, entry: { match: t[1], rules: copy(t[2]) }, exit: { match: 'any', rules: copy(t[3]) } }, lock: null };
}
function openDraft(i) { ui.draft = copy(i); ui.edit = null; ui.notes = null; ui.run = null; ui.msg = ''; ui.token++; state.cur = i.id; save(); }
function freshId() { return Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
function keep(clean) { // store the draft as an idea
  var d = ui.draft, i = d.id && idea(d.id);
  if (!i) {
    if (state.ideas.length >= D.MAX_IDEAS) return null;
    i = { id: freshId(), made: Date.now(), tested: null, lock: null };
    state.ideas.push(i); d.id = i.id;
  }
  if (i.strategy && (H.strategyKey(i.strategy) !== H.strategyKey(clean) || i.source !== d.source)) i.tested = null;
  i.source = d.source; i.text = d.text; i.strategy = clean;
  state.cur = i.id;
  return i;
}
function edited() { ui.run = null; ui.token++; ui.msg = ''; }

/* ---------- prices ---------- */
async function barsFor(source, symbol, force) {
  if (source === 'sample') { var b = samples()[symbol]; if (!b) throw new Error('The made-up prices are SAMPLEA, SAMPLEB and SAMPLEC.'); return { bars: b }; }
  var cached = await D.cacheGet(source + ':' + symbol);
  if (source === 'csv') { if (!cached) throw new Error('Choose a CSV file for ' + symbol + ' on the Idea tab.'); return cached; }
  if (cached && !force && D.nyNow(new Date(cached.at)).date === D.nyNow(new Date()).date) return cached;
  var keys = alpacaKeys();
  if (!keys) { if (cached) return cached; throw new Error('Add your free Alpaca key in Settings to test real prices.'); }
  try {
    var got = await D.fetchAlpaca(symbol, keys, state.feed, { fetch: window.fetch.bind(window) });
    var val = { bars: got.bars, feed: got.feed, at: Date.now() };
    if (state.feed !== got.feed) { state.feed = got.feed; save(); }
    await D.cachePut('alpaca:' + symbol, val);
    return val;
  } catch (e) { if (cached && e.code !== 'key') { cached.stale = e.message; return cached; } throw e; }
}
async function dataFor(strategy, source) {
  var map = {}, notes = [], i, x;
  for (i = 0; i < strategy.symbols.length; i++) {
    x = strategy.symbols[i];
    var got = await barsFor(source, x);
    map[x] = got.bars;
    if (got.stale) notes.push('Using the prices saved earlier. ' + got.stale);
    if (got.feed === 'iex') notes.push('Prices from one exchange (IEX) only, so they can differ slightly from the full market.');
  }
  var data = H.align(map, strategy.symbols);
  strategy.symbols.forEach(function (x) {
    var d = map[x].d;
    if (data.d.length && (d[0] < data.d[0] || d[d.length - 1] > data.d[data.d.length - 1])) {
      var short = strategy.symbols.filter(function (y) { return map[y].d[0] === data.d[0] || map[y].d[map[y].d.length - 1] === data.d[data.d.length - 1]; })[0];
      if (short && short !== x) notes.push('The shared dates are shorter than ' + x + ' alone, because ' + short + ' has less history.');
    }
  });
  return { data: data, notes: notes.filter(function (n, i, a) { return a.indexOf(n) === i; }) };
}

/* ---------- running a test ---------- */
function preview() { return H.cleanStrategy(ui.draft.strategy); }
async function runTest() {
  var c = preview();
  if (!c.ok) { ui.msg = c.errors.join(' '); render(); return; }
  var strategy = c.strategy, source = ui.draft.source, token = ++ui.token;
  ui.draft.strategy = copy(strategy); ui.tab = 'test'; ui.edit = null; ui.run = { busy: 'Getting prices...' }; render(); window.scrollTo(0, 0);
  var got;
  try { got = await dataFor(strategy, source); } catch (e) { if (token === ui.token) { ui.run = { error: e.message }; render(); } return; }
  if (token !== ui.token) return;
  var data = got.data;
  if (data.d.length < 30) { ui.run = { error: 'There are not enough shared days of prices to test this.' }; render(); return; }
  var hist = D.historyFor(state, strategy.symbols, source);
  var sp = H.split(strategy, data, 0.3, hist.cut);
  if (!sp.ok) { ui.run = { error: 'These prices cover under about 2 years, which is too short to test and still keep some sealed.' }; render(); return; }
  if (H.warmup(strategy) > sp.practice.from) { ui.run = { error: 'There is not enough history before the test for the longest look-back in your rules.' }; render(); return; }
  if (!hist.cut) hist.cut = data.d[sp.practice.to];
  var key = H.strategyKey(strategy), tries = D.recordTry(hist, key);
  var i = ui.draft.lock ? null : keep(strategy);
  var opt = { from: sp.practice.from, to: sp.practice.to, cash: state.cash, costPct: state.costPct };
  var real = H.simulate(strategy, data, opt), hold = H.hold(strategy.symbols, data, opt);
  var run = { strategy: strategy, source: source, data: data, notes: got.notes, split: sp, opt: opt, hist: hist, key: key, tries: tries, real: real, hold: hold,
    m: H.metrics(real), hm: H.metrics(hold), luck: null, progress: 0, sturdy: H.sturdy(strategy, data, opt), sealed: null, id: i ? i.id : ui.draft.lock ? ui.draft.id : null };
  if (hist.opened.some(function (o) { return o.key === key; })) openRun(run);
  ui.run = run; save(); render();
  if (real.trades.length < 10) { finish(run); return; }
  var l = H.luckStart(strategy, data, opt, real);
  (function step() {
    if (token !== ui.token) return;
    var st = l.step(10); run.progress = st.runs;
    if (st.runs < 500) { var p = $('luckProgress'); if (p) p.textContent = 'Shuffling the market: ' + st.runs + ' of 500...'; setTimeout(step, 0); }
    else { run.luck = l.result(tries); finish(run); }
  })();
}
function openRun(run) {
  var opt = { from: run.split.sealed.from, to: run.split.sealed.to, cash: run.opt.cash, costPct: run.opt.costPct };
  var r = H.simulate(run.strategy, run.data, opt), b = H.hold(run.strategy.symbols, run.data, opt);
  run.sealed = { real: r, hold: b, m: H.metrics(r), hm: H.metrics(b), edge: H.edge(r, run.data) };
}
function finish(run) {
  run.done = true;
  run.verdict = H.verdict({ trades: run.real.trades.length, luck: run.luck, sturdy: run.sturdy, sealed: run.sealed ? run.sealed.edge : null });
  var i = run.id && idea(run.id);
  if (i) { i.tested = { at: Date.now(), verdict: run.verdict }; save(); }
  render(); say(VERDICT[run.verdict]);
}

/* ---------- dialog ---------- */
var lastFocus = null;
function sheet(title, nodes) {
  if ($('modal').hidden) lastFocus = document.activeElement;
  var box = clear($('sheet'));
  box.appendChild(h('div', { cls: 'sheethead' }, [h('h2', { id: 'sheetTitle', text: title }), btn('Close', 'quiet', closeSheet)]));
  nodes.forEach(function (n) { if (n) box.appendChild(n); });
  $('modal').hidden = false; document.body.classList.add('locked');
  box.querySelector('button').focus();
}
function closeSheet() { $('modal').hidden = true; document.body.classList.remove('locked'); clear($('sheet')); if (lastFocus && document.contains(lastFocus)) lastFocus.focus(); }
function ask(title, text, yes, fn) {
  sheet(title, [h('p', { text: text }), h('div', { cls: 'row' }, [btn(yes, 'pri', function () { closeSheet(); fn(); }), btn('Not yet', '', closeSheet)])]);
}

/* ---------- idea tab ---------- */
function field(label, input) { return h('label', { cls: 'field' }, [h('span', { text: label }), input]); }
function select(value, opts, fn, aria) {
  var el = h('select', { 'aria-label': aria, onchange: function () { fn(el.value); } }, opts.map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
  el.value = value; return el;
}
function numberInput(c, key) {
  return h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: c[key], 'data-k': key, onchange: function (e) { c[key] = e.target.value === '' ? NaN : +e.target.value; edited(); render(); } });
}
function ruleText(c) { try { var t = H.condText(c); return t.charAt(0).toUpperCase() + t.slice(1); } catch (e) { return KIND_NAME[c.kind]; } }
function ruleEditor(side, list, i) {
  var c = list[i], K = H.KINDS[c.kind];
  var kinds = Object.keys(H.KINDS).filter(function (k) { var x = H.KINDS[k].side; return x === 'both' || x === side; }).map(function (k) { return [k, KIND_NAME[k]]; });
  var box = h('div', { cls: 'editor' }, [field('Kind', select(c.kind, kinds, function (v) { list[i] = Object.assign({ kind: v }, copy(DEFAULTS[v])); edited(); render(); }))]);
  if (K.op) box.appendChild(field(c.kind === 'offHigh' ? 'More or less' : 'Above or below', select(c.op, [['above', c.kind === 'offHigh' ? 'more than' : 'above'], ['below', c.kind === 'offHigh' ? 'less than' : 'below']], function (v) { c.op = v; edited(); render(); })));
  Object.keys(K.p).forEach(function (k) { box.appendChild(field(LABEL[k], numberInput(c, k))); });
  if (K.months) box.appendChild(h('div', { cls: 'months', role: 'group', 'aria-label': 'Months' }, MONTHS.map(function (n, m) {
    var on = (c.months || []).indexOf(m + 1) >= 0;
    return btn(n, on ? 'on' : '', function () { c.months = on ? c.months.filter(function (x) { return x !== m + 1; }) : c.months.concat(m + 1).sort(function (a, b) { return a - b; }); edited(); render(); }, { 'aria-pressed': String(on) });
  })));
  box.appendChild(h('div', { cls: 'row' }, [btn('Done', '', function () { ui.edit = null; render(); }), btn('Remove rule', 'quiet', function () { list.splice(i, 1); ui.edit = null; edited(); render(); })]));
  return box;
}
function ruleGroup(side, locked) {
  var g = ui.draft.strategy[side], name = side === 'entry' ? 'Buy when' : 'Sell when';
  var box = h('div', { cls: 'group', id: side }, [h('h3', { text: name })]);
  if (g.rules.length > 1) box.appendChild(field('How many must be true', select(g.match, [['all', 'all of these'], ['any', 'any one of these']], function (v) { g.match = v; edited(); render(); })));
  if (locked) box.querySelectorAll('select').forEach(function (e) { e.disabled = true; });
  g.rules.forEach(function (c, i) {
    var open = ui.edit === side + i;
    box.appendChild(btn(ruleText(c), 'rule', function () { ui.edit = open ? null : side + i; render(); }, { 'aria-expanded': String(open), disabled: locked }));
    if (open && !locked) box.appendChild(ruleEditor(side, g.rules, i));
  });
  if (!g.rules.length) box.appendChild(h('p', { cls: 'muted', text: side === 'entry' ? 'No rule yet.' : 'Never sell.' }));
  if (!locked && g.rules.length < H.MAX_CONDS) box.appendChild(btn('Add a rule', 'quiet add', function () {
    var k = side === 'entry' ? 'average' : 'gain';
    g.rules.push(Object.assign({ kind: k }, copy(DEFAULTS[k]))); ui.edit = side + (g.rules.length - 1); edited(); render();
  }));
  return box;
}
function setSource(src) {
  var d = ui.draft;
  if (d.source === src) return;
  d.source = src; ui.csv = null;
  d.strategy.symbols = src === 'sample' ? ['SAMPLEB'] : src === 'alpaca' ? ['SPY'] : [];
  d.id = null; edited(); render();
}
function importCSV(file) {
  if (!file) return;
  if (file.size > 3e6) { ui.csv = { error: 'That file is too big.' }; render(); return; }
  file.text().then(async function (t) {
    var r = D.parseCSV(t);
    if (!r.ok) { ui.csv = { error: r.error }; render(); return; }
    var sym = D.symbolFromName(file.name);
    await D.cachePut('csv:' + sym, { bars: r.bars, feed: null, at: Date.now() });
    var list = ui.draft.strategy.symbols;
    if (list.indexOf(sym) < 0) { if (list.length >= H.MAX_SYMBOLS) list.shift(); list.push(sym); }
    r.symbol = sym; ui.csv = r; edited(); render();
  });
}
async function renameCSV(from, to) {
  to = String(to).trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(to) || to.indexOf('SAMPLE') === 0 || to === from) { render(); return; }
  var got = await D.cacheGet('csv:' + from);
  if (got) { await D.cachePut('csv:' + to, got); ui.draft.strategy.symbols = ui.draft.strategy.symbols.map(function (x) { return x === from ? to : x; }); ui.csv.symbol = to; edited(); }
  render();
}
function priceBox(locked) {
  var d = ui.draft, box = h('section', { cls: 'card' }, [h('h2', { text: 'Prices' })]);
  box.appendChild(h('div', { cls: 'seg', role: 'group', 'aria-label': 'Price source' }, [['sample', 'Sample'], ['alpaca', 'Alpaca'], ['csv', 'CSV file']].map(function (o) {
    return btn(o[1], d.source === o[0] ? 'on' : '', function () { setSource(o[0]); }, { 'aria-pressed': String(d.source === o[0]), disabled: locked });
  })));
  if (d.source === 'sample') {
    box.appendChild(h('p', { cls: 'madeup', text: 'Made-up prices. Not real companies.' }));
    box.appendChild(h('div', { cls: 'seg', role: 'group', 'aria-label': 'Sample symbols' }, ['SAMPLEA', 'SAMPLEB', 'SAMPLEC'].map(function (x) {
      var on = d.strategy.symbols.indexOf(x) >= 0;
      return btn(x, on ? 'on' : '', function () {
        var l = d.strategy.symbols;
        if (on && l.length > 1) l.splice(l.indexOf(x), 1); else if (!on) l.push(x);
        edited(); render();
      }, { 'aria-pressed': String(on), disabled: locked });
    })));
  } else {
    box.appendChild(field(d.source === 'alpaca' ? 'Symbols (up to 5, like SPY, QQQ)' : 'Symbols in this idea', h('input', { type: 'text', id: 'symbols', autocapitalize: 'characters', autocomplete: 'off', value: d.strategy.symbols.join(', '), disabled: locked,
      onchange: function (e) { d.strategy.symbols = e.target.value.toUpperCase().split(/[\s,]+/).filter(Boolean); edited(); render(); } })));
    if (d.source === 'alpaca' && !alpacaKeys()) box.appendChild(h('p', {}, ['Real prices come from your own free Alpaca account. ', btn('Add Alpaca key', '', openSettings)]));
    if (d.source === 'csv' && !locked) {
      box.appendChild(field('Add one file per symbol, with Date, Open and Close columns', h('input', { type: 'file', id: 'csv', accept: '.csv,text/csv', onchange: function (e) { importCSV(e.target.files[0]); } })));
      var r = ui.csv;
      if (r && r.error) box.appendChild(h('p', { cls: 'warn', text: r.error }));
      else if (r) {
        box.appendChild(h('p', { id: 'csvInfo', text: 'Read ' + r.rows + ' rows, dropped ' + r.dropped + '. ' + niceDate(r.from) + ' to ' + niceDate(r.to) + '.' }));
        box.appendChild(field('Name this file', h('input', { type: 'text', value: r.symbol, onchange: function (e) { renameCSV(r.symbol, e.target.value); } })));
        if (r.jumps.length) box.appendChild(h('p', { cls: 'warn', text: 'Check these days, which look like splits that were not adjusted: ' + r.jumps.slice(0, 5).map(function (j) { return niceDate(j.d); }).join('; ') + '.' }));
      }
    }
  }
  return box;
}
async function translate() {
  var d = ui.draft, text = $('text').value.trim();
  d.text = text;
  if (!text) { ui.msg = 'Type an idea first.'; render(); return; }
  var key = await window.AppKeys.get();
  if (!key) return;
  ui.msg = 'Turning your words into rules...'; ui.busy = true; render();
  var token = ui.token;
  var r = await AI.translate(text, key, window.AppModels.id('sonnet'), window.AppModels.text, d.strategy.symbols.length ? d.strategy.symbols : ['SPY'], window.fetch.bind(window));
  ui.busy = false;
  if (ui.draft !== d || token !== ui.token) { render(); return; }
  if (!r.ok) { ui.msg = r.error; render(); return; }
  edited(); ui.notes = r;
  if (r.named) {
    var fake = r.strategy.symbols.every(function (x) { return x.indexOf('SAMPLE') === 0; });
    if (fake) d.source = 'sample';
    else if (d.source === 'sample') d.source = 'alpaca';
    r.strategy.symbols = r.strategy.symbols.filter(function (x) { return (x.indexOf('SAMPLE') === 0) === fake; });
  } else r.strategy.symbols = d.strategy.symbols.slice();
  d.strategy = r.strategy; d.id = null; ui.edit = null; render(); say('Rules ready. Check them, then test.');
}
function ideaTab(main) {
  var d = ui.draft, locked = !!d.lock, hasKey = !!(window.AppKeys && window.AppKeys.has());
  if (locked) main.appendChild(h('div', { cls: 'card notice' }, [h('p', { text: 'These rules are locked and being followed, so they cannot change.' }), btn('Copy to a new idea', 'pri', function () { d.id = null; d.lock = null; state.cur = null; edited(); render(); })]));
  if (!locked) {
    var ta = h('textarea', { id: 'text', rows: '3', maxlength: '500', placeholder: 'Buy SPY when it drops 3% in a week. Sell after it rises 3% in a week.', oninput: function () { d.text = ta.value; } });
    ta.value = d.text;
    main.appendChild(h('section', { cls: 'card' }, [h('h2', { text: 'Your idea' }), field('Say it in plain English', ta),
      h('div', { cls: 'row' }, [hasKey ? btn('Turn into rules', 'pri', translate, { disabled: ui.busy }) : btn('Add a Claude key', '', openSettings)]),
      h('p', { cls: 'muted', text: hasKey ? 'Only the words you type are sent to Claude.' : 'Optional. You can build the rules below without one.' })]));
    main.appendChild(h('section', { cls: 'card' }, [h('h2', { text: 'Or start from one of these' }), h('div', { cls: 'chips' }, STARTERS.map(function (t, n) {
      return btn(t[0], '', function () { var x = newDraft(d.source, d.strategy.symbols, n); d.strategy = x.strategy; d.id = null; d.text = ''; ui.notes = null; ui.edit = null; edited(); render(); });
    }))]));
  }
  var rules = h('section', { cls: 'card', id: 'rules' }, [h('h2', { text: 'Rules' })]);
  if (ui.notes) {
    if (ui.notes.assumptions.length) rules.appendChild(h('div', { cls: 'notice' }, [h('strong', { text: 'Claude assumed' }), h('ul', {}, ui.notes.assumptions.map(function (x) { return h('li', { text: x }); }))]));
    if (ui.notes.leftOut.length) rules.appendChild(h('div', { cls: 'notice warn' }, [h('strong', { text: 'Left out, because the rules cannot say it' }), h('ul', {}, ui.notes.leftOut.map(function (x) { return h('li', { text: x }); }))]));
  }
  rules.appendChild(ruleGroup('entry', locked)); rules.appendChild(ruleGroup('exit', locked));
  main.appendChild(rules);
  main.appendChild(priceBox(locked));
  if (ui.msg) main.appendChild(h('p', { cls: 'warn', id: 'msg', role: 'status', text: ui.msg }));
  main.appendChild(h('div', { cls: 'row main-action' }, [btn('Test this idea', 'pri big', runTest, { id: 'testBtn' })]));
  main.appendChild(h('p', { cls: 'muted', text: 'A decision uses that day\'s closing price and fills at the next day\'s open.' }));
  if (state.ideas.length) main.appendChild(h('section', { cls: 'card', id: 'saved' }, [h('h2', { text: 'Saved ideas (' + state.ideas.length + ' of ' + D.MAX_IDEAS + ')' })].concat(
    state.ideas.slice().reverse().map(function (i) {
      var desc = H.describe(i.strategy);
      return h('div', { cls: 'saved' + (i.id === d.id ? ' current' : '') }, [
        btn(desc.buy + ' ' + desc.sell, 'rule', function () { openDraft(i); render(); window.scrollTo(0, 0); }),
        h('p', { cls: 'muted', text: (i.lock ? 'Being followed. ' : '') + (i.tested ? VERDICT[i.tested.verdict] : 'Not tested yet.') }),
        btn('Delete', 'quiet', function () { ask('Delete this idea?', 'It is removed from your list. It still counts toward the versions you have tried.', 'Delete', function () {
          state.ideas = state.ideas.filter(function (x) { return x.id !== i.id; });
          if (d.id === i.id) { d.id = null; d.lock = null; state.cur = null; edited(); }
          save(); render();
        }); })]);
    }))));
}

/* ---------- charts ---------- */
function chart(opt) { // opt: {series:[{name, cls, values}], dates, extra:[values...], sealed:bool, label, band:{lo,hi}}
  var W = 640, Ht = 300, L = 58, R = 8, T = 10, B = 24;
  var n = opt.dates.length, all = [];
  opt.series.forEach(function (x) { all = all.concat(x.values); });
  if (opt.band) all = all.concat(opt.band.lo, opt.band.hi);
  var lo = Math.log(Math.min.apply(null, all) * 0.97), hi = Math.log(Math.max.apply(null, all) * 1.03);
  var narrow = window.innerWidth < 520; if (narrow) { W = 360; Ht = 260; L = 54; }
  var right = opt.sealed ? L + (W - L - R) * 0.7 : W - R;
  function X(i) { return L + (right - L) * (n > 1 ? i / (n - 1) : 0); }
  function Y(v) { return T + (Ht - T - B) * (1 - (Math.log(v) - lo) / (hi - lo || 1)); }
  function path(v) { var step = Math.max(1, Math.floor(v.length / 600)), d = '', i; for (i = 0; i < v.length; i += step) d += (d ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v[i]).toFixed(1); return d + 'L' + X(v.length - 1).toFixed(1) + ' ' + Y(v[v.length - 1]).toFixed(1); }
  var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + Ht, role: 'img', 'aria-label': opt.label });
  var k, v, y;
  for (k = 0; k <= 3; k++) {
    v = Math.exp(lo + (hi - lo) * k / 3); y = Y(v);
    svg.appendChild(s('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'grid' }));
    svg.appendChild(s('text', { x: L - 6, y: y + 4, 'text-anchor': 'end', class: 'tick' }, v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + (v >= 1e4 ? (v / 1000).toFixed(Math.exp((hi - lo) / 3) < 1.15 ? 1 : 0) + 'k' : Math.round(v).toLocaleString('en-US'))));
  }
  svg.appendChild(s('text', { x: L, y: Ht - 6, class: 'tick' }, niceDate(opt.dates[0])));
  if (n > 1) svg.appendChild(s('text', { x: right, y: Ht - 6, 'text-anchor': 'end', class: 'tick' }, niceDate(opt.dates[n - 1])));
  if (opt.sealed) {
    svg.appendChild(s('rect', { x: right + 3, y: T, width: W - R - right - 3, height: Ht - T - B, class: 'sealed' }));
    svg.appendChild(s('text', { x: (right + W - R) / 2, y: T + (Ht - T - B) / 2, 'text-anchor': 'middle', class: 'tick' }, 'Sealed'));
  }
  if (opt.divide) { svg.appendChild(s('line', { x1: X(opt.divide), x2: X(opt.divide), y1: T, y2: Ht - B, class: 'divide' })); svg.appendChild(s('text', { x: X(opt.divide) + 4, y: T + 10, class: 'tick' }, 'was sealed')); }
  if (opt.band) {
    var bd = path(opt.band.hi), back = '';
    for (k = opt.band.lo.length - 1; k >= 0; k--) back += 'L' + X(k).toFixed(1) + ' ' + Y(opt.band.lo[k]).toFixed(1);
    svg.appendChild(s('path', { d: bd + back + 'Z', class: 'band' }));
  }
  opt.series.slice().reverse().forEach(function (x) { svg.appendChild(s('path', { d: path(x.values), class: 'line ' + x.cls })); });
  var cross = s('line', { x1: 0, x2: 0, y1: T, y2: Ht - B, class: 'cross', visibility: 'hidden' });
  svg.appendChild(cross);
  var tip = h('p', { cls: 'tip', 'aria-hidden': 'true', text: 'Touch or point at the chart to read a day.' });
  function move(e) {
    var box = svg.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * W, i = Math.max(0, Math.min(n - 1, Math.round((x - L) / (right - L) * (n - 1))));
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
    tip.textContent = niceDate(opt.dates[i]) + ': ' + opt.series.map(function (q) { return q.name + ' ' + cash(q.values[i]); }).join(', ');
  }
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  var legend = h('p', { cls: 'legend' }, opt.series.map(function (x) { return h('span', {}, [h('i', { cls: 'key ' + x.cls, 'aria-hidden': 'true' }), x.name]); }).concat(opt.band ? [h('span', {}, [h('i', { cls: 'key bandkey', 'aria-hidden': 'true' }), 'Expected range'])] : []));
  // text equivalent: the value at the end of each calendar year
  var rows = [], i;
  for (i = 0; i < n; i++) if (i === n - 1 || opt.dates[i].slice(0, 4) !== opt.dates[i + 1].slice(0, 4)) rows.push(h('tr', {}, [h('td', { text: niceDate(opt.dates[i]) })].concat(opt.series.map(function (q) { return h('td', { text: cash(q.values[i]) }); }))));
  var table = h('details', {}, [h('summary', { text: 'Chart as a table' }), h('div', { cls: 'scroll' }, h('table', {}, [h('tr', {}, [h('th', { text: 'Date' })].concat(opt.series.map(function (q) { return h('th', { text: q.name }); })))].concat(rows)))]);
  return h('div', { cls: 'chart' }, [legend, svg, tip, table]);
}

/* ---------- test tab ---------- */
function tiles(m, hm) {
  function tile(name, a, b) { return h('div', { cls: 'tile' }, [h('span', { cls: 'name', text: name }), h('strong', { text: a }), h('span', { cls: 'vs', text: 'Just holding: ' + b })]); }
  return h('div', { cls: 'tiles' }, [tile('Growth', pct(m.total), pct(hm.total)), tile('Worst drop', pct(m.worstDrop, false), pct(hm.worstDrop, false)),
    tile('Days invested', Math.round(m.inMarket) + '%', Math.round(hm.inMarket) + '%'), tile('Trades', String(m.trades), 'one buy')]);
}
function compare(m, hm) {
  var more = m.total > hm.total, smaller = m.worstDrop < hm.worstDrop;
  if (Math.abs(m.total - hm.total) < 0.5) return 'It did about the same as holding.';
  var drop = !smaller ? 'a deeper worst drop' : m.worstDrop / (hm.worstDrop || 1) < 0.35 ? 'a much smaller worst drop' : m.worstDrop / (hm.worstDrop || 1) < 0.65 ? 'about half the worst drop' : 'a smaller worst drop';
  return 'It earned ' + (more ? 'more' : 'less') + ' than holding, with ' + drop + '.';
}
function check(id, title, mark, text, why, extra) {
  var words = { pass: 'Passed', fail: 'Not passed', wait: 'Waiting', open: 'Not opened' };
  return h('div', { cls: 'check ' + mark, id: id }, [h('h3', {}, [h('span', { cls: 'badge', text: words[mark] }), title]), h('p', { text: text }), h('p', { cls: 'why', text: 'Why this matters: ' + why }), extra || null]);
}
function sealedSeen(run) { return run.hist.opened.length > 0 && run.hist.opened[0].key !== run.key; }
function openSealed(run) {
  ask('Open the sealed years?', 'You only get one honest look. After this, any change you make has already seen them.', 'Open them', function () {
    if (!run.hist.opened.some(function (o) { return o.key === run.key; })) run.hist.opened.push({ key: run.key, at: Date.now() });
    openRun(run); save(); finish(run);
  });
}
function checks(run) {
  var box = h('section', { cls: 'card', id: 'checks' }, [h('h2', { text: 'Four checks' })]);
  var n = run.real.trades.length;
  box.appendChild(check('c-trades', 'Enough trades', n >= 10 ? 'pass' : 'fail', n + (n === 1 ? ' finished trade.' : ' finished trades.') + ' It needs 10 or more.', 'A handful of trades can look great by chance.'));
  var L = run.luck, who = run.strategy.symbols.join(', '), text, mark;
  if (n < 10) { text = 'Too few trades to compare.'; mark = 'fail'; }
  else if (!run.done) { text = 'Shuffling the market: ' + run.progress + ' of 500...'; mark = 'wait'; }
  else if (!L) { text = 'Too few trades to compare.'; mark = 'fail'; }
  else {
    mark = L.pTries <= 0.1 ? 'pass' : 'fail';
    text = 'We shuffled the market\'s days 500 times and ran your exact rules on each. ' + L.asGood + ' of ' + L.used + ' did as well. This is version ' + run.tries + ' you have tried on ' + who + ', so the chance of finding one this good by luck is ' + (L.pTries < 0.01 ? 'under 1%.' : 'about ' + Math.round(L.pTries * 100) + '%.');
  }
  var lc = check('c-luck', 'Luck', mark, text, 'If shuffled markets with no pattern do just as well, the result says little about your idea.');
  if (mark === 'wait') lc.querySelector('p').id = 'luckProgress';
  box.appendChild(lc);
  var S = run.sturdy;
  if (!S || S.share === null) box.appendChild(check('c-nudge', 'Nudge', 'pass', 'These rules have no numbers to change.', 'An idea that only works with exact numbers was probably fitted to the past.'));
  else box.appendChild(check('c-nudge', 'Nudge', S.share >= 0.7 ? 'pass' : 'fail', S.kept + ' of ' + S.tested + ' small changes to your numbers kept at least half the edge.' + (S.edge <= 0 ? ' There was no timing edge to keep.' : ''),
    'An idea that only works with exact numbers was probably fitted to the past.'));
  var seenNote = sealedSeen(run) ? h('p', { cls: 'warn', id: 'seen', text: 'You have already seen these years, so this is no longer a clean test.' }) : null;
  var Z = run.sealed, ex;
  if (!Z) {
    ex = h('div', {}, [seenNote, btn('Open the sealed years', '', function () { openSealed(run); }, { id: 'openSealed', disabled: !run.done })]);
    box.appendChild(check('c-sealed', 'Sealed years', 'open', 'The last stretch of prices has been kept out of everything above.', 'Prices your idea has never seen are the closest thing to the future.', ex));
  } else {
    var good = run.luck && Z.edge !== null && Z.edge >= run.luck.edge / 2;
    ex = h('div', {}, [seenNote, tiles(Z.m, Z.hm)]);
    box.appendChild(check('c-sealed', 'Sealed years', !run.done ? 'wait' : good ? 'pass' : 'fail', 'From ' + niceDate(Z.real.dates[0]) + ': your idea ' + pct(Z.m.total) + ', just holding ' + pct(Z.hm.total) + '. This run starts fresh with cash.' + (run.done && !run.luck ? ' With too few trades before, there is nothing to compare it with.' : ''), 'Prices your idea has never seen are the closest thing to the future.', ex));
  }
  return box;
}
function tradeList(run) {
  var all = run.real.trades.concat(run.sealed ? run.sealed.real.trades : []);
  var rows = all.map(function (t) {
    var why = H.condText(run.strategy.exit.rules[t.why] || { kind: 'always' });
    return [t.symbol, t.buy, t.inPrice.toFixed(2), t.sell, t.outPrice.toFixed(2), t.pct.toFixed(2), String(t.days), why];
  });
  var head = ['Symbol', 'Bought', 'Price in', 'Sold', 'Price out', 'Percent', 'Days', 'Sold because'];
  var box = h('section', { cls: 'card', id: 'trades' }, [h('h2', { text: 'Trades (' + all.length + ')' })]);
  var openNow = (run.sealed ? run.sealed.real : run.real).open;
  if (openNow.length) box.appendChild(h('p', { text: 'Still held at the end: ' + openNow.map(function (o) { return o.symbol + ' since ' + niceDate(o.buy) + ' (' + pct(o.pct) + ')'; }).join(', ') + '.' }));
  if (!all.length) { box.appendChild(h('p', { cls: 'muted', text: 'No finished trades.' })); return box; }
  box.appendChild(h('details', {}, [h('summary', { text: 'Show every trade' }), h('div', { cls: 'scroll', tabindex: '0', role: 'region', 'aria-label': 'Trade list' }, h('table', {}, [h('tr', {}, head.map(function (x) { return h('th', { text: x }); }))].concat(rows.map(function (r) { return h('tr', {}, r.map(function (c) { return h('td', { text: c }); })); }))))]));
  box.appendChild(btn('Download trades (CSV)', '', function () {
    download('proving-ground-trades.csv', [head].concat(rows).map(function (r) { return r.map(function (c) { return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n'), 'text/csv');
  }));
  return box;
}
function download(name, text, type) {
  var url = URL.createObjectURL(new Blob([text], { type: type })), a = h('a', { href: url, download: name });
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}
function lockIdea(run) {
  var i = run.id && idea(run.id);
  if (!i) return;
  ask('Lock these rules and follow them?', 'The rules, the pretend money and the trading cost are frozen from ' + niceDate(run.data.d[run.data.d.length - 1]) + '. You can copy them later, but not change them. No real money moves.', 'Lock and follow', function () {
    i.lock = { at: Date.now(), lockDate: run.data.d[run.data.d.length - 1], cash: state.cash, costPct: state.costPct, pastEquity: D.toRatios(run.real.equity), demo: false, past: { verdict: run.verdict } };
    ui.draft.lock = copy(i.lock); save(); ui.tab = 'forward'; render();
  });
}
function demo() {
  var strategy = H.cleanStrategy(newDraft('sample', ['SAMPLEB']).strategy).strategy;
  ask('Start the demo?', 'The demo follows Buy the dip over the last year of made-up SAMPLEB prices. That year is inside its sealed years, so SAMPLEB tests will count as already seen.', 'Start the demo', function () {
    if (state.ideas.length >= D.MAX_IDEAS) { banner('Delete an idea first. The list holds ' + D.MAX_IDEAS + '.'); return; }
    var data = H.align(samples(), ['SAMPLEB']), end = data.d.length - 251, from = H.split(strategy, data).practice.from;
    var past = H.simulate(strategy, data, { from: from, to: end, cash: state.cash, costPct: state.costPct });
    var i = { id: freshId(), source: 'sample', text: '', strategy: strategy, made: Date.now(), tested: null,
      lock: { at: Date.now(), lockDate: data.d[end], cash: state.cash, costPct: state.costPct, pastEquity: D.toRatios(past.equity), demo: true, past: { verdict: 'unseal' } } };
    state.ideas.push(i);
    var hist = D.historyFor(state, ['SAMPLEB'], 'sample');
    if (!hist.opened.length) hist.opened.push({ key: 'demo', at: Date.now() });
    openDraft(i); ui.tab = 'forward'; render();
  });
}
function testTab(main) {
  var run = ui.run;
  if (!run) {
    main.appendChild(h('section', { cls: 'card' }, [h('h2', { text: 'Nothing tested yet' }), h('p', { text: H.describe(preview().ok ? preview().strategy : STARTER_FALLBACK()).buy }), btn('Test this idea', 'pri', runTest)]));
    return;
  }
  if (run.busy) { main.appendChild(h('p', { role: 'status', cls: 'card', text: run.busy })); return; }
  if (run.error) { main.appendChild(h('section', { cls: 'card' }, [h('h2', { text: 'Not tested' }), h('p', { cls: 'warn', id: 'msg', text: run.error }), h('div', { cls: 'row' }, [btn('Back to the idea', 'pri', function () { go('idea'); }), btn('Settings', '', openSettings)])])); return; }
  var desc = H.describe(run.strategy);
  var head = h('section', { cls: 'card', id: 'result' }, []);
  if (run.source === 'sample') head.appendChild(h('p', { cls: 'madeup', text: 'Made-up prices' }));
  run.notes.forEach(function (n) { head.appendChild(h('p', { cls: 'warn', text: n })); });
  head.appendChild(h('p', { cls: 'muted', text: desc.buy + ' ' + desc.sell }));
  head.appendChild(h('h2', { cls: 'verdict', id: 'verdict', text: run.done ? VERDICT[run.verdict] : 'Checking whether this was luck...' }));
  head.appendChild(tiles(run.m, run.hm));
  head.appendChild(h('p', { id: 'compare', text: compare(run.m, run.hm) }));
  head.appendChild(h('p', { cls: 'note', text: NOTE }));
  main.appendChild(head);
  var dates = run.real.dates, a = run.real.equity, b = run.hold.equity, divide = null;
  if (run.sealed) {
    var ka = a[a.length - 1] / run.opt.cash, kb = b[b.length - 1] / run.opt.cash;
    divide = a.length - 1;
    dates = dates.concat(run.sealed.real.dates.slice(1)); a = a.concat(run.sealed.real.equity.slice(1).map(function (v) { return v * ka; })); b = b.concat(run.sealed.hold.equity.slice(1).map(function (v) { return v * kb; }));
  }
  main.appendChild(h('section', { cls: 'card' }, [h('h2', { text: cash(run.opt.cash) + ' pretend dollars over time' + (run.source === 'sample' ? ' (made-up prices)' : '') }),
    chart({ series: [{ name: 'Your idea', cls: 'mine', values: a }, { name: 'Just holding', cls: 'held', values: b }], dates: dates, sealed: !run.sealed, divide: divide,
      label: 'Line chart. Your idea went from ' + cash(run.opt.cash) + ' to ' + cash(run.m.end) + ', just holding to ' + cash(run.hm.end) + (run.sealed ? ', before the sealed years.' : '. The last years are sealed.') }),
    h('p', { cls: 'muted', text: 'Log scale, so the same percent move is the same height. Trading cost ' + run.opt.costPct + '% each way.' })]));
  main.appendChild(checks(run));
  main.appendChild(tradeList(run));
  var lk = h('section', { cls: 'card', id: 'lockbox' }, [h('h2', { text: 'Follow it forward' })]);
  var stored = run.id && idea(run.id);
  if (run.source === 'sample') lk.appendChild(h('div', {}, [h('p', { text: 'Made-up prices stop, so this idea cannot be followed into the future. The demo shows what following looks like.' }), btn('Show the demo', '', demo)]));
  else if ((stored && stored.lock) || !stored) lk.appendChild(h('p', { text: stored ? 'Already being followed. See the Forward tab.' : 'Your list of ideas is full. Delete one to follow this.' }));
  else lk.appendChild(h('div', {}, [h('p', { text: run.done && run.verdict !== 'held-up' ? 'You can still follow it. Remember the result: ' + VERDICT[run.verdict] : 'Lock the rules and see how they do on days that have not happened yet.' }), btn('Lock and follow', 'pri', function () { lockIdea(run); }, { disabled: !run.done })]));
  main.appendChild(lk);
}
function STARTER_FALLBACK() { return H.cleanStrategy(newDraft('sample', ['SAMPLEB']).strategy).strategy; }

/* ---------- forward tab ---------- */
var STATUS = {
  early: function (d) { return 'Too early to say. Day ' + d + ' of 60.'; },
  inside: function () { return 'Tracking what the past test led you to expect.'; },
  below: function () { return 'Doing worse than the past test led you to expect.'; },
  above: function () { return 'Doing better than expected, which can also be luck.'; }
};
function followCard(i, got) {
  var lk = i.lock, data = got.data, desc = H.describe(i.strategy);
  var box = h('section', { cls: 'card follow' }, [h('h2', { text: (lk.demo ? 'Demo: ' : '') + i.strategy.name + ' on ' + i.strategy.symbols.join(', ') })]);
  if (i.source === 'sample') box.appendChild(h('p', { cls: 'madeup', text: 'Made-up prices' }));
  got.notes.forEach(function (n) { box.appendChild(h('p', { cls: 'warn', text: n })); });
  box.appendChild(h('p', { cls: 'muted', text: desc.buy + ' ' + desc.sell + ' Locked ' + niceDate(lk.lockDate) + '. ' + VERDICT[lk.past.verdict] }));
  var f = H.forward(i.strategy, data, lk.lockDate, { cash: lk.cash, costPct: lk.costPct, pastEquity: D.fromRatios(lk.pastEquity) });
  if (!f) box.appendChild(h('p', { cls: 'warn', text: 'The saved prices do not reach back far enough to replay these rules.' }));
  else {
    var end = f.run.equity[f.days], held = f.hold.equity[f.days];
    box.appendChild(h('div', { cls: 'tiles' }, [['Pretend balance', cash(end)], ['Same money held', cash(held)], ['Days followed', String(f.days)]].map(function (t) { return h('div', { cls: 'tile' }, [h('span', { cls: 'name', text: t[0] }), h('strong', { text: t[1] })]); })));
    box.appendChild(h('p', { cls: 'status', text: STATUS[f.status](f.days) }));
    if (f.days > 0) {
      var band = f.fan ? { lo: f.fan.lo.map(function (v) { return v * lk.cash; }), hi: f.fan.hi.map(function (v) { return v * lk.cash; }) } : null;
      box.appendChild(chart({ series: [{ name: 'Your idea', cls: 'mine', values: f.run.equity }, { name: 'Just holding', cls: 'held', values: f.hold.equity }], dates: f.run.dates, band: band,
        label: 'Line chart since the lock. Your idea is at ' + cash(end) + ', just holding at ' + cash(held) + '. ' + STATUS[f.status](f.days) }));
    }
    var moves = f.run.intents.map(function (x) { return (x.side === 'buy' ? 'Buy ' : 'Sell ') + x.symbol + ' at the next open'; });
    box.appendChild(h('p', { cls: 'next' }, [h('strong', { text: 'Next planned move (pretend): ' }), moves.length ? moves.join('; ') + '.' : 'Nothing to do.']));
    box.appendChild(h('h3', { text: 'Evidence so far' }));
    box.appendChild(h('ul', { cls: 'evidence' }, [['120 trading days followed', f.days >= 120], ['10 closed forward trades', f.run.trades.length >= 10], ['Inside or above the expected range', f.status === 'inside' || f.status === 'above'], ['Not behind just holding', f.days > 0 && end >= held - 0.005]]
      .map(function (e) { return h('li', { cls: e[1] ? 'yes' : 'no', text: (e[1] ? 'Yes: ' : 'Not yet: ') + e[0] }); })));
  }
  box.appendChild(h('p', { cls: 'muted', text: 'Prices through ' + niceDate(data.d[data.d.length - 1]) + '.' }));
  box.appendChild(h('p', { cls: 'note', text: NOTE }));
  box.appendChild(h('div', { cls: 'row' }, [btn('See the rules', '', function () { openDraft(i); go('idea'); }), btn('Stop following', 'quiet', function () {
    ask('Stop following?', 'The pretend record for this idea is cleared. The idea itself stays in your list.', 'Stop following', function () { i.lock = null; if (ui.draft.id === i.id) ui.draft.lock = null; save(); render(); });
  })]));
  return box;
}
function forwardTab(main) {
  var list = state.ideas.filter(function (i) { return i.lock; });
  if (!list.length) {
    main.appendChild(h('section', { cls: 'card' }, [h('h2', { text: 'Nothing followed yet' }), h('p', { text: 'Test an idea on real prices or a CSV file, then choose Lock and follow. Pretend money only.' }), btn('Show the demo', '', demo)]));
    return;
  }
  var token = ui.token;
  list.slice().reverse().forEach(function (i) {
    var slot = h('div', {}, h('p', { cls: 'card', text: 'Getting prices...' }));
    main.appendChild(slot);
    dataFor(i.strategy, i.source).then(function (got) { if (token === ui.token && slot.isConnected) { clear(slot); slot.appendChild(followCard(i, got)); } })
      .catch(function (e) { clear(slot); slot.appendChild(h('section', { cls: 'card' }, [h('h2', { text: i.strategy.name }), h('p', { cls: 'warn', text: e.message })])); });
  });
}

/* ---------- settings ---------- */
function openSettings() {
  var k = alpacaKeys(), msg = h('p', { id: 'alpacaMsg', role: 'status', text: k ? 'A key is saved on this device.' : 'No Alpaca key saved.' });
  var id = h('input', { type: 'password', id: 'alpacaId', autocomplete: 'off', spellcheck: 'false' }), sec = h('input', { type: 'password', id: 'alpacaSecret', autocomplete: 'off', spellcheck: 'false' });
  var ai = h('div', { id: 'aiKey' });
  var cost = h('input', { type: 'number', id: 'cost', step: '0.01', min: '0', max: '5', value: state.costPct }), money = h('input', { type: 'number', id: 'cash', step: '100', min: '100', value: state.cash });
  var file = h('input', { type: 'file', id: 'restore', accept: '.json,application/json' });
  var bmsg = h('p', { role: 'status' });
  file.addEventListener('change', function () {
    var f = file.files[0];
    if (!f) return;
    if (f.size > 5e6) { bmsg.textContent = 'That file is too big to be a Proving Ground backup.'; return; }
    f.text().then(function (t) {
      var j; try { j = JSON.parse(t); } catch (e) { j = null; }
      if (!j || (j.app !== 'proving-ground' && j.app !== 'stocksight') || !j.state || j.state.v !== 1) { bmsg.textContent = 'That is not a Proving Ground backup.'; return; }
      var next = D.cleanState(j.state);
      ask('Restore this backup?', 'It replaces your ideas and settings with ' + next.ideas.length + ' saved ideas. Your count of versions tried is kept.', 'Restore', function () {
        next.history = D.mergeHistory(state.history, next.history); state = next; save(); start(); render();
      });
    });
  });
  sheet('Settings', [
    h('h3', { text: 'Claude key (optional)' }), ai,
    h('h3', { text: 'Alpaca key, for real prices' }),
    h('ol', {}, ['Sign up at alpaca.markets with an email address.', 'Open the paper trading account.', 'Generate API keys there.', 'Paste both below. They stay on this device.'].map(function (x) { return h('li', { text: x }); })),
    field('Key ID', id), field('Secret key', sec),
    h('div', { cls: 'row' }, [btn('Save key', 'pri', function () {
      var a = id.value.trim(), b = sec.value.trim();
      if (!/^[A-Za-z0-9]{8,80}$/.test(a) || !/^[A-Za-z0-9\/+]{16,120}$/.test(b)) { msg.textContent = 'Paste both the key ID and the secret.'; return; }
      if (a.slice(0, 2).toUpperCase() === 'AK') { msg.textContent = 'That looks like a live account key. Use a paper account key instead.'; return; }
      mkeys = { id: a, secret: b };
      try { localStorage.setItem(AKEY, JSON.stringify(mkeys)); } catch (e) { /* kept in memory only */ }
      id.value = ''; sec.value = ''; msg.textContent = 'Saved on this device.'; render();
    }), btn('Forget key', 'quiet', function () { mkeys = null; try { localStorage.removeItem(AKEY); } catch (e) { /* nothing stored */ } msg.textContent = 'No Alpaca key saved.'; render(); })]), msg,
    h('h3', { text: 'Pretend money and cost' }), field('Starting pretend cash ($)', money), field('Trading cost each way (%)', cost),
    btn('Save', '', function () {
      var c = +cost.value, m = +money.value;
      if (cost.value !== '' && c >= 0 && c <= 5) state.costPct = c;
      if (m >= 100 && m <= 1e9) state.cash = m;
      cost.value = state.costPct; money.value = state.cash; edited(); save(); render(); say('Saved.');
    }),
    h('h3', { text: 'Backup' }), h('p', { text: 'Ideas, history and settings. No keys and no prices.' }),
    btn('Download a backup', '', function () { download('proving-ground-backup.json', JSON.stringify({ app: 'proving-ground', saved: new Date().toISOString(), state: state }), 'application/json'); }),
    field('Restore from a backup', file), bmsg,
    h('h3', { text: 'About and limits' }),
    h('p', { text: 'Proving Ground tests a trading idea on past daily prices, then tries to prove the result was luck. ' + NOTE }),
    h('ul', {}, ['Past results do not predict the future.', 'Taxes are not counted.', 'Fills at the next day\'s open are assumed.', 'Stops are checked once a day at the close, so a loss can be larger than the number you set.', 'Only companies that still exist are easy to pick, which flatters results.', 'Alpaca data starts in 2016 and misses the 2008 crash.', 'Prices come from your own Alpaca account or file and stay on this device.', 'Not affiliated with Alpaca.'].map(function (x) { return h('li', { text: x }); })),
    h('h3', { text: 'Start over' }),
    btn('Delete everything', 'quiet', function () { ask('Delete everything?', 'Ideas, history, saved prices and the Alpaca key are erased from this device. This cannot be undone.', 'Delete everything', function () {
      try { localStorage.removeItem(KEY); localStorage.removeItem(AKEY); } catch (e) { /* nothing stored */ }
      mkeys = null; D.cacheClear(); state = D.blank(); start(); ui.tab = 'idea'; render();
    }); })
  ]);
  if (window.AppKeys) window.AppKeys.mountSettings(ai); else ai.textContent = 'The key manager did not load. Check your connection.';
}

/* ---------- shell ---------- */
function render() {
  var main = $('view'), y = window.scrollY, active = document.activeElement, mark = null;
  if (active && main.contains(active)) mark = { id: active.id, text: active.tagName === 'BUTTON' ? active.textContent : null, k: active.getAttribute('data-k') };
  var open = [].map.call(main.querySelectorAll('details'), function (d) { return d.open; });
  clear(main);
  ['idea', 'test', 'forward'].forEach(function (t) { $('tab-' + t).setAttribute('aria-current', ui.tab === t ? 'page' : 'false'); });
  ({ idea: ideaTab, test: testTab, forward: forwardTab })[ui.tab](main);
  [].forEach.call(main.querySelectorAll('details'), function (d, i) { if (open[i]) d.open = true; });
  window.scrollTo(0, y);
  if (mark) {
    var el = mark.id ? $(mark.id) : mark.k ? main.querySelector('[data-k="' + mark.k + '"]') : [].filter.call(main.querySelectorAll('button'), function (b) { return b.textContent === mark.text; })[0];
    if (el) el.focus({ preventScroll: true });
  }
}
function go(tab) {
  ui.tab = tab; ui.msg = '';
  if (tab === 'forward') ui.token++;
  render(); window.scrollTo(0, 0);
  var i = ui.draft.id && idea(ui.draft.id);
  if (tab === 'test' && (!ui.run || (ui.run.real && !ui.run.done)) && i && i.tested) runTest();
}
function start() {
  var cur = state.cur && idea(state.cur);
  ui.run = null; ui.notes = null; ui.edit = null; ui.token++;
  ui.draft = cur ? copy(cur) : newDraft('sample', ['SAMPLEB']);
}
document.addEventListener('DOMContentLoaded', function () {
  load(); start();
  ['idea', 'test', 'forward'].forEach(function (t) { $('tab-' + t).addEventListener('click', function () { go(t); }); });
  $('gear').addEventListener('click', openSettings);
  $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeSheet(); });
  document.addEventListener('keydown', function (e) {
    if ($('modal').hidden) return;
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Tab') {
      var f = [].filter.call($('sheet').querySelectorAll('button,input,select,textarea,summary,a[href]'), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  window.addEventListener('appaday:keychange', function () { if (ui.tab === 'idea') render(); });
  render();
});
})();
