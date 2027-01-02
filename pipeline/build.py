#!/usr/bin/env python3
"""Build data.json for the Device Performance dashboard.

usage: python3 pipeline/build.py CHUNK_FILE [CHUNK_FILE ...]
  CHUNK_FILE = saved output of __dv.chunk(i) (tool-result JSON or plain text); all chunks of one run.
Reads pipeline/target.json, prodmap.json, phasing.json, history/*.json. Writes ./data.json and updates prodmap.json
with newly seen product codes.
"""
import json, re, sys, os, collections, datetime
P = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(P)
sys.path.insert(0, P)
import mapper

def load(n): return json.load(open(os.path.join(P, n), encoding='utf-8'))

text = ''
for f in sys.argv[1:]:
    raw = open(f, encoding='utf-8').read()
    try:
        j = json.loads(raw); raw = j[0]['text'] if isinstance(j, list) and j and isinstance(j[0], dict) else raw
    except Exception:
        pass
    if '#END' not in raw: sys.exit(f'chunk file {f} has no #END marker (truncated?)')
    text += raw.split('#END')[0] + '\n'
lines = re.findall(r'(?:(?<=[;"\n])|^)([MSDEKUPXYZNFQIJ]\|[^;"\n]*)', text)
if not lines: sys.exit('no collector lines found')

T = load('target.json'); PM = load('prodmap.json'); PH = load('phasing.json')
keys, pmap = PM['keys'], PM['map']
shops = T['shops']; sidx = {s[0]: i for i, s in enumerate(shops)}

U = {}
meta = None
SKUD = {}; FD = {}; FQ = {}; IPD = {}; JSD = {}; SKUX = collections.defaultdict(list); SKUY = collections.defaultdict(list)
for l in lines:
    a = l.split('|')
    if a[0] == 'M': meta = a
    elif a[0] == 'U': U[a[1]] = a[2]
    elif a[0] == 'P': SKUD[a[1]] = a[2]
    elif a[0] == 'I':
        IPD[a[1] + '|' + a[2]] = [int(float(x)) if x else 0 for x in a[3].split('.')]
    elif a[0] == 'J':
        JSD[a[1] + '|' + a[2]] = [int(float(x)) if x else 0 for x in a[3].split('.')]
    elif a[0] == 'Q':
        FQ.setdefault(a[1], []).append([a[2], a[3], int(float(a[4]))])
    elif a[0] == 'F':
        FD.setdefault(a[1], {})[a[2]] = [int(float(x)) if x else 0 for x in a[3].split('.')]
    elif a[0] == 'Y':
        for e in a[2].split(','):
            v = e.split('~'); sc = '801' + v[0]
            if sc in sidx: SKUY[a[1]] += [sidx[sc]] + [int(float(x)) for x in (v[1:] + ['0', '0', '0'])[:3]]
    elif a[0] == 'X':
        for e in a[2].split(','): SKUX[a[1]].append([int(float(x)) for x in e.split('~')])
if not meta: sys.exit('no M line')
asof, lastbill, mstart = meta[1], meta[2], meta[3]
asd = datetime.date.fromisoformat(asof)

def other_key(desc):
    p = mapper.parse_prod(desc); b = (p[0] if p else 'OTHER') + ' (รุ่นอื่นนอกเป้า)'
    if b not in keys: keys.append(b)
    return keys.index(b)

newmap = {}
for code, desc in U.items():
    if re.search(r'\b(DEMO|DEM|DM)\b', desc.upper()): newmap[code[4:]] = -1; continue
    s = mapper.match(desc)
    newmap[code[4:]] = keys.index(s) if s else other_key(desc)
pmap.update(newmap)

def kidx(k):
    if k.startswith('c'): return newmap.get(k[5:], other_key('H/S,OTHER'))
    k = int(k)
    return k if k >= 0 else other_key('H/S,OTHER')

COLS = ['s','m','tq','tn','pc','as','aq','an','dq','dn','nq','nn','lq','ln','sq','sn','l4q','l4n','w1','w2','w3','w4','n1','n2','n3','n4']
R = collections.defaultdict(lambda: [0.0] * 24)
for shop, sm, tq, tn, pc, ass in T['rows']:
    a = R[(shop, keys.index(sm))]; a[0] += tq; a[1] += tn; a[2] = max(a[2], pc); a[3] = max(a[3], ass)
