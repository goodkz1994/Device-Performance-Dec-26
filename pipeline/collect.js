/* Device Performance · in-page collector for TSM Inventory (inv.true.th)
   Run on: http://inv.true.th/inventory/?menu=re/reports&param=daily_sales&shop_code=80100805&queue_id=_&channel=INTRANET
   Usage (javascript tool, top-level await):
     const s=await (await fetch('https://goodkz1994.github.io/Device-Performance-Dec-26/pipeline/collect.js?'+Date.now())).text(); eval(s);
     await __dv.run()            // -> {asof,lastbill,chunks,...}
     __dv.chunk(0) ... chunk(n-1) // each returns ['#P<i>', lines..., '#END', padding...]  (padding makes the tool persist the output to a file)
   Output lines (joined by ';' inside strings):
     M|asof|lastbill|monthStart
     S|shop|key~aq~an~dq~dn~lq~ln~l4q~l4n~w1~w2~w3~w4~n1~n2~n3~n4,...  (l4 = last 28 days incl. today; wN/nN = qty/net in 8779 week N of this month; trailing zeros dropped)   key = prodmap index, or c<code> for products not in prodmap
     D|shop|brand|q1.q2....          daily qty for days 1..today of the month
     E|shop|brand|n1.n2....          daily net amount in hundreds of baht (rounded)
   __dv.hist('2026-11') -> same packing, D and E lines only for that whole month (one-time history)
     K|shop|key~sq~sv,...            stock (net balance) excluding DEMO, shops 801xxxxx
     U|code|description              products not in prodmap (sales or stock)
     P|code|description              every SKU with stock or sales (MAT level)
     X|code|area~sq~sv~aq~an~l4q~nShopsWithStock,...   SKU x area (area index from shops.json)
     Y|code|shop5~sq~aq~l4q,...      SKU x shop (shop5 = shop code without leading 801, target shops only)
     Z|shop|sale~iq~in~pq~pn~oq~on~w1~w2~w3~w4~td,...   MTD device sales per salesperson (i=iPhone p=iPad o=other device; wN = iPhone qty per 8779 week; td = iPhone today)
     N|sale|name                     salesperson name (SALE_NAME)
*/
window.__dv=(function(){
  const PAGES='https://goodkz1994.github.io/Device-Performance-Dec-26/pipeline/';
  const BR={IPH:'IPHONE',SS:'SAMSUNG',ADC:'ALLDOCUBE'};
  const OK=new Set(['SAMSUNG','OPPO','VIVO','XIAOMI','HONOR','HUAWEI','REALME','INFINIX','TECNO','ALLDOCUBE','IPHONE']);
  const brand=d=>{const f=d.split(',');if(f[0]==='IPAD')return 'IPAD';const t=(f[1]||'').split(' ')[0].toUpperCase();const b=BR[t]||t;return OK.has(b)?b:'OTHER'};
  const ipm=d=>{const m=/^H\/S,IPH\s*([^,]+)/i.exec(d);return m?m[1].replace(/\s+/g,'').toUpperCase():null};
  const FOCI={pop20:/^H\/S,TECNO,POP ?20/i,a08:/^H\/S,SS,GALAXY A08,4G,4\/64/i};const FOCUS={test:d=>Object.values(FOCI).some(r=>r.test(d))};const fkey=d=>Object.keys(FOCI).find(k=>FOCI[k].test(d));
  const isDev=d=>{const p=d.split(',')[0];return p==='H/S'||p==='IPAD'};
  function parse(t){const out=[];let row=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c=='"'){if(t[i+1]=='"'){f+='"';i++}else q=false}else f+=c}else if(c=='"')q=true;else if(c==','){row.push(f);f=''}else if(c=='\n'){row.push(f.replace(/\r$/,''));out.push(row);row=[];f=''}else f+=c}if(f||row.length){row.push(f);out.push(row)}return out}
  const ddmmyyyy=d=>String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear();
  const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  function billParse(s){const m=s.match(/^(\d+)\/(\d+)\/(\d{4})\s+(\d+):(\d+):(\d+)\s*(AM|PM)?/i);if(!m)return null;let h=+m[4];if(m[7]){const pm=m[7].toUpperCase()==='PM';if(pm&&h<12)h+=12;if(!pm&&h===12)h=0}return{d:new Date(+m[3],+m[1]-1,+m[2]),hm:String(h).padStart(2,'0')+':'+m[5]}}
  function templateUrl(){
    if(typeof ExecReport!=='function'||typeof ShowReportDialog!=='function')throw new Error('Open the TSM daily_sales report page first');
    const c=document.getElementById('tex_company');if(c)c.value='1003';
    const orig=ShowReportDialog;let U=null;window.ShowReportDialog=ShowReportDialog=function(cap,u){U=(user.report_url||'')+u};
    try{ExecReport(true)}finally{window.ShowReportDialog=ShowReportDialog=orig}
    if(!U)throw new Error('Could not build report URL');return new URL(U,location.href)}
  let OUT=null;
  async function run(asofStr){
    const meta=await (await fetch(PAGES+'prodmap.json?'+Date.now())).json();
    const MAP=meta.map,KEYS=meta.keys;const SHP=await (await fetch(PAGES+'shops.json?'+Date.now())).json();const SA=SHP.shops;const X={},XP={},Y={};
    const xk=(code,shop)=>{const a=SA[shop];if(a===undefined)return null;const k=code+'|'+a;return X[k]||(X[k]=[0,0,0,0,0,0])};
    const yk=(code,shop)=>{if(SA[shop]===undefined)return null;const k=code+'|'+shop;return Y[k]||(Y[k]=[0,0,0])};
    const today=asofStr?new Date(asofStr+'T00:00:00'):new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());
    const ms=new Date(today.getFullYear(),today.getMonth(),1);const lw=new Date(today);lw.setDate(lw.getDate()-7);const l4=new Date(today);l4.setDate(l4.getDate()-27);
    const from=l4<ms?l4:ms;const nd=today.getDate();
    const base=templateUrl();
    const u=new URL(base);u.searchParams.set('report','daily_sales');u.searchParams.set('company','1003');u.searchParams.set('date_from',ddmmyyyy(from));u.searchParams.set('date_to',ddmmyyyy(today));u.searchParams.set('csv','1');
    const R=parse(new TextDecoder('windows-874').decode(await (await fetch(u.toString(),{credentials:'include'})).arrayBuffer()));const H=R.shift();const ix=n=>H.indexOf(n);
    const S={},Dc={},Dn={},U={},LWB=[],Z={},NM={},FC={},FS={},IPX={},JSX={};let last='00:00',n=0;
    const keyOf=(code,d)=>{const k=MAP[code.slice(4)];if(k===undefined){U[code]=d;return 'c'+code}return k};
    for(const x of R){if(x.length<H.length)continue;const d=x[ix('DESCRIPTION')];if(!isDev(d)||/\b(DEMO|DEM|DM)\b/i.test(d))continue;const b=billParse(x[ix('BILL_DATE')]);if(!b)continue;
      const sg=x[ix('ORDER_STATUS')]==='CreditNote'?-1:1;const q=sg*(+x[ix('QTY')]),v=sg*(+x[ix('NET_AMOUNT')]);const shop=x[ix('SHOP_CODE')];const code=x[ix('PRODUCT_CODE')];
      const isM=b.d>=ms&&b.d<=today,isT=ymd(b.d)===ymd(today),isL=ymd(b.d)===ymd(lw),is4=b.d>=l4&&b.d<=today;
      if(!isM&&!isL&&!is4)continue;const k=keyOf(code,d);
      const sk=shop+'|'+k;const a=S[sk]||(S[sk]=new Array(16).fill(0));if(is4){a[6]+=q;a[7]+=v}
      if(is4||isM){const xa=xk(code,shop);if(xa){XP[code]=d;if(is4)xa[4]+=q;if(isM){xa[2]+=q;xa[3]+=v}}const ya=yk(code,shop);if(ya){if(isM)ya[1]+=q;if(is4)ya[2]+=q}}
      if(isL)LWB.push([shop,k,q,v,b.hm]);
      if(!isM)continue;n++;a[0]+=q;a[1]+=v;if(SA[shop]!==undefined){const sc=(x[ix('SALE_CODE')]||'').trim()||'-';NM[sc]=(x[ix('SALE_NAME')]||'').trim();const zk=shop+'|'+sc,z=Z[zk]||(Z[zk]=new Array(11).fill(0)),c3=/^H\/S,IPH/.test(d)?0:/^IPAD/.test(d)?2:4;z[c3]+=q;z[c3+1]+=v;if(c3===0){const dd=b.d.getDate();z[dd<=8?6:dd<=15?7:dd<=22?8:9]+=q;if(isT)z[10]+=q}}{const dd=b.d.getDate(),wi=dd<=8?0:dd<=15?1:dd<=22?2:3;a[8+wi]+=q;a[12+wi]+=v}if(isT){a[2]+=q;a[3]+=v;if(b.hm>last)last=b.hm}
      {const mt=ipm(d);if(mt){const di=b.d.getDate()-1,ik=shop+'|'+mt,ia=IPX[ik]||(IPX[ik]=new Array(nd).fill(0));ia[di]+=q;const sc=(x[ix('SALE_CODE')]||'').trim().replace(/[~,;|]/g,'')||'-';if(!NM[sc])NM[sc]=(x[ix('SALE_NAME')]||'').trim();const jk=sc+'|'+shop,ja=JSX[jk]||(JSX[jk]=new Array(nd).fill(0));ja[di]+=q}}
      if(FOCUS.test(d)){const fk=fkey(d)+'|'+shop,f=FC[fk]||(FC[fk]=new Array(nd).fill(0));f[b.d.getDate()-1]+=q;const qk=fk+'|'+((x[ix('SALE_CODE')]||'').trim().replace(/[~,;|]/g,'')||'-');FS[qk]=(FS[qk]||0)+q}
      const dk=shop+'|'+brand(d);const c=Dc[dk]||(Dc[dk]=new Array(nd).fill(0));c[b.d.getDate()-1]+=q;const cn=Dn[dk]||(Dn[dk]=new Array(nd).fill(0));cn[b.d.getDate()-1]+=v}
    for(const [shop,k,q,v,hm] of LWB){if(hm>last)continue;const sk=shop+'|'+k;const a=S[sk]||(S[sk]=new Array(16).fill(0));a[4]+=q;a[5]+=v}
    // stock
    const su=new URL(base);for(const k of [...su.searchParams.keys()])su.searchParams.delete(k);
    for(const [k,v] of Object.entries({report:'stock_balance_summary_by_product_report',category:'All',product:'All',shop:'All',shop_name:'',price:'>=0',qty:'>0',user:base.searchParams.get('user')||'',csv:'1'}))su.searchParams.set(k,v);
    const st=(await (await fetch(su.toString(),{credentials:'include'})).text()).split(/\r?\n/);const K={};
    for(const l of st){if(!l.startsWith('"801'))continue;const f=l.slice(1,-1).split('","');if(f.length<10)continue;const d=f[3];if(!isDev(d))continue;const q=+f[9];if(!(q>0))continue;
      if(/\b(DEMO|DEM|DM)\b/i.test(d))continue;const k=keyOf(f[2],d);if(k===-1)continue;{const xa=xk(f[2],f[0]);if(xa){XP[f[2]]=d;xa[0]+=q;xa[1]+=q*(+f[5]||0);xa[5]+=1}const ya=yk(f[2],f[0]);if(ya)ya[0]+=q}const kk=f[0]+'|'+k;const a=K[kk]||(K[kk]=[0,0]);a[0]+=q;a[1]+=q*(+f[5]||0)}
    const lines=['M|'+ymd(today)+'|'+last+'|'+ymd(ms)];
    const grp=(obj,tag)=>{const by={};for(const [k,a] of Object.entries(obj)){const [sh,kk]=k.split('|');(by[sh]=by[sh]||[]).push(kk+'~'+(tag==='S'?a.map(Math.round).join('~').replace(/(~0)+$/,''):a.map(Math.round).join('~')))}
      const per=tag==='S'?10:25;for(const [sh,arr] of Object.entries(by))for(let i=0;i<arr.length;i+=per)lines.push(tag+'|'+sh+'|'+arr.slice(i,i+per).join(','))};
    grp(S,'S');
    {const by={};for(const [k,a] of Object.entries(Z)){const [sh,sc]=k.split('|');(by[sh]=by[sh]||[]).push(sc.replace(/[~,;|]/g,'')+'~'+a.map(Math.round).join('~').replace(/(~0)+$/,''))}for(const [sh,arr] of Object.entries(by))for(let i=0;i<arr.length;i+=12)lines.push('Z|'+sh+'|'+arr.slice(i,i+12).join(','));
     for(const [c,nm] of Object.entries(NM))lines.push('N|'+c.replace(/[~,;|]/g,'')+'|'+nm.replace(/[;|"]/g,' '))}
    for(const [k,q] of Object.entries(FS))lines.push('Q|'+k+'|'+q);
    for(const [k,a] of Object.entries(IPX))lines.push('I|'+k+'|'+a.map(v=>v||'').join('.').replace(/\.+$/,''));
    for(const [k,a] of Object.entries(JSX))lines.push('J|'+k+'|'+a.map(v=>v||'').join('.').replace(/\.+$/,''));
    for(const [k,a] of Object.entries(FC))lines.push('F|'+k+'|'+a.map(v=>v||'').join('.').replace(/\.+$/,''));
    for(const [k,a] of Object.entries(Dc))lines.push('D|'+k+'|'+a.map(v=>v||'').join('.').replace(/\.+$/,''));
    for(const [k,a] of Object.entries(Dn))lines.push('E|'+k+'|'+a.map(v=>Math.round(v/100)||'').join('.').replace(/\.+$/,''));
    grp(K,'K');
    for(const [c,d] of Object.entries(U))lines.push('U|'+c+'|'+d.replace(/[;|"]/g,' '));
    {const by={};for(const [k,a] of Object.entries(X)){const [c,ar]=k.split('|');(by[c]=by[c]||[]).push(ar+'~'+a.map(Math.round).join('~'))}
     for(const [c,arr] of Object.entries(by)){lines.push('P|'+c+'|'+(XP[c]||'').replace(/[;|"]/g,' '));for(let i=0;i<arr.length;i+=25)lines.push('X|'+c+'|'+arr.slice(i,i+25).join(','))}}
    {const by={};for(const [k,a] of Object.entries(Y)){if(!a[0]&&!a[1]&&!a[2])continue;const [c,sh]=k.split('|');(by[c]=by[c]||[]).push(sh.slice(3)+'~'+a.map(Math.round).join('~').replace(/(~0)+$/,''))}
     for(const [c,arr] of Object.entries(by))for(let i=0;i<arr.length;i+=40)lines.push('Y|'+c+'|'+arr.slice(i,i+40).join(','))}
    // pack: strings <= 800 chars, chunks <= 40000 chars
    const strs=[];let cur='';for(const l of lines){if(cur&&cur.length+l.length+1>800){strs.push(cur);cur=''}cur+=(cur?';':'')+l}if(cur)strs.push(cur);
    const chunks=[];let c=[],len=0;for(const s of strs){if(len+s.length>40000){chunks.push(c);c=[];len=0}c.push(s);len+=s.length+8}chunks.push(c);
    OUT=chunks;
    return {asof:ymd(today),lastbill:last,salesRows:n,lines:lines.length,unknown:Object.keys(U).length,chunks:chunks.length,qtyMTD:Object.values(S).reduce((s,a)=>s+a[0],0),qtyToday:Object.values(S).reduce((s,a)=>s+a[2],0),stockQty:Object.values(K).reduce((s,a)=>s+a[0],0)};
  }
  const PAD=Array.from({length:60},(_,i)=>'filler line number '+i+' '+'lorem ipsum dolor sit amet '.repeat(30));
  function chunk(i){if(!OUT)throw new Error('run() first');return ['#P'+i,...OUT[i],'#END',...PAD]}
  async function hist(ym){const [y,m]=ym.split('-').map(Number);const first=new Date(y,m-1,1),last=new Date(y,m,0),nd=last.getDate();
    const base=templateUrl();const u=new URL(base);u.searchParams.set('report','daily_sales');u.searchParams.set('company','1003');u.searchParams.set('date_from',ddmmyyyy(first));u.searchParams.set('date_to',ddmmyyyy(last));u.searchParams.set('csv','1');
    const R=parse(new TextDecoder('windows-874').decode(await (await fetch(u.toString(),{credentials:'include'})).arrayBuffer()));const H=R.shift();const ix=n=>H.indexOf(n);const Dc={},Dn={};let n=0,tq=0,tv=0;
    for(const x of R){if(x.length<H.length)continue;const d=x[ix('DESCRIPTION')];if(!isDev(d)||/\b(DEMO|DEM|DM)\b/i.test(d))continue;const b=billParse(x[ix('BILL_DATE')]);if(!b||b.d<first||b.d>last)continue;
      const sg=x[ix('ORDER_STATUS')]==='CreditNote'?-1:1;const q=sg*(+x[ix('QTY')]),v=sg*(+x[ix('NET_AMOUNT')]);const dk=x[ix('SHOP_CODE')]+'|'+brand(d);n++;tq+=q;tv+=v;
      const c=Dc[dk]||(Dc[dk]=new Array(nd).fill(0));c[b.d.getDate()-1]+=q;const cn=Dn[dk]||(Dn[dk]=new Array(nd).fill(0));cn[b.d.getDate()-1]+=v}
    const lines=['H|'+ym+'|'+nd];for(const [k,a] of Object.entries(Dc))lines.push('D|'+k+'|'+a.map(v=>v||'').join('.').replace(/\.+$/,''));
    for(const [k,a] of Object.entries(Dn))lines.push('E|'+k+'|'+a.map(v=>Math.round(v/100)||'').join('.').replace(/\.+$/,''));
    const strs=[];let cur='';for(const l of lines){if(cur&&cur.length+l.length+1>800){strs.push(cur);cur=''}cur+=(cur?';':'')+l}if(cur)strs.push(cur);
    const chunks=[];let c=[],len=0;for(const s of strs){if(len+s.length>40000){chunks.push(c);c=[];len=0}c.push(s);len+=s.length+8}chunks.push(c);OUT=chunks;
    return {ym,rows:n,qty:tq,net:Math.round(tv),lines:lines.length,chunks:chunks.length}}
  // one-off: per-salesperson daily device sales for a past month (only the given SALE_CODEs). Returns ≤800-char strings: G|code|cat|q1.q2...|n1.n2... (cat i/p/o, net in hundreds)
  async function staffHist(ym,codes){const [y,m]=ym.split('-').map(Number);const first=new Date(y,m-1,1),last=new Date(y,m,0),nd=last.getDate();const want=new Set(codes);
    const base=templateUrl();const u=new URL(base);u.searchParams.set('report','daily_sales');u.searchParams.set('company','1003');u.searchParams.set('date_from',ddmmyyyy(first));u.searchParams.set('date_to',ddmmyyyy(last));u.searchParams.set('csv','1');
    const R=parse(new TextDecoder('windows-874').decode(await (await fetch(u.toString(),{credentials:'include'})).arrayBuffer()));const H=R.shift();const ix=n=>H.indexOf(n);const G={};let n=0;
    for(const x of R){if(x.length<H.length)continue;const d=x[ix('DESCRIPTION')];if(!isDev(d)||/\b(DEMO|DEM|DM)\b/i.test(d))continue;const sc=(x[ix('SALE_CODE')]||'').trim();if(!want.has(sc))continue;const b=billParse(x[ix('BILL_DATE')]);if(!b||b.d<first||b.d>last)continue;
      const sg=x[ix('ORDER_STATUS')]==='CreditNote'?-1:1;const q=sg*(+x[ix('QTY')]),v=sg*(+x[ix('NET_AMOUNT')]);const c=/^H\/S,IPH/.test(d)?'i':/^IPAD/.test(d)?'p':'o';const k=sc+'|'+c;const g=G[k]||(G[k]=[new Array(nd).fill(0),new Array(nd).fill(0)]);g[0][b.d.getDate()-1]+=q;g[1][b.d.getDate()-1]+=v;n++}
    const lines=Object.entries(G).map(([k,[a,b]])=>'G|'+k+'|'+a.map(v=>v||'').join('.').replace(/\.+$/,'')+'|'+b.map(v=>Math.round(v/100)||'').join('.').replace(/\.+$/,''));
    const strs=[];let cur='';for(const l of lines){if(cur&&cur.length+l.length+1>800){strs.push(cur);cur=''}cur+=(cur?';':'')+l}if(cur)strs.push(cur);return {ym,nd,rows:n,strs}}
  // focus model daily qty per shop for the current month (standalone, small): returns ≤800-char strings of F lines
  async function focusDaily(){const today=new Date();const ms=new Date(today.getFullYear(),today.getMonth(),1),nd=today.getDate();const u=new URL(templateUrl());u.searchParams.set('report','daily_sales');u.searchParams.set('company','1003');u.searchParams.set('date_from',ddmmyyyy(ms));u.searchParams.set('date_to',ddmmyyyy(today));u.searchParams.set('csv','1');
    const R=parse(new TextDecoder('windows-874').decode(await (await fetch(u.toString(),{credentials:'include'})).arrayBuffer()));const H=R.shift();const ix=n=>H.indexOf(n);const FC={},FS={};
    for(const x of R){if(x.length<H.length)continue;const d=x[ix('DESCRIPTION')];if(!FOCUS.test(d)||/\b(DEMO|DEM|DM)\b/i.test(d))continue;const b=billParse(x[ix('BILL_DATE')]);if(!b||b.d<ms)continue;const sg=x[ix('ORDER_STATUS')]==='CreditNote'?-1:1;const shop=x[ix('SHOP_CODE')];const fk=fkey(d)+'|'+shop,f=FC[fk]||(FC[fk]=new Array(nd).fill(0));const q=sg*(+x[ix('QTY')]);f[b.d.getDate()-1]+=q;const qk=fk+'|'+((x[ix('SALE_CODE')]||'').trim().replace(/[~,;|]/g,'')||'-');FS[qk]=(FS[qk]||0)+q}
    const lines=[...Object.entries(FC).map(([k,a])=>'F|'+k+'|'+a.map(v=>v||'').join('.').replace(/\.+$/,'')),...Object.entries(FS).map(([k,q])=>'Q|'+k+'|'+q)];const strs=[];let cur='';for(const l of lines){if(cur&&cur.length+l.length+1>800){strs.push(cur);cur=''}cur+=(cur?';':'')+l}if(cur)strs.push(cur);return strs}
  // iPhone history (model × shop × day, staff × shop × day) from date f to date t (YYYY-MM-DD), day index from f
  async function iphHist(f,t){const F=new Date(f+'T00:00:00'),T=new Date(t+'T00:00:00'),nd=Math.round((T-F)/864e5)+1;const IPX={},JSX={},NMX={};let n=0;
    const u=new URL(templateUrl());u.searchParams.set('report','daily_sales');u.searchParams.set('company','1003');u.searchParams.set('date_from',ddmmyyyy(F));u.searchParams.set('date_to',ddmmyyyy(T));u.searchParams.set('csv','1');
    const R=parse(new TextDecoder('windows-874').decode(await (await fetch(u.toString(),{credentials:'include'})).arrayBuffer()));const H=R.shift();const ix=n=>H.indexOf(n);
    for(const x of R){if(x.length<H.length)continue;const d=x[ix('DESCRIPTION')];const mt=ipm(d);if(!mt||/\b(DEMO|DEM|DM)\b/i.test(d))continue;const b=billParse(x[ix('BILL_DATE')]);if(!b||b.d<F||b.d>new Date(T.getTime()+864e5-1))continue;
      const di=Math.floor((b.d-F)/864e5);const sg=x[ix('ORDER_STATUS')]==='CreditNote'?-1:1;const q=sg*(+x[ix('QTY')]);const shop=x[ix('SHOP_CODE')];n++;
      const ik=shop+'|'+mt,ia=IPX[ik]||(IPX[ik]=new Array(nd).fill(0));ia[di]+=q;const sc=(x[ix('SALE_CODE')]||'').trim().replace(/[~,;|]/g,'')||'-';if(!NMX[sc])NMX[sc]=(x[ix('SALE_NAME')]||'').trim();const jk=sc+'|'+shop,ja=JSX[jk]||(JSX[jk]=new Array(nd).fill(0));ja[di]+=q}
    const enc=a=>a.map(v=>v||'').join('.').replace(/\.+$/,'');const lines=[...Object.entries(IPX).map(([k,a])=>'I|'+k+'|'+enc(a)),...Object.entries(JSX).map(([k,a])=>'J|'+k+'|'+enc(a)),...Object.entries(NMX).map(([c,nm])=>'N|'+c+'|'+nm.replace(/[;|"]/g,' '))];
    const strs=[];let cur='';for(const l of lines){if(cur&&cur.length+l.length+1>800){strs.push(cur);cur=''}cur+=(cur?';':'')+l}if(cur)strs.push(cur);window.__iph=strs;return {f,t,nd,rows:n,strs:strs.length,len:strs.join('').length}}
  function iphChunk(i,sz){const s=window.__iph||[];const per=sz||55;const a=s.slice(i*per,(i+1)*per);const len=a.join('').length+a.length*8;const pad=[];let L=len;while(L<49600){const t=('padding line '+pad.length+' ').repeat(45);pad.push(t);L+=t.length+8}return ['#H'+i,...a,'#END',...pad]}
  return {run,chunk,hist,staffHist,focusDaily,iphHist,iphChunk};
})();
'collector ready';
