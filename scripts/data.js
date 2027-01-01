/* Prices and saved state. No DOM. fetch, storage and clock are passed in, so node can test it. */
(function (root) {
'use strict';
var H = typeof module !== 'undefined' && module.exports ? require('./core.js') : root.ProvingGroundCore;
var ALPACA = 'https://data.alpaca.markets/v2/stocks/bars';
var SOURCES = ['sample', 'alpaca', 'csv'];
var MAX_IDEAS = 30;
function num(x) { return typeof x === 'number' && isFinite(x); }
function toRows(b) { return (b && Array.isArray(b.d)) ? b.d.map(function (d, i) { return { d: d, o: b.o[i], c: b.c[i] }; }) : []; }

/* ---------- CSV ---------- */
function splitLine(l) {
  var out = [], cur = '', q = false, i, ch;
  for (i = 0; i < l.length; i++) {
    ch = l.charAt(i);
    if (q) { if (ch === '"') { if (l.charAt(i + 1) === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map(function (s) { return s.trim(); });
}
function isoDate(s) {
  var m = /^(\d{4})-(\d\d?)-(\d\d?)/.exec(s), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else { m = /^(\d\d?)\/(\d\d?)\/(\d{4})/.exec(s); if (!m) return null; y = +m[3]; mo = +m[1]; d = +m[2]; }
  var t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}
function money(s) { s = String(s === undefined ? '' : s).replace(/[$,\s]/g, ''); return /^\d*\.?\d+(e-?\d+)?$/i.test(s) ? +s : NaN; }
function symbolFromName(name) {
  var s = String(name || '').replace(/\.[^.]*$/, '').split(/[ _(]/)[0].toUpperCase().replace(/[^A-Z0-9.\-]/g, '').slice(0, 10);
  return /^[A-Z]/.test(s) && s.indexOf('SAMPLE') !== 0 ? s : 'MYFILE';
}
function parseCSV(text) {
  var lines = String(text || '').replace(/^\ufeff/, '').split(/\r\n|\n|\r/).filter(function (l) { return l.trim(); });
  if (lines.length < 2) return { ok: false, error: 'That file has no rows.' };
  if (lines.length > 30001) return { ok: false, error: 'That file is too long. Use at most 30,000 days.' };
  var head = splitLine(lines[0]).map(function (h) { return h.toLowerCase().replace(/[^a-z]/g, ''); });
  var id = head.indexOf('date'), io = head.indexOf('open'), ic = head.indexOf('close'), ia = head.indexOf('adjclose');
  if (id < 0 || io < 0 || ic < 0) return { ok: false, error: 'The file needs columns named Date, Open and Close.' };
  var rows = lines.slice(1).map(function (l) {
    var f = splitLine(l), o = money(f[io]), c = money(f[ic]), a = ia >= 0 ? money(f[ia]) : NaN;
    if (ia >= 0) { o = o * a / c; c = a; }
    return { d: isoDate(f[id] || ''), o: o, c: c };
  });
  var bars = H.cleanBars(rows.filter(function (r) { return r.d; }));
  var dropped = rows.length - bars.d.length;
  if (bars.d.length < 2) return { ok: false, error: 'No usable rows. Dates should look like 2024-01-31 or 1/31/2024.' };
  return { ok: true, bars: bars, rows: rows.length, dropped: dropped, from: bars.d[0], to: bars.d[bars.d.length - 1], jumps: H.jumps(bars, 40) };
}

/* ---------- Alpaca ---------- */
function nyNow(date) {
  var p = {};
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
  return { date: p.year + '-' + p.month + '-' + p.day, minutes: (+p.hour % 24) * 60 + +p.minute };
}
function parseBars(json, symbol) {
  var list = json && json.bars && Array.isArray(json.bars[symbol]) ? json.bars[symbol] : [];
  return list.map(function (b) { return { d: String(b && b.t || '').slice(0, 10), o: b && b.o, c: b && b.c }; });
}
function dropToday(rows, date) {
  var ny = nyNow(date);
  return rows.filter(function (r) { return r.d < ny.date || (r.d === ny.date && ny.minutes >= 16 * 60 + 30); });
}
function fail(code, text) { var e = new Error(text); e.code = code; return e; }
function fetchAlpaca(symbol, keys, feed, io) { // io: {fetch, now, sleep} -> Promise {bars, feed}
  var now = io.now || new Date(), sleep = io.sleep || function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var end = new Date(now.getTime() - 16 * 60000).toISOString().replace(/\.\d+Z$/, 'Z');
  async function one(url) {
    var tries = 0;
    for (;;) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl && setTimeout(function () { ctl.abort(); }, 20000), res, body;
      try {
        res = await io.fetch(url, { headers: { 'APCA-API-KEY-ID': keys.id, 'APCA-API-SECRET-KEY': keys.secret }, signal: ctl ? ctl.signal : undefined });
        body = res.ok ? await res.json() : null;
      } catch (e) { throw fail('network', 'This browser could not reach Alpaca. Check your connection, or use a CSV file instead.'); }
      finally { if (timer) clearTimeout(timer); }
      if (res.ok) return body;
      if (res.status === 429 && tries < 2) { tries++; await sleep(2000 * tries); continue; }
      if (res.status === 401) throw fail('key', 'Alpaca did not accept that key.');
      if (res.status === 403) throw fail('feed', 'Alpaca would not share these prices with this key.');
      if (res.status === 429) throw fail('busy', 'Alpaca asked us to slow down. Try again in a minute.');
      if (res.status === 400 || res.status === 404 || res.status === 422) throw fail('none', 'No prices found for ' + symbol + '.');
      throw fail('server', 'Alpaca had a problem (error ' + res.status + '). Try again later.');
    }
  }
  async function all(f) {
    var rows = [], token = null, pages = 0;
    do {
      var url = ALPACA + '?symbols=' + encodeURIComponent(symbol) + '&timeframe=1Day&start=2016-01-01&end=' + encodeURIComponent(end) +
        '&limit=10000&adjustment=all&feed=' + f + '&sort=asc' + (token ? '&page_token=' + encodeURIComponent(token) : '');
      var j = await one(url);
      rows = rows.concat(parseBars(j, symbol));
      token = j && j.next_page_token;
    } while (token && ++pages < 20);
    var bars = H.cleanBars(dropToday(rows, now));
    if (!bars.d.length) throw fail('none', 'No prices found for ' + symbol + '.');
    return { bars: bars, feed: f };
  }
  var first = feed === 'iex' ? 'iex' : 'sip';
  return all(first).catch(function (e) { if (e.code === 'feed' && first === 'sip') return all('iex'); throw e; });
}

/* ---------- price cache: IndexedDB, or memory when blocked ---------- */
var mem = {}, dbp = null;
function db() {
  if (!dbp) dbp = new Promise(function (res) {
    try {
      var r = indexedDB.open('appaday238', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('bars'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { res(null); };
    } catch (e) { res(null); }
  });
  return dbp;
}
function tx(mode, fn) {
  return db().then(function (d) {
    if (!d) return undefined;
    return new Promise(function (res) {
      try { var t = d.transaction('bars', mode), q = fn(t.objectStore('bars')); t.oncomplete = function () { res(q && q.result); }; t.onerror = t.onabort = function () { res(undefined); }; }
      catch (e) { res(undefined); }
    });
  });
}
function cacheGet(key) {
  return tx('readonly', function (s) { return s.get(key); }).then(function (v) {
    v = v || mem[key];
    if (!v || !v.bars) return null;
    return { bars: H.cleanBars(toRows(v.bars)), feed: v.feed === 'iex' || v.feed === 'sip' ? v.feed : null, at: num(v.at) ? v.at : 0 };
  });
}
function cachePut(key, val) { mem[key] = val; return tx('readwrite', function (s) { return s.put(val, key); }); }
function cacheClear() { mem = {}; return tx('readwrite', function (s) { return s.clear(); }); }

/* ---------- saved state ---------- */
function blank() { return { v: 1, cash: 10000, costPct: 0.05, feed: null, cur: null, ideas: [], history: {} }; }
var CODES = ['too-few', 'luck', 'fragile', 'unseal', 'faded', 'held-up'];
var DATE = /^\d{4}-\d\d-\d\d$/;
function cleanTested(t) {
  if (!t || CODES.indexOf(t.verdict) < 0) return null;
  return { at: num(t.at) ? t.at : 0, verdict: t.verdict };
}
function cleanLock(l) {
  if (!l || !DATE.test(l.lockDate) || !Array.isArray(l.pastEquity) || l.pastEquity.length > 30000) return null;
  if (!l.pastEquity.every(function (x) { return num(x) && x > 0; })) return null;
  var p = l.past || {};
  return { at: num(l.at) ? l.at : 0, lockDate: l.lockDate, cash: num(l.cash) && l.cash > 0 ? l.cash : 10000, costPct: num(l.costPct) && l.costPct >= 0 && l.costPct <= 5 ? l.costPct : 0.05,
    pastEquity: l.pastEquity.slice(), demo: l.demo === true, past: { verdict: CODES.indexOf(p.verdict) >= 0 ? p.verdict : 'too-few' } };
}
function cleanState(raw) {
  var s = blank(), ids = {};
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return s;
  if (num(raw.cash) && raw.cash >= 100 && raw.cash <= 1e9) s.cash = raw.cash;
  if (num(raw.costPct) && raw.costPct >= 0 && raw.costPct <= 5) s.costPct = raw.costPct;
  if (raw.feed === 'sip' || raw.feed === 'iex') s.feed = raw.feed;
  (Array.isArray(raw.ideas) ? raw.ideas : []).forEach(function (i) {
    if (!i || s.ideas.length >= MAX_IDEAS || typeof i.id !== 'string' || !/^[a-z0-9]{1,20}$/.test(i.id) || ids[i.id]) return;
    var c = H.cleanStrategy(i.strategy);
    if (!c.ok || SOURCES.indexOf(i.source) < 0) return;
    var sample = c.strategy.symbols.filter(function (x) { return x.indexOf('SAMPLE') === 0; }).length;
    if (sample !== (i.source === 'sample' ? c.strategy.symbols.length : 0)) return;
    ids[i.id] = 1;
    s.ideas.push({ id: i.id, source: i.source, text: String(i.text || '').slice(0, 500), strategy: c.strategy, made: num(i.made) ? i.made : 0, tested: cleanTested(i.tested), lock: cleanLock(i.lock) });
  });
  if (ids[raw.cur]) s.cur = raw.cur;
  var hist = raw.history && typeof raw.history === 'object' ? raw.history : {};
  Object.keys(hist).forEach(function (k) {
    if (!/^[A-Z0-9.,\-]+\|(sample|alpaca|csv)$/.test(k)) return;
    var h = hist[k] || {};
    s.history[k] = { cut: DATE.test(h.cut) ? h.cut : null,
      tries: (Array.isArray(h.tries) ? h.tries : []).filter(function (x, i, a) { return typeof x === 'string' && x.length < 2000 && a.indexOf(x) === i; }),
      opened: (Array.isArray(h.opened) ? h.opened : []).filter(function (o) { return o && typeof o.key === 'string'; }).map(function (o) { return { key: o.key, at: num(o.at) ? o.at : 0 }; }) };
  });
  return s;
}
function mergeHistory(a, b) { // restoring a backup never lowers the count of tries or forgets an opening
  var out = cleanState({ v: 1, history: a }).history;
  Object.keys(b).forEach(function (k) {
    var x = out[k], y = b[k];
    if (!x) { out[k] = y; return; }
    x.cut = x.cut || y.cut;
    y.tries.forEach(function (t) { if (x.tries.indexOf(t) < 0) x.tries.push(t); });
    y.opened.forEach(function (o) { if (!x.opened.some(function (p) { return p.key === o.key; })) x.opened.push(o); });
    x.opened.sort(function (p, q) { return p.at - q.at; });
  });
  return out;
}
function historyFor(state, symbols, source) {
  var k = symbols.slice().sort().join(',') + '|' + source;
  return state.history[k] || (state.history[k] = { cut: null, tries: [], opened: [] });
}
function recordTry(h, key) { if (h.tries.indexOf(key) < 0) h.tries.push(key); return h.tries.length; }
function toRatios(eq) { return eq.map(function (x, i) { return i ? Math.round(x / eq[i - 1] * 1e6) / 1e6 : 1; }); }
function fromRatios(r) { var v = 1; return r.map(function (x) { v *= x; return v; }); }

var api = { SOURCES: SOURCES, MAX_IDEAS: MAX_IDEAS, parseCSV: parseCSV, symbolFromName: symbolFromName, nyNow: nyNow, parseBars: parseBars, dropToday: dropToday, fetchAlpaca: fetchAlpaca,
  cacheGet: cacheGet, cachePut: cachePut, cacheClear: cacheClear, blank: blank, cleanState: cleanState, mergeHistory: mergeHistory, historyFor: historyFor, recordTry: recordTry, toRatios: toRatios, fromRatios: fromRatios };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ProvingGroundData = api;
})(typeof window !== 'undefined' ? window : this);