for shop, k, nq, nn in load('history/prev_by_key.json' if os.path.exists(os.path.join(P,'history/prev_by_key.json')) else 'history/nov_by_key.json')['rows']:
    if shop in sidx: a = R[(shop, k)]; a[8] += nq; a[9] += nn
daily = {}; dailyN = {}; STAFF = collections.defaultdict(lambda: [0] * 11); SNAME = {}
out_sh = collections.Counter()
for l in lines:
    a = l.split('|')
    if a[0] == 'S':
        for e in a[2].split(','):
            k, *v = e.split('~'); v = [float(x) for x in v]; v += [0.0] * (16 - len(v))
            if a[1] not in sidx: out_sh['sale'] += v[0]; continue
            r = R[(a[1], kidx(k))]
            r[4] += v[0]; r[5] += v[1]; r[6] += v[2]; r[7] += v[3]; r[10] += v[4]; r[11] += v[5]
            r[14] += v[6]; r[15] += v[7]
            for i in range(4): r[16 + i] += v[8 + i]; r[20 + i] += v[12 + i]
    elif a[0] == 'K':
        for e in a[2].split(','):
            k, q, sv = e.split('~')
            if a[1] not in sidx: out_sh['stock'] += float(q); continue
            r = R[(a[1], kidx(k))]; r[12] += float(q); r[13] += float(sv)
    elif a[0] == 'D':
        v = [int(x) if x else 0 for x in a[3].split('.')] if len(a) > 3 else []
        daily[(a[1], a[2])] = v + [0] * (asd.day - len(v))
    elif a[0] == 'Z':
        for e in a[2].split(','):
            k, *v = e.split('~'); v = [float(x) for x in v] + [0.0] * (11 - len(v))
            if a[1] in sidx:
                z = STAFF[(k, a[1])]
                for i in range(11): z[i] += v[i]
    elif a[0] == 'N':
        SNAME[a[1]] = (a[2] if len(a) > 2 else '').replace('\ufffd', '').strip() if '\ufffd' not in (a[2] if len(a) > 2 else '') else ''
    elif a[0] == 'E':
        v = [int(x) if x else 0 for x in a[3].split('.')] if len(a) > 3 else []
        dailyN[(a[1], a[2])] = v + [0] * (asd.day - len(v))

DH = 'history/daily_hist.json' if os.path.exists(os.path.join(P, 'history/daily_hist.json')) else 'history/daily_oct_nov.json'
H = load(DH); nh = H['n']
cube = {(s, b): v[:nh] + [0] * asd.day for s, b, v in H['rows']}
for k, v in daily.items():
    cube.setdefault(k, [0] * (nh + asd.day))[nh:nh + asd.day] = v[:asd.day]
cubeN = None
DHN = DH.replace('.json', '_net.json')
if os.path.exists(os.path.join(P, DHN)):
    HN = load(DHN); assert HN['start'] == H['start'] and HN['n'] == nh
    hn = {(s, b): v for s, b, v in HN['rows']}
    cubeN = {k: (hn.get(k, [0] * nh)[:nh] + [0] * asd.day) for k in cube}
    for k, v in hn.items(): cubeN.setdefault(k, v[:nh] + [0] * asd.day); cube.setdefault(k, [0] * (nh + asd.day))
    for k, v in dailyN.items():
        cube.setdefault(k, [0] * (nh + asd.day)); cubeN.setdefault(k, [0] * (nh + asd.day))[nh:nh + asd.day] = v[:asd.day]

sm = T['submodels']
models = []
for k in keys:
    if k in sm: models.append([k, sm[k][0], sm[k][1]])
    else:
        b = k.split(' (')[0]; models.append([k, b, {'IPHONE': 'APPLE IPHONE', 'IPAD': 'APPLE IPAD'}.get(b, 'INTER BRAND')])
