"""One-time: build history/daily_oct_nov_net.json from __dv.hist('2026-10') and __dv.hist('2026-11') chunk files.
Usage: python3 pipeline/hist_net.py <chunk files for Oct...> -- <chunk files for Nov...>"""
import sys, json, re, os, collections
P = os.path.dirname(os.path.abspath(__file__))
def lines(files):
    out = []
    for f in files:
        t = open(f, encoding='utf-8').read()
        for m in re.finditer(r'[HDE]\|[^;"\\]+', t): out.append(m.group(0))
    return out
a = sys.argv[1:]; i = a.index('--'); months = [a[:i], a[i + 1:]]
H = json.load(open(os.path.join(P, 'history/daily_oct_nov.json'), encoding='utf-8'))
rows = collections.defaultdict(lambda: [0] * H['n']); off = 0; chk = {}
for files in months:
    L = lines(files); h = [l for l in L if l.startswith('H|')][0].split('|'); nd = int(h[2]); q = 0
    for l in L:
        p = l.split('|')
        if p[0] == 'E':
            v = [int(x) if x else 0 for x in p[3].split('.')] if len(p) > 3 else []
            for j, x in enumerate(v): rows[(p[1], p[2])][off + j] += x
        elif p[0] == 'D': q += sum(int(x) if x else 0 for x in (p[3].split('.') if len(p) > 3 else []))
    chk[h[1]] = q; off += nd
assert off == H['n'], (off, H['n'])
hq = collections.Counter()
for s, b, v in H['rows']: hq['2026-10'] += sum(v[:31]); hq['2026-11'] += sum(v[31:])
print('qty from hist runs', chk, 'qty in existing history', dict(hq))
json.dump({'start': H['start'], 'n': H['n'], 'unit': 100, 'rows': [[s, b, v] for (s, b), v in rows.items()]},
          open(os.path.join(P, 'history/daily_oct_nov_net.json'), 'w'), separators=(',', ':'))
print('rows', len(rows), 'net total (x100 baht)', sum(sum(v) for v in rows.values()))
