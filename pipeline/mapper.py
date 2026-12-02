import re,json,os
_T=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'target.json')))
SM=[[k,v[0],v[1]] for k,v in _T['submodels'].items()]
BR={'IPH':'IPHONE','SS':'SAMSUNG','OPPO':'OPPO','VIVO':'VIVO','XIAOMI':'XIAOMI','HONOR':'HONOR','HUAWEI':'HUAWEI','REALME':'REALME','INFINIX':'INFINIX','TECNO':'TECNO','ALLDOCUBE':'ALLDOCUBE','ADC':'ALLDOCUBE'}
NET={'5G','4G','LTE','WIFI','CELL','WI-FI','WI-FI+CELLULAR','WIFI+CELLULAR'}
def comp(s):return re.sub(r'[^A-Z0-9+]','',s.upper())
def parse_prod(d):
    f=[x.strip() for x in d.split(',')]
    if f[0]=='IPAD':
        brand='IPAD';rest=f[1:]
    else:
        rest=f[1:]
        h=rest[0].split(' ')
        if h[0] in BR: brand=BR[h[0]];rest=[' '.join(h[1:])]+rest[1:] if len(h)>1 else rest[1:]
        else: return None
    model=[];net='';sto='';ram=''
    for x in rest:
        xu=x.upper().replace('+',' + ') if False else x.upper()
        m=re.search(r'(\d+)\s*[/+]\s*(\d+)\s*(GB|TB)?',xu)
        m2=re.fullmatch(r'(\d+)(GB|TB)',xu.replace(' ',''))
        if m: sto=m.group(2)+('TB' if m.group(3)=='TB' else '');ram=m.group(1);continue
        if m2: sto=m2.group(1)+('TB' if m2.group(2)=='TB' else '');continue
        if xu in NET: net=xu;continue
        if re.fullmatch(r'\d{2,4}',xu) and int(xu)>=32 and brand!='IPAD' and model: sto=xu;continue
        if re.fullmatch(r'\d+',xu) and brand=='IPAD' and not model: model.append(xu);continue
        if sto or net: break
        # model tokens may include embedded net/storage like '16 5G' or '600 5G'
        tok=xu
        m3=re.search(r'\b(5G|4G)\b',tok)
        if m3: net=m3.group(1);tok=re.sub(r'\b(5G|4G)\b','',tok)
        model.append(tok)
    return brand,comp(' '.join(model)),net,sto,ram
def parse_sm(s,b):
    u=s.upper()
    u=re.sub(r'^(IPHONE|IPAD|HONOR|HUAWEI|INFINIX|OPPO|REALME|TECNO|VIVO|XIAOMI|ALLDOCUBE|GALAXY|REDMI)\b',lambda m:'' if m.group(1) not in('GALAXY','REDMI') else m.group(1),u).strip()
    rm=re.search(r'(\d+)/\d+(GB|TB)\s*$',u);ram=rm.group(1) if rm else '';sto=re.search(r'(\d+)(GB|TB)\s*$',u);sto=(sto.group(1)+('TB' if sto.group(2)=='TB' else '')) if sto else ''
    u=re.sub(r'(\d+/)?\d+(GB|TB)\s*$','',u)
    net=''
    for n in ['WI-FI+CELLULAR','WIFI+CELLULAR','WI-FI','WIFI','5G','4G','LTE']:
        if re.search(r'(^|\s)'+re.escape(n)+r'(\s|$)',u): net=net or n;u=re.sub(r'(^|\s)'+re.escape(n)+r'(\s|$)',' ',u)
    net={'WI-FI':'WIFI','WI-FI+CELLULAR':'CELL','WIFI+CELLULAR':'CELL'}.get(net,net)
    return b,comp(u),net,sto,ram
SMP=[(s,*parse_sm(s,b)) for s,b,c in SM]
ALIAS={'RMNOTE':'REDMINOTE','S25ULT':'S25ULTRA','S26ULT':'S26ULTRA','FINDX':'FINDX','PROMAX':'PROMAX'}
def norm(b,m):
    m=m.replace('ULT','ULTRA').replace('ULTRARA','ULTRA')
    if b=='SAMSUNG' and not m.startswith('GALAXY'): m='GALAXY'+m
    if b=='IPHONE': m=m
    m=m.replace('NOTE17PM','NOTE17PROMAX').replace('NOTE17P','NOTE17PRO').replace('NOTE17PROROMAX','NOTE17PROMAX').replace('NOTE17PRORO','NOTE17PRO')
    m=m.replace('POP20C','POP20')
    m=m.replace('V80LITE','V80LITE').replace('V70FE','V70FE')
    if b=='IPAD':
        m=m.replace('A1611','11A16').replace('AIR(M4)11','AIR11M4').replace('AIRM411','AIR11M4')
    return m
def match(desc):
    p=parse_prod(desc)
    if not p:return None
    b,m,net,sto,ram=p;m=norm(b,m)
    if b=='IPAD':
        c=[x for x in SMP if x[1]=='IPAD' and norm('IPAD',x[2])==m and x[4]==sto and (x[3]==('CELL' if net=='CELL' else 'WIFI'))]
    else:
        c=[x for x in SMP if x[1]==b and norm(b,x[2])==m and x[4]==sto and (not x[3] or not net or x[3]==net or {x[3],net}<= {'4G','LTE'})]
        if not c and b=='HUAWEI' and not sto: c=[x for x in SMP if x[1]==b and norm(b,x[2])==m]
        if len(c)>1 and ram: c=[x for x in c if x[5]==ram] or c
        if len(c)>1: c=[x for x in c if x[3]==net] or c
    if not c:  # same model family, other storage (e.g. 1TB) -> nearest target row of that family
        fam=[x for x in SMP if x[1]==b and norm(b,x[2])==m and (b!='IPAD' or x[3]==('CELL' if net=='CELL' else 'WIFI'))]
        if fam:
            def sz(v):
                v=v or '0';return int(v[:-2])*1024 if v.endswith('TB') else int(v)
            fam.sort(key=lambda x:sz(x[4]));c=[fam[-1]]
    return c[0][0] if c else None