rows = [[sidx[s], k, round(a[0], 3), round(a[1]), int(a[2]), int(a[3]), *[int(round(x)) for x in a[4:]]] for (s, k), a in R.items() if s in sidx]
now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) + datetime.timedelta(hours=7)
days_in_month = (datetime.date(asd.year + asd.month // 12, asd.month % 12 + 1, 1) - datetime.timedelta(days=1)).day
out = dict(asof=asof, day=asd.day, days=days_in_month, month=asd.strftime('%b %Y'), mock=False, lastbill=lastbill,
           generated=now.strftime('%Y-%m-%d %H:%M'), phase=PH['phase'], phaseB=PH['phaseB'], weeks=PH['weeks'],
           shops=shops, models=models, cols=COLS, rows=rows,
           sku={'areas': json.load(open(os.path.join(P, 'shops.json'), encoding='utf-8'))['areas'],
                'items': [[c, SKUD.get(c, ''), kidx('c' + c) if pmap.get(c[4:]) is None else (pmap[c[4:]] if pmap[c[4:]] >= 0 else -1), SKUX[c], SKUY[c]] for c in SKUD]},
           staff={'cols': ['code', 'name', 'shop', 'iq', 'in', 'pq', 'pn', 'oq', 'on', 'w1', 'w2', 'w3', 'w4', 'td'],
                  'rows': [[k, SNAME.get(k, ''), sidx[sh], *[int(round(x)) for x in v]] for (k, sh), v in STAFF.items()],
                  'apple': (load('apple_staff.json') if os.path.exists(os.path.join(P, 'apple_staff.json')) else []),
                  'lm': (json.load(open(os.path.join(P, 'history', 'staff_prev.json'))) if os.path.exists(os.path.join(P, 'history', 'staff_prev.json')) else None)} if STAFF else None,
           daily=dict({'start': H['start'], 'n': nh + asd.day, 'rows': [[sidx[s], b, v] for (s, b), v in cube.items() if s in sidx]},
                      **({'net': [cubeN.get((s, b), [0] * (nh + asd.day)) for (s, b), v in cube.items() if s in sidx], 'netUnit': 100} if cubeN else {})),
           src={'target': T['source'],
                'sale': f'TSM Inventory · Daily Sales Report (บ.ไวร์เออ แอนด์ ไวร์เลส) 1–{asd.day} {asd.strftime("%b")} {asd.year} ถึงบิล {lastbill} · H/S + IPAD · เดือนก่อนจากไฟล์ประวัติ',
                'stock': f'Stock Balance Summary By Product (Retail) ณ {asd.day} {asd.strftime("%b")} {asd.year} · ไม่รวมเครื่อง DEMO',
                'phase': PH['src'], 'daily': 'Daily Sales Report 1 ต.ค. 2026 – วันล่าสุด · หน่วยเครื่อง ราย Shop × Brand × วัน'})
if os.path.exists(os.path.join(P, 'focus_pop20.json')):
    out['pop20'] = load('focus_pop20.json'); out['pop20']['daily'] = FD.get('pop20', {}); out['pop20']['sp'] = FQ.get('pop20', [])
IPH_HIST = os.path.join(P, 'history', 'iphone_hist.json')
if os.path.exists(IPH_HIST):
    import datetime as _dt
    ih = json.load(open(IPH_HIST)); st = _dt.date.fromisoformat(ih['start']); ms = _dt.date.fromisoformat(asof[:8] + '01')
    off = (ms - st).days
    def _dec(s): return [int(x) if x else 0 for x in s.split('.')] if s else []
    def _enc(a):
        s = '.'.join(str(v) if v else '' for v in a).rstrip('.'); return s
    def _merge(H, Dm):
        out = {}
        for k, s in H.items():
            a = _dec(s)[:off]; out[k] = a + [0] * (off - len(a))
        for k, a in Dm.items():
            base = out.get(k, [0] * off); out[k] = base[:off] + a
        return {k: _enc(v) for k, v in out.items() if any(v)}
    J = _merge(ih['J'], JSD)
    nm = dict(ih.get('nm', {})); nm.update({k: v for k, v in SNAME.items() if v})
    out['ipst'] = {'start': ih['start'], 'I': _merge(ih['I'], IPD), 'J': J, 'nm': {s.split('|')[0]: nm.get(s.split('|')[0], '') for s in J}}
if os.path.exists(os.path.join(P, 'focus_a08.json')):
    out['a08'] = load('focus_a08.json'); out['a08']['daily'] = FD.get('a08', {}); out['a08']['sp'] = FQ.get('a08', [])
json.dump(out, open(os.path.join(ROOT, 'data.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'keys': keys, 'map': pmap}, open(os.path.join(P, 'prodmap.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
tot = lambda i: sum(r[i] for r in rows)
print(json.dumps({'asof': asof, 'lastbill': lastbill, 'qtyMTD': tot(6), 'netMTD': tot(7), 'qtyToday': tot(8), 'stockQty': tot(14), 'qtyL4W': tot(16),
                  'targetQty': round(tot(2)), 'newProducts': len(newmap), 'outsideTargetShops': dict(out_sh), 'rows': len(rows)}, ensure_ascii=False))
