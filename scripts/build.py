#!/usr/bin/env python3
"""Assemble Proving Ground (AppADay 238). usage: python3 scripts/build.py  (writes index.html)"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..')
def read(n):
    with open(os.path.join(HERE, n), encoding='utf-8') as f: return f.read()
def check(name, t):
    bad = [i + 1 for i, l in enumerate(t.split('\n')) if any(ord(c) > 126 or (ord(c) < 32 and c != '\t') for c in l)]
    if bad: sys.exit(name + ': non-ASCII on lines ' + str(bad[:8]))
    if re.search(r'claude-(opus|sonnet|haiku|fable)-\d', t): sys.exit(name + ': model id found')
    for banned in ('roundRect(', '.ellipse(', '.remove()'):
        if banned in t: sys.exit(name + ': forbidden API ' + banned)
    if re.search(r'(?<![A-Za-z_])(confirm|alert|prompt)\(', t): sys.exit(name + ': browser dialog found')
t = read('template.html')
reps = {'/*CSS*/': read('style.css'), '/*CORE*/': read('core.js'), '/*DATA*/': read('data.js'), '/*AI*/': read('ai.js'), '/*APP*/': read('app.js')}
for k, v in reps.items():
    assert t.count(k) == 1, k
    assert '</script' not in v, k
t = re.sub('|'.join(re.escape(k) for k in reps), lambda m: reps[m.group(0)].rstrip(), t)
check('index.html', t)
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8') as f: f.write(t)
print('wrote index.html', len(t.encode()), 'bytes')
