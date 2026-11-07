// layout.js: o "motor de CSS" do console. Roda logo depois do dom.js.
// Faz a cascata do CSS do jogo (especificidade, !important, var(), @media para 640x480), monta as caixas
// (bloco, texto corrido, inline-block, flex, grid, position) e devolve ao LÖVE uma lista de desenho pronta:
// retângulos, sombras, bordas, textos (com a fonte e o tamanho que o LÖVE vai usar), SVGs, recortes e rolagens,
// mais a lista do que dá para focar com o controle. O LÖVE só pinta; quem decide onde fica cada coisa é aqui.
(function(G){
'use strict';
const I=G.__nl_int, VW=640, VH=480;

// ---------- fontes (larguras vindas de console/fonts/metrics.json) ----------
const FM=G.__NL_FM||{}; const ADV={};
for(const k in FM){ const m=new Map(); const g=FM[k].adv; for(const a in g) for(const r of g[a]) for(let c=r[0];c<=r[1];c++) m.set(c,+a); ADV[k]=m; }
function fontKey(cs){ const w=cs.fw; if(cs.ffk==='f') return w>=550?'f600':'f500'; return w<=500?'n400':w<=600?'n600':w<=700?'n700':'n800'; }
const MC=new Map();
function emw(s,key){ const ck=key+'\u0001'+s; let w=MC.get(ck); if(w!==undefined) return w; w=0;
  const A=ADV[key], N=key[0]==='f'?ADV[key==='f600'?'n600':'n400']:null, E=ADV.emo, Y=ADV.sym;
  let zw=false, ri=false;
  for(const ch of s){ const c=ch.codePointAt(0);
    // sequência com ZWJ e par de bandeira contam como um emoji só (o console desenha uma imagem)
    if(zw){ zw=false; if(c!==0x200d) continue; } if(c===0x200d){ zw=true; continue; }
    if(c>=0x1f1e6&&c<=0x1f1ff){ if(ri){ ri=false; continue; } ri=true; } else ri=false;
    let a=A&&A.get(c); if(a===undefined&&N) a=N.get(c); if(a===undefined&&E) a=E.get(c); if(a===undefined&&Y) a=Y.get(c);
    if(a===undefined) a=(c===0x200d||c>=0xfe00&&c<=0xfe0f||c>=0x1f3fb&&c<=0x1f3ff||c<32)?0:0.6; w+=a; }
  if(MC.size>30000) MC.clear(); MC.set(ck,w); return w; }
function tw(s,cs){ const k=cs.fk; let w=emw(s,k)*cs.fs; if(cs.ls) w+=cs.ls*[...s].length; return w; }
function fmet(cs){ return FM[cs.fk]||{asc:1.011,desc:0.353,gap:0}; }
function lineH(cs){ const l=cs.lh; if(l==='normal'||l==null){ const f=fmet(cs); return (f.asc+f.desc+f.gap)*cs.fs; } return l.n!=null?l.n*cs.fs:l.px; }

// ---------- valores ----------
function splitTop(s,sep){ const out=[]; let d=0,cur='',q=null;
  for(let i=0;i<s.length;i++){ const c=s[i];
    if(q){ cur+=c; if(c===q) q=null; continue; } if(c==='"'||c==="'"){ q=c; cur+=c; continue; }
    if(c==='(') d++; else if(c===')') d--;
    if(d===0&&(sep===' '?(c===' '||c==='\t'||c==='\n'):c===sep)){ out.push(cur); cur=''; continue; } cur+=c; }
  out.push(cur); return sep===' '?out.filter(x=>x):out.map(x=>x.trim()); }
const LCACHE=new Map();
function len(s,fs){ if(s==null) return null; s=String(s); const ck=s+'|'+fs; let v=LCACHE.get(ck); if(v!==undefined) return v; try{ v=plen(s.trim(),fs); }catch(e){ v=null; } if(LCACHE.size>20000) LCACHE.clear(); LCACHE.set(ck,v); return v; }
function unit(n,u,fs){ switch(u){ case 'px': return {a:n,p:0}; case '%': return {a:0,p:n/100}; case 'em': return {a:n*fs,p:0}; case 'rem': return {a:n*16,p:0};
  case 'vw': case 'dvw': case 'svw': case 'lvw': return {a:n*VW/100,p:0}; case 'vh': case 'dvh': case 'svh': case 'lvh': case 'vmin': return {a:n*VH/100,p:0}; case 'vmax': return {a:n*VW/100,p:0};
  case 'ch': return {a:n*fs*0.55,p:0}; case 'ex': return {a:n*fs*0.5,p:0}; case 'pt': return {a:n*4/3,p:0}; case 'fr': return {fr:n}; case 'deg': return {n}; case 's': case 'ms': return {n};
  case '': return n===0?{a:0,p:0}:{n}; default: return {a:n,p:0}; } }
function plen(s,fs){ if(!s||/^(auto|none|normal|fit-content|max-content|min-content|inherit|initial|unset)$/.test(s)) return null; let i=0;
  const ws=()=>{ while(i<s.length&&(s[i]===' '||s[i]==='\n')) i++; };
  function prim(){ ws(); if(s[i]==='('){ i++; const v=sum(); ws(); i++; return v; }
    let m=/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)([a-z%]*)/i.exec(s.slice(i));
    if(m){ i+=m[0].length; return unit(+m[1],m[2].toLowerCase(),fs); }
    m=/^(calc|min|max|clamp|env|-webkit-calc)\(/i.exec(s.slice(i));
    if(m){ i+=m[0].length; const st=i; let d=1; while(i<s.length&&d){ if(s[i]==='(') d++; else if(s[i]===')') d--; i++; } const inner=s.slice(st,i-1); const f=m[1].toLowerCase();
      if(f==='calc'||f==='-webkit-calc') return plen(inner,fs);
      if(f==='env'){ const k=inner.indexOf(','); return k<0?{a:0,p:0}:plen(inner.slice(k+1).trim(),fs); }
      return {f,x:splitTop(inner,',').map(x=>plen(x,fs))}; }
    throw new Error('len'); }
  function prod(){ let v=prim(); for(;;){ ws(); const c=s[i]; if(c==='*'||c==='/'){ i++; const r=prim(); v=c==='*'?mul(v,r):mul(v,{n:1/(r&&r.n||1)}); } else return v; } }
  function sum(){ let v=prod(); for(;;){ ws(); const c=s[i]; if((c==='+'||c==='-')&&i<s.length){ i++; const r=prod(); v=add(v,c==='+'?r:mul(r,{n:-1})); } else return v; } }
  const v=sum(); ws(); if(i<s.length) throw new Error('len'); return v; }
function mul(a,b){ if(b&&b.n!=null&&a&&a.a!=null) return {a:a.a*b.n,p:a.p*b.n}; if(a&&a.n!=null&&b&&b.a!=null) return {a:b.a*a.n,p:b.p*a.n}; if(a&&a.n!=null&&b&&b.n!=null) return {n:a.n*b.n}; return {o:'*',l:a,r:b}; }
function add(a,b){ if(a&&b&&a.a!=null&&b.a!=null) return {a:a.a+b.a,p:a.p+b.p}; if(a&&b&&a.n!=null&&b.n!=null) return {n:a.n+b.n}; return {o:'+',l:a,r:b}; }
function R(v,base){ if(v==null) return null; if(v.a!=null) return v.a+(v.p?v.p*(base||0):0); if(v.n!=null) return v.n; if(v.fr!=null) return 0;
  if(v.o==='+') return R(v.l,base)+R(v.r,base); if(v.o==='*'){ const l=R(v.l,base), r=R(v.r,base); return l*r; }
  const x=v.x.map(a=>R(a,base)); if(v.f==='min') return Math.min(...x); if(v.f==='max') return Math.max(...x); if(v.f==='clamp') return Math.max(x[0],Math.min(x[1],x[2])); return x[0]||0; }
function hasPct(v){ if(!v) return false; if(v.a!=null) return v.p!==0; if(v.o) return hasPct(v.l)||hasPct(v.r); if(v.x) return v.x.some(hasPct); return false; }
function L(cs,prop,base){ const v=len(cs[prop],cs.fs); return v?R(v,base):null; }

// ---------- cores ----------
const NAMED={black:'000000',white:'ffffff',red:'ff0000',green:'008000',blue:'0000ff',gray:'808080',grey:'808080',silver:'c0c0c0',orange:'ffa500',yellow:'ffff00',purple:'800080',pink:'ffc0cb',gold:'ffd700',navy:'000080',teal:'008080',maroon:'800000',olive:'808000',lime:'00ff00',aqua:'00ffff',cyan:'00ffff',fuchsia:'ff00ff',magenta:'ff00ff',brown:'a52a2a',crimson:'dc143c',tomato:'ff6347',coral:'ff7f50',salmon:'fa8072',indigo:'4b0082',violet:'ee82ee',khaki:'f0e68c',beige:'f5f5dc',ivory:'fffff0',lavender:'e6e6fa',plum:'dda0dd',orchid:'da70d6',tan:'d2b48c',chocolate:'d2691e',firebrick:'b22222',darkred:'8b0000',darkgreen:'006400',darkblue:'00008b',lightgray:'d3d3d3',lightgrey:'d3d3d3',darkgray:'a9a9a9',darkgrey:'a9a9a9',whitesmoke:'f5f5f5',gainsboro:'dcdcdc',skyblue:'87ceeb',steelblue:'4682b4',royalblue:'4169e1',dodgerblue:'1e90ff',deepskyblue:'00bfff',seagreen:'2e8b57',forestgreen:'228b22',limegreen:'32cd32',springgreen:'00ff7f',turquoise:'40e0d0',goldenrod:'daa520',hotpink:'ff69b4',deeppink:'ff1493',mediumpurple:'9370db',rebeccapurple:'663399',slategray:'708090',slategrey:'708090',darkorange:'ff8c00',orangered:'ff4500',lightblue:'add8e6',lightgreen:'90ee90',lightpink:'ffb6c1',lightyellow:'ffffe0',darkviolet:'9400d3',darkslategray:'2f4f4f',dimgray:'696969',dimgrey:'696969',mintcream:'f5fffa',snow:'fffafa',linen:'faf0e6',wheat:'f5deb3',sienna:'a0522d',peru:'cd853f',chartreuse:'7fff00',aquamarine:'7fffd4',lightcoral:'f08080',palegreen:'98fb98',yellowgreen:'9acd32'};
const CCACHE=new Map();
function color(s,cur){ if(s==null) return null; s=String(s).trim().toLowerCase(); if(!s) return null;
  if(s==='currentcolor') return cur||[0,0,0,1]; if(s.indexOf('currentcolor')>=0) return pcolor(s,cur);
  let c=CCACHE.get(s); if(c!==undefined) return c; c=pcolor(s,cur); if(CCACHE.size>5000) CCACHE.clear(); CCACHE.set(s,c); return c; }
function hex(h){ if(h.length===3||h.length===4) h=[...h].map(x=>x+x).join(''); if(!/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(h)) return null; return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6,8),16)/255:1]; }
function cnum(v,max){ v=v.trim(); if(v.endsWith('%')) return parseFloat(v)/100*max; if(v==='none') return 0; return parseFloat(v); }
function hsl(h,s,l){ h=((h%360)+360)%360/360; const q=l<.5?l*(1+s):l+s-l*s, p=2*l-q; const f=t=>{ t=(t+1)%1; return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p; }; return [f(h+1/3)*255,f(h)*255,f(h-1/3)*255]; }
function pcolor(s,cur){
  if(s==='transparent') return [0,0,0,0];
  if(s[0]==='#') return hex(s.slice(1));
  if(NAMED[s]) return hex(NAMED[s]);
  let m=/^(rgba?|hsla?)\((.*)\)$/.exec(s);
  if(m){ let a=m[2].replace(/\//,','); const p=a.indexOf(',')>=0?a.split(','):a.trim().split(/\s+/); if(p.length<3) return null; const al=p.length>3?cnum(p[3],1):1;
    if(m[1][0]==='r') return [cnum(p[0],255),cnum(p[1],255),cnum(p[2],255),al];
    const c=hsl(parseFloat(p[0]),cnum(p[1],1),cnum(p[2],1)); return [c[0],c[1],c[2],al]; }
  m=/^color-mix\(\s*in\s+[a-z-]+\s*,(.*)\)$/.exec(s);
  if(m){ const parts=splitTop(m[1],','); if(parts.length<2) return null; const pr=x=>{ const t=splitTop(x,' '); let pc=null,cs=[]; for(const u of t){ if(/^[\d.]+%$/.test(u)) pc=parseFloat(u)/100; else cs.push(u); } return [color(cs.join(' '),cur),pc]; };
    let [c1,p1]=pr(parts[0]), [c2,p2]=pr(parts[1]); if(!c1||!c2) return null; if(p1==null&&p2==null){ p1=.5; p2=.5; } else if(p1==null) p1=1-p2; else if(p2==null) p2=1-p1; const t=p1+p2||1, k1=p1/t, k2=p2/t;
    const a=c1[3]*k1+c2[3]*k2; const mix=i=>a?(c1[i]*c1[3]*k1+c2[i]*c2[3]*k2)/a:0; return [mix(0),mix(1),mix(2),a*Math.min(1,t)]; }
  return null; }
function col4(c,al){ if(!c) return null; return [Math.round(c[0])/255,Math.round(c[1])/255,Math.round(c[2])/255,Math.round(c[3]*(al==null?1:al)*1000)/1000]; }

// ---------- gradientes ----------
function gradient(s,cur){ const m=/^(repeating-)?(linear|radial|conic)-gradient\((.*)\)$/i.exec(s.trim()); if(!m) return null;
  const parts=splitTop(m[3],','); let ang=180, cx=.5, cy=.5; const kind=m[2].toLowerCase();
  if(kind==='linear'){ const f=parts[0]; const a=/^(-?[\d.]+)(deg|turn|rad)$/.exec(f); if(a){ ang=+a[1]*(a[2]==='turn'?360:a[2]==='rad'?57.2958:1); parts.shift(); }
    else if(/^to /.test(f)){ const d=f.slice(3); ang={'top':0,'right':90,'bottom':180,'left':270,'top right':45,'right top':45,'bottom right':135,'right bottom':135,'bottom left':225,'left bottom':225,'top left':315,'left top':315}[d.trim()]; if(ang==null) ang=180; parts.shift(); } }
  else { const f=parts[0]; if(!color(splitTop(f,' ')[0],cur)){ const at=/at\s+([\d.]+)%\s+([\d.]+)%/.exec(f); if(at){ cx=at[1]/100; cy=at[2]/100; } else if(/at\s+(top|bottom|left|right|center)/.test(f)){ if(/top/.test(f)) cy=0; if(/bottom/.test(f)) cy=1; if(/left/.test(f)) cx=0; if(/right/.test(f)) cx=1; } parts.shift(); } }
  const stops=[];
  for(const p of parts){ const t=splitTop(p,' '); const c=color(t[0],cur); if(!c) continue; const ps=t.slice(1); if(!ps.length) stops.push([null,c]); else for(const q of ps) stops.push([q,c]); }
  if(!stops.length) return null;
  return {k:kind==='linear'?'l':'r',a:ang,cx,cy,s:stops}; }
function gradStops(g,lenPx){ const st=g.s.map(([q,c])=>{ let pos=null; if(q!=null){ const v=len(q,16); if(v) pos=v.p?v.p+v.a/(lenPx||1):v.a/(lenPx||1); } return [pos,c]; });
  if(st[0][0]==null) st[0][0]=0; if(st[st.length-1][0]==null) st[st.length-1][0]=1;
  for(let i=1;i<st.length;i++) if(st[i][0]!=null&&st[i][0]<st[i-1][0]) st[i][0]=st[i-1][0];
  for(let i=1;i<st.length;i++) if(st[i][0]==null){ let j=i; while(st[j][0]==null) j++; const a=st[i-1][0], b=st[j][0]; for(let k=i;k<j;k++) st[k][0]=a+(b-a)*(k-i+1)/(j-i+1); }
  return st.map(([p,c])=>[Math.round(p*1000)/1000,c]); }

// ---------- folha de estilo do navegador ----------
const UA=`html,address,blockquote,body,dd,div,dl,dt,fieldset,form,h1,h2,h3,h4,h5,h6,ol,p,ul,center,hr,menu,pre,header,footer,nav,main,article,aside,section,figure,figcaption,details,summary,legend,dialog,hgroup,optgroup{display:block}
li{display:list-item} head,script,style,template,title,meta,link,noscript,datalist,option,param,base,source,track{display:none}
[hidden]{display:none} dialog:not([open]){display:none} details:not([open])>:not(summary){display:none}
table{display:table} tr{display:table-row} td,th{display:table-cell} thead,tbody,tfoot{display:block}
body{margin:8px} p,blockquote,figure,dl,ol,ul,pre{margin-top:1em;margin-bottom:1em} blockquote,figure{margin-left:40px;margin-right:40px} dd{margin-left:40px} ol,ul,menu{padding-left:40px}
h1{font-size:2em;margin-top:.67em;margin-bottom:.67em;font-weight:bold} h2{font-size:1.5em;margin-top:.83em;margin-bottom:.83em;font-weight:bold} h3{font-size:1.17em;margin-top:1em;margin-bottom:1em;font-weight:bold} h4{margin-top:1.33em;margin-bottom:1.33em;font-weight:bold} h5{font-size:.83em;margin-top:1.67em;margin-bottom:1.67em;font-weight:bold} h6{font-size:.67em;margin-top:2.33em;margin-bottom:2.33em;font-weight:bold}
b,strong,th{font-weight:bold} i,em,cite,var,dfn,address{font-style:italic} small{font-size:smaller} sub{vertical-align:sub;font-size:smaller} sup{vertical-align:super;font-size:smaller}
pre{white-space:pre} a{color:#0000ee;text-decoration:underline} u,ins{text-decoration:underline} s,del,strike{text-decoration:line-through}
hr{border-top:1px solid #888;margin-top:.5em;margin-bottom:.5em;height:0}
button,input,select,textarea{display:inline-block;font-size:13.333px;font-weight:400;font-style:normal;color:#000;line-height:normal;letter-spacing:normal;text-transform:none;text-indent:0;white-space:normal}
button,input[type=button],input[type=submit],input[type=reset]{padding:1px 6px;border:2px outset #767676;background-color:#efefef;text-align:center}
input,textarea{padding:1px 2px;border:2px inset #767676;background-color:#fff}
select{padding:0 2px;border:1px solid #767676;background-color:#fff;border-radius:2px}
input[type=checkbox],input[type=radio]{margin:3px 3px 3px 4px;padding:0;border:0;background-color:transparent}
input[type=range]{margin:2px;padding:0;border:0;background-color:transparent}
input[type=color]{padding:1px 2px;border:1px solid #767676;background-color:#efefef}
input[type=hidden]{display:none} textarea{white-space:pre-wrap}
fieldset{margin-left:2px;margin-right:2px;padding:.35em .75em .625em;border:2px groove #c0c0c0} legend{padding-left:2px;padding-right:2px}`;

// ---------- cascata ----------
const KEEP=new Set(('display position top right bottom left z-index width height min-width min-height max-width max-height box-sizing aspect-ratio '+
 'margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left '+
 'border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style border-top-color border-right-color border-bottom-color border-left-color '+
 'border-top-left-radius border-top-right-radius border-bottom-right-radius border-bottom-left-radius background-color background-image '+
 'color opacity visibility overflow-x overflow-y text-overflow font-size font-weight font-style font-family line-height letter-spacing text-align text-transform white-space word-break overflow-wrap text-decoration-line vertical-align '+
 'flex-direction flex-wrap flex-grow flex-shrink flex-basis order justify-content align-items align-self align-content justify-items justify-self row-gap column-gap '+
 'grid-template-columns grid-template-rows grid-column grid-row grid-column-start grid-column-end grid-auto-rows transform animation-name box-shadow content object-fit -webkit-line-clamp pointer-events '+
 'fill stroke stroke-width stroke-linecap stroke-linejoin fill-opacity stroke-opacity stroke-dasharray stop-color').split(' '));
const SVGP=['fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','fill-opacity','stroke-opacity','stroke-dasharray'];
const INH=['color','font-size','font-weight','font-style','font-family','line-height','letter-spacing','text-align','text-transform','white-space','word-break','overflow-wrap','visibility','pointer-events',...SVGP];
const INHS=new Set(INH);
const SH=new Set(['margin','padding','inset','border','border-top','border-right','border-bottom','border-left','border-width','border-style','border-color','border-radius','background','flex','flex-flow','gap','grid-gap','place-items','place-content','place-self','overflow','font','text-decoration','animation','margin-inline','margin-block','padding-inline','padding-block','word-wrap','grid-column-gap','grid-row-gap','column-gap','row-gap','inset-inline','inset-block']);
function sides(v){ const t=splitTop(v,' '); return [t[0],t[1]??t[0],t[2]??t[0],t[3]??t[1]??t[0]]; }
const SIDES=['top','right','bottom','left'];
const BSTY=/^(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)$/;
function borderParts(v){ let w=null,s=null,c=null; for(const t of splitTop(v,' ')){ if(BSTY.test(t)) s=t; else if(/^(thin|medium|thick)$/.test(t)||/^[\d.]/.test(t)||/^calc\(/.test(t)) w=t; else c=(c?c+' ':'')+t; }
  if(v.trim()==='0'||v.trim()==='none') return ['0','none','currentcolor']; return [w||'medium',s||'none',c||'currentcolor']; }
const ECACHE=new Map();
function expand(p,v,out){ // shorthand -> longhands (depois de resolver var())
  if(!SH.has(p)){ if(KEEP.has(p)) out.push([p,v]); return; }
  const ck=p+':'+v; let r=ECACHE.get(ck); if(!r){ r=[]; ex(p,v,r); if(ECACHE.size>8000) ECACHE.clear(); ECACHE.set(ck,r); } for(const x of r) out.push(x); }
function ex(p,v,o){ const kw=/^(inherit|initial|unset|revert)$/.test(v);
  switch(p){
    case 'margin': case 'padding': { const s=kw?[v,v,v,v]:sides(v); for(let i=0;i<4;i++) o.push([p+'-'+SIDES[i],s[i]]); return; }
    case 'inset': { const s=kw?[v,v,v,v]:sides(v); for(let i=0;i<4;i++) o.push([SIDES[i],s[i]]); return; }
    case 'margin-inline': case 'padding-inline': { const b=p.split('-')[0], t=splitTop(v,' '); o.push([b+'-left',t[0]],[b+'-right',t[1]??t[0]]); return; }
    case 'margin-block': case 'padding-block': { const b=p.split('-')[0], t=splitTop(v,' '); o.push([b+'-top',t[0]],[b+'-bottom',t[1]??t[0]]); return; }
    case 'inset-inline': { const t=splitTop(v,' '); o.push(['left',t[0]],['right',t[1]??t[0]]); return; }
    case 'inset-block': { const t=splitTop(v,' '); o.push(['top',t[0]],['bottom',t[1]??t[0]]); return; }
    case 'border': case 'border-top': case 'border-right': case 'border-bottom': case 'border-left': { const [w,s,c]=kw?[v,v,v]:borderParts(v); const ss=p==='border'?SIDES:[p.slice(7)]; for(const x of ss) o.push(['border-'+x+'-width',w],['border-'+x+'-style',s],['border-'+x+'-color',c]); return; }
    case 'border-width': case 'border-style': case 'border-color': { const k=p.slice(7), s=kw?[v,v,v,v]:sides(v); for(let i=0;i<4;i++) o.push(['border-'+SIDES[i]+'-'+k,s[i]]); return; }
    case 'border-radius': { const a=kw?[v,v,v,v]:sides(v.split('/')[0].trim()); o.push(['border-top-left-radius',a[0]],['border-top-right-radius',a[1]],['border-bottom-right-radius',a[2]],['border-bottom-left-radius',a[3]]); return; }
    case 'background': { if(kw){ o.push(['background-color',v],['background-image',v]); return; } const layers=splitTop(v,','); const imgs=[]; let col='transparent';
      for(let i=0;i<layers.length;i++){ const toks=splitTop(layers[i],' '); for(const t of toks){ if(/^(repeating-)?(linear|radial|conic)-gradient\(|^url\(/i.test(t)) imgs.push(t); else if(i===layers.length-1&&(color(t)||/^var\(/.test(t))) col=t; } }
      o.push(['background-color',col],['background-image',imgs.length?imgs.join(', '):'none']); return; }
    case 'flex': { if(kw){ o.push(['flex-grow',v],['flex-shrink',v],['flex-basis',v]); return; } const t=splitTop(v,' ');
      if(v==='none') o.push(['flex-grow','0'],['flex-shrink','0'],['flex-basis','auto']); else if(v==='auto') o.push(['flex-grow','1'],['flex-shrink','1'],['flex-basis','auto']);
      else if(t.length===1&&/^[\d.]+$/.test(t[0])) o.push(['flex-grow',t[0]],['flex-shrink','1'],['flex-basis','0%']);
      else if(t.length===1) o.push(['flex-grow','1'],['flex-shrink','1'],['flex-basis',t[0]]);
      else if(t.length===2&&/^[\d.]+$/.test(t[1])) o.push(['flex-grow',t[0]],['flex-shrink',t[1]],['flex-basis','0%']);
      else if(t.length===2) o.push(['flex-grow',t[0]],['flex-shrink','1'],['flex-basis',t[1]]);
      else o.push(['flex-grow',t[0]],['flex-shrink',t[1]],['flex-basis',t[2]]); return; }
    case 'flex-flow': for(const t of splitTop(v,' ')) o.push([/wrap/.test(t)?'flex-wrap':'flex-direction',t]); return;
    case 'gap': case 'grid-gap': { const t=splitTop(v,' '); o.push(['row-gap',t[0]],['column-gap',t[1]??t[0]]); return; }
    case 'grid-row-gap': case 'row-gap': o.push(['row-gap',v]); return;
    case 'grid-column-gap': case 'column-gap': o.push(['column-gap',v]); return;
    case 'place-items': { const t=splitTop(v,' '); o.push(['align-items',t[0]],['justify-items',t[1]??t[0]]); return; }
    case 'place-content': { const t=splitTop(v,' '); o.push(['align-content',t[0]],['justify-content',t[1]??t[0]]); return; }
    case 'place-self': { const t=splitTop(v,' '); o.push(['align-self',t[0]],['justify-self',t[1]??t[0]]); return; }
    case 'overflow': { const t=splitTop(v,' '); o.push(['overflow-x',t[0]],['overflow-y',t[1]??t[0]]); return; }
    case 'word-wrap': o.push(['overflow-wrap',v]); return;
    case 'text-decoration': { o.push(['text-decoration-line',kw?v:(/underline/.test(v)?'underline':/line-through/.test(v)?'line-through':'none')]); return; }
    case 'animation': { o.push(['animation-name',kw?v:(v==='none'?'none':'x')]); return; }
    case 'font': { if(kw){ for(const k of ['font-style','font-weight','font-size','line-height','font-family']) o.push([k,v]); return; }
      const t=splitTop(v,' '); let i=0, st='normal', wt='normal'; for(;i<t.length;i++){ const x=t[i]; if(/^(italic|oblique)$/.test(x)) st=x; else if(/^(bold|bolder|lighter|\d{3})$/.test(x)) wt=x; else if(/^(normal|small-caps)$/.test(x)) continue; else break; }
      const sz=t[i]||'medium'; const sl=sz.split('/'); o.push(['font-style',st],['font-weight',wt],['font-size',sl[0]],['line-height',sl[1]||'normal'],['font-family',t.slice(i+1).join(' ')||'inherit']); return; }
  } }
const IDX=new Map(), PIDX=new Map(); let RN=0;
function specOf(g){ let a=0,b=0,c=0; for(const {c:cp} of g){ if(cp.id) a++; b+=cp.cls.length+cp.attrs.length; if(cp.tag) c++;
    for(const p of cp.pseudo){ if(p.n==='not'||p.n==='is'||p.n==='has'){ let m=0; for(const gg of (Array.isArray(p.arg)?p.arg:[])) m=Math.max(m,specOf(gg)); if(p.n==='has') m=Math.max(m,100); a+=Math.floor(m/10000); b+=Math.floor(m/100)%100; c+=m%100; } else if(p.n!=='where') b++; } }
  return a*10000+b*100+c; }
function mediaOk(q){ q=q.trim().toLowerCase(); return q.split(',').some(one=>{ one=one.trim(); let neg=false; if(one.startsWith('not ')){ neg=true; one=one.slice(4); } one=one.replace(/^only\s+/,'');
  let ok=true; for(const part of one.split(/\s+and\s+/)){ const t=part.trim(); if(t==='screen'||t==='all') continue; if(t==='print'){ ok=false; continue; }
    const m=/^\(\s*([a-z-]+)\s*(?::\s*(.+?))?\s*\)$/.exec(t); if(!m){ ok=false; continue; } const f=m[1], v=(m[2]||'').trim(); const px=x=>{ const l=len(x,16); return l?R(l,0):0; };
    switch(f){ case 'min-width': ok=ok&&VW>=px(v); break; case 'max-width': ok=ok&&VW<=px(v); break; case 'min-height': ok=ok&&VH>=px(v); break; case 'max-height': ok=ok&&VH<=px(v); break;
      case 'prefers-color-scheme': ok=ok&&v==='dark'; break; case 'prefers-reduced-motion': ok=ok&&v==='reduce'; break; case 'hover': ok=ok&&v==='none'; break; case 'any-hover': ok=ok&&v==='none'; break;
      case 'pointer': case 'any-pointer': ok=ok&&v==='coarse'; break; case 'orientation': ok=ok&&v==='landscape'; break; default: ok=false; } }
  return neg?!ok:ok; }); }
function blocks(css){ const out=[]; let i=0; const n=css.length;
  while(i<n){ const o=css.indexOf('{',i); if(o<0) break; const sel=css.slice(i,o).trim(); let d=1,j=o+1; while(j<n&&d){ const c=css[j]; if(c==='{') d++; else if(c==='}') d--; j++; }
    const body=css.slice(o+1,j-1); i=j;
    if(sel[0]==='@'){ if(/^@media/i.test(sel)){ if(mediaOk(sel.slice(6))) out.push(...blocks(body)); } else if(/^@(supports|layer)/i.test(sel)) out.push(...blocks(body)); }
    else out.push([sel,body]); }
  return out; }
function decls(body){ const d=[], im=[]; for(const part of splitTop(body,';')){ const k=part.indexOf(':'); if(k<0) continue; const p=part.slice(0,k).trim().toLowerCase(); let v=part.slice(k+1).trim(); if(!p||!v) continue;
    const imp=/!\s*important$/i.test(v); if(imp) v=v.replace(/\s*!\s*important$/i,'');
    if(!p.startsWith('--')&&!KEEP.has(p)&&!SH.has(p)) continue; (imp?im:d).push([p,v]); } return [d,im]; }
function addCSS(css,origin){ css=String(css||'').replace(/\/\*[\s\S]*?\*\//g,'');
  for(const [sel,body] of blocks(css)){ const [d,im]=decls(body); if(!d.length&&!im.length) continue;
    for(let s of splitTop(sel,',')){ s=s.trim(); if(!s) continue; let pe=null;
      const m=/::?(before|after)$/.exec(s); if(m){ pe=m[1]; s=s.slice(0,m.index).trim()||'*'; }
      if(/::|:(focus|hover|active|focus-visible|focus-within|visited|target|placeholder-shown|autofill|-webkit|-moz)/.test(s)) continue;
      let g; try{ g=I.parseSel(s); }catch(e){ continue; } if(!g.length||!g[0].length) continue;
      const last=g[0][g[0].length-1].c; const r={g,d,im,o:origin,k:origin*1e15+specOf(g[0])*1e6+(++RN)};
      const key=last.id?'#'+last.id:last.cls.length?'.'+last.cls[0]:last.tag?'<'+last.tag:'*';
      const ix=pe?PIDX:IDX; const kk=pe?pe+key:key; let a=ix.get(kk); if(!a){ a=[]; ix.set(kk,a); } a.push(r); } } }
addCSS(UA,0);
G.__nl_css=css=>addCSS(css,1);
function rulesOf(el,pe){ const out=[]; const ix=pe?PIDX:IDX, pf=pe||''; const add=a=>{ if(a) for(const r of a) if(I.matchGroups(el,r.g)) out.push(r); };
  const id=el._attrs.get('id'); if(id) add(ix.get(pf+'#'+id)); for(const c of el._clsList()) add(ix.get(pf+'.'+c)); add(ix.get(pf+'<'+(el._svg?el.tagName.toUpperCase():el.tagName))); add(ix.get(pf+'*'));
  if(out.length>1) out.sort((a,b)=>a.k-b.k); return out; }
const ICACHE=new Map();
function inlineDecls(s){ let r=ICACHE.get(s); if(!r){ r=decls(s); if(ICACHE.size>4000) ICACHE.clear(); ICACHE.set(s,r); } return r; }
function resolveVars(v,cust,depth){ if(v.indexOf('var(')<0||depth>8) return v; let out='',i=0;
  while(i<v.length){ const k=v.indexOf('var(',i); if(k<0){ out+=v.slice(i); break; } out+=v.slice(i,k); let d=1,j=k+4; while(j<v.length&&d){ if(v[j]==='(') d++; else if(v[j]===')') d--; j++; }
    const inner=v.slice(k+4,j-1); const c=inner.indexOf(','); const name=(c<0?inner:inner.slice(0,c)).trim(); const fb=c<0?'':inner.slice(c+1).trim();
    const x=cust&&cust[name]; out+=resolveVars(x!=null?x:fb,cust,(depth||0)+1); i=j; }
  return out; }
const ROOTV=Object.create(null);
const FW={normal:400,bold:700,lighter:300,bolder:700};
function fsize(v,pfs){ switch(v){ case 'xx-small': return 9; case 'x-small': return 10; case 'small': return 13; case 'medium': return 16; case 'large': return 18; case 'x-large': return 24; case 'xx-large': return 32; case 'smaller': return pfs/1.2; case 'larger': return pfs*1.2; }
  const l=len(v,pfs); return l?R(l,pfs):pfs; }
function styleOf(el,pcs,pe){
  const rules=rulesOf(el,pe); const list=[]; for(const r of rules) for(const x of r.d) list.push(x);
  let inl=null; if(!pe){ const sa=el._attrs.get('style'); if(sa){ inl=inlineDecls(sa); for(const x of inl[0]) list.push(x); } }
  for(const r of rules) for(const x of r.im) list.push(x); if(inl) for(const x of inl[1]) list.push(x);
  let cust=pcs?pcs.$v:ROOTV, own=false;
  for(const [p,v] of list) if(p.charCodeAt(0)===45&&p.charCodeAt(1)===45){ if(!own){ cust=Object.create(cust); own=true; } cust[p]=v; }
  const D=[]; for(const [p,v] of list){ if(p.charCodeAt(0)===45&&p.charCodeAt(1)===45) continue; expand(p,v.indexOf('var(')>=0?resolveVars(v,cust,0).trim():v,D); }
  const cs=Object.create(null); cs.$v=cust;
  if(pcs){ for(const k of INH) cs[k]=pcs[k]; cs.fs=pcs.fs; cs.fw=pcs.fw; cs.ffk=pcs.ffk; cs.lh=pcs.lh; cs.ls=pcs.ls; cs.col=pcs.col; cs.dec=pcs.dec; }
  else { cs.fs=16; cs.fw=400; cs.ffk='n'; cs.lh='normal'; cs.ls=0; cs.col=[0,0,0,1]; cs.dec=0; cs['white-space']='normal'; cs['text-align']='start'; cs['font-family']='Nunito'; }
  let fsr=null, fwr=null, lhr=null, colr=null, ffr=null, lsr=null, decr=null;
  for(const [p,v] of D){
    if(v==='inherit'){ if(pcs){ if(p==='font-size') fsr=String(pcs.fs)+'px'; else if(p==='font-weight') fwr=String(pcs.fw); else if(p==='color') colr='inherit'; else if(p==='line-height') lhr='inherit'; else if(p==='font-family') ffr=pcs['font-family']; else cs[p]=pcs[p]; } continue; }
    if(v==='initial'||v==='unset'||v==='revert'){ if(INHS.has(p)&&v==='unset') continue; delete cs[p]; if(p==='color') colr='#000'; continue; }
    switch(p){ case 'font-size': fsr=v; break; case 'font-weight': fwr=v; break; case 'line-height': lhr=v; break; case 'color': colr=v; break; case 'font-family': ffr=v; break; case 'letter-spacing': lsr=v; break; case 'text-decoration-line': decr=v; break; default: cs[p]=v; } }
  const pfs=pcs?pcs.fs:16;
  if(fsr!=null) cs.fs=fsize(fsr,pfs);
  if(fwr!=null){ const w=FW[fwr]!=null?FW[fwr]:parseInt(fwr,10); cs.fw=fwr==='bolder'?(pcs&&pcs.fw>=600?900:700):fwr==='lighter'?(pcs&&pcs.fw>=600?400:100):(isNaN(w)?400:w); }
  if(ffr!=null){ cs['font-family']=ffr; const first=splitTop(ffr,',')[0]||''; cs.ffk=/fredoka/i.test(first)?'f':'n'; }
  if(lhr!=null&&lhr!=='inherit'){ if(lhr==='normal') cs.lh='normal'; else if(/^[\d.]+$/.test(lhr)) cs.lh={n:+lhr}; else { const l=len(lhr,cs.fs); cs.lh=l?{px:R(l,cs.fs)}:'normal'; } }
  if(lsr!=null){ if(lsr==='normal') cs.ls=0; else { const l=len(lsr,cs.fs); cs.ls=l?R(l,cs.fs):0; } }
  if(colr!=null&&colr!=='inherit'){ const c=color(colr,pcs?pcs.col:[0,0,0,1]); if(c) cs.col=c; }
  if(decr!=null) cs.dec=(pcs?pcs.dec:0)|(decr==='underline'?1:decr==='line-through'?2:0);
  cs.fk=fontKey(cs);
  return cs; }

// ---------- caixas ----------
function dparts(d){ switch(d){
  case 'block': case 'list-item': case 'flow-root': case 'table': case 'table-row-group': case 'table-header-group': case 'table-footer-group': case 'table-caption': case '-webkit-box': case 'table-cell': return ['b','flow',0];
  case 'inline-block': case 'inline-table': case '-webkit-inline-box': return ['i','flow',1];
  case 'flex': case 'table-row': return ['b','flex',0]; case 'inline-flex': return ['i','flex',1];
  case 'grid': return ['b','grid',0]; case 'inline-grid': return ['i','grid',1];
  default: return ['i','flow',0]; } }
const REP=new Set(['svg','img','input','select','textarea','canvas','iframe','video']);
function contentOf(cs,el){ const c=cs.content; if(c==null||c==='none'||c==='normal') return null; let s=''; const re=/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|attr\(([^)]+)\)/g; let m;
  while((m=re.exec(c))){ if(m[3]) s+=el.getAttribute(m[3].trim())||''; else s+=(m[1]??m[2]).replace(/\\([0-9a-f]{1,6})\s?/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/\\(.)/g,'$1'); }
  return s; }
let CBSTACK=[];
function build(el,pcs,par){ // devolve caixa, lista (display:contents) ou null
  const cs=styleOf(el,pcs,null); const d=(cs.display||'inline').trim();
  if(d==='none') return null;
  const t=el._lname;
  if(t==='br') return {k:'br',cs,el};
  if(d==='contents') return kidsOf(el,cs,par);
  let [outer,inner,atom]=dparts(d); const pos=cs.position||'static';
  const box={k:'el',el,cs,outer,inner,atom,pos,kids:[],par};
  if(pos==='absolute'||pos==='fixed'){ box.oof=1; box.outer='b'; box.atom=0; box.cb=pos==='fixed'?null:CBSTACK[CBSTACK.length-1]||null; }
  if(REP.has(t)&&!(t==='svg'&&par&&par.inner==='rep')){ box.inner=t==='svg'||t==='img'||t==='canvas'||t==='iframe'||t==='video'?'rep':'ctl'; if(box.outer==='i') box.atom=1; return box; }
  const positioned=pos!=='static';
  if(positioned) CBSTACK.push(box);
  box.kids=kidsOf(el,cs,box);
  if(positioned) CBSTACK.pop();
  if(cs.display==='table-row') for(const k of box.kids) if(k.k==='el'&&k.cs['flex-grow']==null){ k.cs['flex-grow']='1'; k.cs['flex-basis']='0%'; }
  return box; }
function pseudoBox(el,cs,pe,par){ if(!PIDX.size) return null; const r=rulesOf(el,pe); if(!r.length||!r.some(x=>x.d.some(d=>d[0]==='content')||x.im.some(d=>d[0]==='content'))) return null; const pcs=styleOf(el,cs,pe); const txt=contentOf(pcs,el); if(txt==null) return null; const d=(pcs.display||'inline').trim(); if(d==='none') return null;
  let [outer,inner,atom]=dparts(d); const pos=pcs.position||'static'; const box={k:'el',el:null,pe:true,cs:pcs,outer,inner,atom,pos,kids:[],par};
  if(pos==='absolute'||pos==='fixed'){ box.oof=1; box.outer='b'; box.atom=0; box.cb=pos==='fixed'?null:(par&&par.pos!=='static'?par:CBSTACK[CBSTACK.length-1]||null); }
  if(txt) box.kids.push({k:'text',cs:pcs,txt}); return box; }
function kidsOf(el,cs,box){ const out=[];
  const b=pseudoBox(el,cs,'before',box); if(b) out.push(b);
  for(const c of el.childNodes){ if(c.nodeType===3){ if(c._d) out.push({k:'text',cs,txt:c._d}); } else if(c.nodeType===1){ const k=build(c,cs,box); if(k==null) continue; if(Array.isArray(k)) out.push(...k); else out.push(k); } }
  const a=pseudoBox(el,cs,'after',box); if(a) out.push(a);
  return out; }
const isWS=s=>/^[ \t\n\r\f]*$/.test(s);
function collapsesWS(cs){ const w=cs['white-space']; return !w||w==='normal'||w==='nowrap'||w==='pre-line'; }
// prepara os filhos conforme o tipo do contêiner (blocos anônimos, itens de flex/grid)
function fixup(box){ if(box.k!=='el'&&box.k!=='anon') return; const kids=box.kids; if(!kids||!kids.length){ box.inl=true; return; }
  if(box.inner==='flex'||box.inner==='grid'){ const items=[]; let run=null;
    for(const k of kids){ if(k.oof){ items.push(k); continue; }
      if(k.k==='text'||k.k==='br'){ if(k.k==='text'&&collapsesWS(k.cs)&&isWS(k.txt)) continue; if(!run){ run={k:'anon',cs:anonCS(box.cs),outer:'b',inner:'flow',kids:[],par:box,pos:'static'}; items.push(run); } run.kids.push(k); continue; }
      run=null; if(k.outer==='i'){ k.outer='b'; k.atom=0; } items.push(k); }
    box.kids=items; for(const k of items) if(k.k==='el'||k.k==='anon') fixup(k); return; }
  let hasBlock=false; for(const k of kids) if(k.k==='el'&&!k.oof&&k.outer==='b') { hasBlock=true; break; }
  if(!hasBlock){ box.inl=true; for(const k of kids) if(k.k==='el') fixup(k); return; }
  const out=[]; let run=null;
  for(const k of kids){ if(k.k==='el'&&!k.oof&&k.outer==='b'){ run=null; out.push(k); fixup(k); continue; }
    if(k.oof&&!run){ out.push(k); fixup(k); continue; }
    if(!run){ if(k.k==='text'&&collapsesWS(k.cs)&&isWS(k.txt)) continue; run={k:'anon',cs:anonCS(box.cs),outer:'b',inner:'flow',kids:[],par:box,pos:'static',inl:true}; out.push(run); }
    run.kids.push(k); if(k.k==='el') fixup(k); }
  box.kids=out; }
function anonCS(cs){ const a=Object.create(null); for(const k of INH) a[k]=cs[k]; a.$v=cs.$v; a.fs=cs.fs; a.fw=cs.fw; a.ffk=cs.ffk; a.lh=cs.lh; a.ls=cs.ls; a.col=cs.col; a.dec=cs.dec; a.fk=cs.fk; return a; }

// ---------- medidas da caixa ----------
function bw(cs,s){ const st=cs['border-'+s+'-style']; if(!st||st==='none'||st==='hidden') return 0; const w=cs['border-'+s+'-width']; if(w==null||w==='medium') return 3; if(w==='thin') return 1; if(w==='thick') return 5; const l=len(w,cs.fs); return l?Math.max(0,R(l,0)):3; }
function edges(box,cbW){ const cs=box.cs, fs=cs.fs; const m=[0,0,0,0], p=[0,0,0,0], b=[0,0,0,0];
  for(let i=0;i<4;i++){ const s=SIDES[i]; const mv=cs['margin-'+s]; m[i]=mv==='auto'?null:(mv?(R(len(mv,fs),cbW)||0):0); const pv=cs['padding-'+s]; p[i]=pv?Math.max(0,R(len(pv,fs),cbW)||0):0; b[i]=bw(cs,s); }
  box.m=m; box.p=p; box.b=b; }
const BB=cs=>cs['box-sizing']==='border-box';
function clampW(box,w,cbW){ const cs=box.cs, pb=box.p[1]+box.p[3]+box.b[1]+box.b[3], bs=BB(cs);
  const mx=len(cs['max-width'],cs.fs); if(mx&&!(hasPct(mx)&&cbW==null)){ const v=R(mx,cbW)+(bs?0:pb); if(w>v) w=v; }
  const mn=len(cs['min-width'],cs.fs); if(mn&&!(hasPct(mn)&&cbW==null)){ const v=R(mn,cbW)+(bs?0:pb); if(w<v) w=v; }
  return Math.max(w,pb); }
function clampH(box,h,cbH){ const cs=box.cs, pb=box.p[0]+box.p[2]+box.b[0]+box.b[2], bs=BB(cs);
  const mx=len(cs['max-height'],cs.fs); if(mx&&!(hasPct(mx)&&cbH==null)){ const v=R(mx,cbH)+(bs?0:pb); if(h>v) h=v; }
  const mn=len(cs['min-height'],cs.fs); if(mn&&!(hasPct(mn)&&cbH==null)){ const v=R(mn,cbH)+(bs?0:pb); if(h<v) h=v; }
  return Math.max(h,pb); }
function specW(box,cbW){ const cs=box.cs; const W=len(cs.width,cs.fs); if(!W||hasPct(W)&&cbW==null) return null; return R(W,cbW)+(BB(cs)?0:box.p[1]+box.p[3]+box.b[1]+box.b[3]); }
function specH(box,cbH){ const cs=box.cs; const H=len(cs.height,cs.fs); if(!H||hasPct(H)&&cbH==null) return null; return R(H,cbH)+(BB(cs)?0:box.p[0]+box.p[2]+box.b[0]+box.b[2]); }
function ratio(cs){ const a=cs['aspect-ratio']; if(!a||a==='auto') return null; const p=a.replace('auto','').trim().split('/'); const r=+p[0]/(p[1]?+p[1]:1); return r>0?r:null; }

// ---------- tamanhos intrínsecos (min-content / max-content) ----------
function intr(box){ if(box._in) return box._in; let r;
  if(box.k==='anon'){ box.m=[0,0,0,0]; box.p=[0,0,0,0]; box.b=[0,0,0,0]; }
  else if(!box.m) edges(box,0);
  const cs=box.cs, pb=box.p[1]+box.p[3]+box.b[1]+box.b[3];
  const W=box.k==='el'?specW(box,null):null;
  if(W!=null) r=[W,W];
  else { let mn=0,mx=0;
    if(box.inner==='rep'){ const s=repIntr(box); mn=mx=s[0]; }
    else if(box.inner==='ctl'){ mn=mx=ctlIntr(box)[0]; }
    else if(box.inner==='flex'){ const row=!/column/.test(box.cs['flex-direction']||''); const gap=row?gapOf(cs,'column-gap',0):0; let n=0;
      for(const k of box.kids){ if(k.oof) continue; const [a,b]=intr(k); const m=mpx(k); n++; if(row){ mx+=b+m; if(/wrap/.test(cs['flex-wrap']||'')&&!/nowrap/.test(cs['flex-wrap'])) mn=Math.max(mn,a+m); else mn+=a+m; } else { mx=Math.max(mx,b+m); mn=Math.max(mn,a+m); } }
      if(row&&n>1){ mx+=gap*(n-1); if(!/wrap/.test(cs['flex-wrap']||'')||/nowrap/.test(cs['flex-wrap'])) mn+=gap*(n-1); } }
    else if(box.inner==='grid'){ const cols=Math.max(1,gridCount(box)); const gap=gapOf(cs,'column-gap',0); const ma=new Array(cols).fill(0), mi=new Array(cols).fill(0); let i=0;
      for(const k of box.kids){ if(k.oof) continue; const [a,b]=intr(k); const c=i%cols; ma[c]=Math.max(ma[c],b+mpx(k)); mi[c]=Math.max(mi[c],a+mpx(k)); i++; }
      mx=ma.reduce((s,x)=>s+x,0)+gap*(cols-1); mn=mi.reduce((s,x)=>s+x,0)+gap*(cols-1); }
    else if(box.inl){ const s=inlIntr(box); mn=s[0]; mx=s[1]; }
    else for(const k of box.kids){ if(k.oof) continue; const [a,b]=intr(k); const m=mpx(k); mn=Math.max(mn,a+m); mx=Math.max(mx,b+m); }
    r=[mn+pb,mx+pb]; if(box.k==='el'){ r[0]=clampW(box,r[0],null); r[1]=clampW(box,r[1],null); } }
  box._in=r; return r; }
function mpx(k){ if(!k.m) return 0; return (k.m[1]||0)+(k.m[3]||0); }
function gapOf(cs,p,base){ const v=cs[p]; if(!v||v==='normal') return 0; const l=len(v,cs.fs); return l?R(l,base||0):0; }
function inlIntr(box){ let mn=0,mx=0,line=0,word=0;
  const brk=()=>{ mn=Math.max(mn,word); word=0; };
  const walk=kids=>{ for(const k of kids){
    if(k.k==='br'){ brk(); mx=Math.max(mx,line); line=0; continue; }
    if(k.k==='text'){ const cs=k.cs, ws=cs['white-space']||'normal'; const wrap=ws!=='nowrap'&&ws!=='pre'; let t=prep(k.txt,cs);
      const lines=(ws==='pre'||ws==='pre-wrap'||ws==='pre-line'||ws==='break-spaces')?t.split('\n'):[t];
      lines.forEach((ln,li)=>{ if(li>0){ brk(); mx=Math.max(mx,line); line=0; }
        if(!wrap){ const w=tw(ln,cs); line+=w; word+=w; return; }
        const parts=ln.split(' '); parts.forEach((p,pi)=>{ if(pi>0){ const sw=tw(' ',cs); line+=sw; brk(); } if(p){ const w=tw(p,cs); line+=w; word+=w; if(cs['word-break']==='break-all'||cs['overflow-wrap']==='anywhere') brk(); } }); });
      continue; }
    if(k.k==='el'&&!k.oof){ if(k.atom||k.inner==='rep'||k.inner==='ctl'){ const [a,b]=intr(k); const m=mpx(k); brk(); line+=b+m; mn=Math.max(mn,a+m); continue; }
      if(!k.m) edges(k,0); const l=(k.m[3]||0)+k.b[3]+k.p[3], r=(k.m[1]||0)+k.b[1]+k.p[1]; line+=l; word+=l; walk(k.kids); line+=r; word+=r; } } };
  walk(box.kids); brk(); mx=Math.max(mx,line); return [mn,mx]; }
function prep(t,cs){ const ws=cs['white-space']||'normal';
  if(ws==='normal'||ws==='nowrap') t=t.replace(/[ \t\n\r\f]+/g,' '); else if(ws==='pre-line') t=t.replace(/[ \t\r\f]+/g,' ').replace(/ ?\n ?/g,'\n'); else t=t.replace(/\t/g,'        ');
  const tt=cs['text-transform']; if(tt==='uppercase') t=t.toUpperCase(); else if(tt==='lowercase') t=t.toLowerCase(); else if(tt==='capitalize') t=t.replace(/(^|\s)(\S)/g,(a,b,c)=>b+c.toUpperCase());
  return t; }
function svgMeta(box){ if(box._sm) return box._sm; const el=box.el; let w=null,h=null,vb=null,src=null;
  if(el._lname==='svg'){ w=el.getAttribute('width'); h=el.getAttribute('height'); vb=el.getAttribute('viewBox'); }
  else if(el._lname==='img'){ const s=el.getAttribute('src')||''; if(/^data:image\/svg\+xml/.test(s)){ const k=s.indexOf(','); const body=s.slice(k+1); src=/;base64/.test(s.slice(0,k))?G.atob(body):decodeURIComponent(body); } else if(/^blob:/.test(s)){ const b=I.BLOBS.get(s); if(b) src=b.s; }
    w=el.getAttribute('width'); h=el.getAttribute('height');
    if(src){ const head=src.slice(0,600); const mw=/<svg[^>]*\swidth="([\d.]+)(px)?"/.exec(head), mh=/<svg[^>]*\sheight="([\d.]+)(px)?"/.exec(head), mv=/viewBox="([^"]+)"/.exec(head); if(w==null&&mw) w=mw[1]; if(h==null&&mh) h=mh[1]; if(mv) vb=mv[1]; } }
  const num=x=>{ if(x==null||/%/.test(x)) return null; const v=parseFloat(x); return isNaN(v)?null:v; };
  let iw=num(w), ih=num(h), r=null; if(vb){ const p=vb.trim().split(/[\s,]+/).map(Number); if(p[2]>0&&p[3]>0) r=p[2]/p[3]; } if(iw&&ih) r=iw/ih;
  box._sm={iw,ih,r,src}; return box._sm; }
function repIntr(box){ const m=svgMeta(box); if(box.el._lname!=='svg'&&box.el._lname!=='img') return [300,150];
  const cs=box.cs; const H=specH(box,null); if(H!=null&&m.r) return [H*m.r,H]; if(m.iw) return [m.iw,m.ih||(m.r?m.iw/m.r:150)]; if(m.ih&&m.r) return [m.ih*m.r,m.ih]; return [300,m.r?300/m.r:150]; }
function ctlIntr(box){ const el=box.el, cs=box.cs, t=el._lname, ty=(el.type||'text').toLowerCase(); const lh=lineH(cs);
  if(t==='input'){ if(ty==='checkbox'||ty==='radio') return [13,13]; if(ty==='range') return [129,16]; if(ty==='color') return [50,27];
    if(ty==='button'||ty==='submit'||ty==='reset') return [tw(el.value||'',cs),lh]; return [Math.round(cs.fs*11.5),lh]; }
  if(t==='select'){ let w=0; for(const o of (el.options||[])) w=Math.max(w,tw(o.textContent.trim(),cs)); return [w+22,lh]; }
  if(t==='textarea'){ const rows=+el.getAttribute('rows')||2, cols=+el.getAttribute('cols')||20; return [cols*cs.fs*0.55,rows*lh]; }
  return [100,lh]; }

// ---------- layout ----------
// box.x/box.y: posição da caixa de borda em relação à caixa de borda do pai; box.w/box.h: tamanho da caixa de borda.
function lay(box,cbW,cbH,fw,fh){ box.b1=null; box.bN=null;
  if(box.k==='anon'){ box.m=[0,0,0,0]; box.p=[0,0,0,0]; box.b=[0,0,0,0]; } else edges(box,cbW||0);
  const cs=box.cs, pbh=box.p[1]+box.p[3]+box.b[1]+box.b[3], pbv=box.p[0]+box.p[2]+box.b[0]+box.b[2];
  let w=fw;
  if(w==null){ const W=box.k==='el'?specW(box,cbW):null;
    if(W!=null) w=W;
    else if(box.inner==='rep'){ const m=svgMeta(box); const H=specH(box,cbH); if(H!=null&&m.r) w=(H-pbv)*m.r+pbh; else if(m.iw) w=repIntr(box)[0]+pbh; else w=Math.max(0,(cbW||0)-mpx(box)); }
    else if(box.inner==='ctl') w=ctlIntr(box)[0]+pbh;
    else if(box.atom){ const [a,b]=intr(box); const av=(cbW||0)-mpx(box); w=Math.min(Math.max(a,av),b); }
    else w=Math.max(0,(cbW||0)-(box.m[1]||0)-(box.m[3]||0));
    if(box.k==='el') w=clampW(box,w,cbW); }
  box.w=w; const cw=Math.max(0,w-pbh);
  let dh=fh; if(dh==null&&box.k==='el'){ dh=specH(box,cbH); if(dh==null){ const r=box.inner==='rep'?(svgMeta(box).r||2):ratio(cs); if(r) dh=cw/r+pbv; } if(dh!=null) dh=clampH(box,dh,cbH); }
  if(box.inner==='ctl'&&dh==null) dh=ctlIntr(box)[1]+pbv;
  const dch=dh!=null?Math.max(0,dh-pbv):null;
  let ch=0; box.cW=0;
  if(box.inner==='rep'||box.inner==='ctl') ch=dch!=null?dch:0;
  else if(box.inner==='flex') ch=layFlex(box,cw,dch);
  else if(box.inner==='grid') ch=layGrid(box,cw,dch);
  else if(box.inl) ch=layInline(box,cw);
  else ch=layBlocks(box,cw,dch);
  box.ch=ch; box.cw=cw;
  box.h=dh!=null?dh:(box.k==='el'?clampH(box,ch+pbv,cbH):ch+pbv);
  if(box.b1==null) box.b1=box.h; if(box.bN==null) box.bN=box.h;
  return box; }
function collapse(a,b){ return a>=0&&b>=0?Math.max(a,b):a<0&&b<0?Math.min(a,b):a+b; }
function layBlocks(box,cw,dch){ const x0=box.p[3]+box.b[3], y0=box.p[0]+box.b[0]; let y=y0, pm=0, first=true, maxR=0;
  for(const k of box.kids){ if(k.oof){ k.sx=x0; k.sy=y+(first?0:pm); continue; }
    lay(k,cw,dch);
    const mt=k.m[0]||0, mb=k.m[2]||0; y+=first?mt:collapse(pm,mt);
    let ml=k.m[3], mr=k.m[1]; const free=cw-k.w-(ml||0)-(mr||0);
    if(ml==null&&mr==null){ ml=free/2; } else if(ml==null){ ml=free; } if(ml==null) ml=0;
    k.x=x0+ml; k.y=y; if(first&&k.b1!=null&&box.b1==null) box.b1=k.y+k.b1;
    if(k.bN!=null) box.bN=k.y+k.bN;
    y+=k.h; maxR=Math.max(maxR,ml+k.w+(mr||0)); pm=mb; first=false; }
  box.cW=maxR; if(!first){ y+=Math.max(0,pm); }
  return y-y0; }
// texto corrido
function layInline(box,cw){ const pieces=[]; box.oofs=[]; const x0=box.p[3]+box.b[3], y0=box.p[0]+box.b[0];
  let lastSp=true;
  const walk=(kids,stack)=>{ for(const k of kids){
    if(k.k==='br'){ pieces.push({k:'br'}); lastSp=true; continue; }
    if(k.k==='text'){ const cs=k.cs, ws=cs['white-space']||'normal', wrap=ws!=='nowrap'&&ws!=='pre', coll=collapsesWS(cs); let t=prep(k.txt,cs);
      const segs=(ws==='pre'||ws==='pre-wrap'||ws==='pre-line'||ws==='break-spaces')?t.split('\n'):[t];
      segs.forEach((seg,si)=>{ if(si>0){ pieces.push({k:'br'}); lastSp=true; }
        if(!coll){ if(seg){ if(wrap){ const parts=seg.split(/( +)/); for(const p of parts){ if(!p) continue; if(p[0]===' ') pieces.push({k:'sp',s:p,cs,w:tw(p,cs),st:stack,keep:1}); else pieces.push({k:'tx',s:p,cs,w:tw(p,cs),st:stack}); } } else pieces.push({k:'tx',s:seg,cs,w:tw(seg,cs),st:stack}); lastSp=false; } return; }
        const parts=seg.split(' ');
        parts.forEach((p,pi)=>{ if(pi>0){ if(!lastSp){ pieces.push({k:'sp',s:' ',cs,w:tw(' ',cs),st:stack,nb:!wrap}); lastSp=true; } }
          if(p){ if(cs['word-break']==='break-all'||cs['overflow-wrap']==='anywhere'||cs['overflow-wrap']==='break-word'){ pieces.push({k:'tx',s:p,cs,w:tw(p,cs),st:stack,bw:1}); } else pieces.push({k:'tx',s:p,cs,w:tw(p,cs),st:stack}); lastSp=false; } }); });
      continue; }
    if(k.oof){ pieces.push({k:'oof',box:k,w:0}); box.oofs.push(k); continue; }
    if(k.atom||k.inner==='rep'||k.inner==='ctl'){ lay(k,cw,null); pieces.push({k:'at',box:k,w:k.w+(k.m[1]||0)+(k.m[3]||0),st:stack}); lastSp=false; continue; }
    edges(k,cw); k.frags=[];
    const st2=stack.concat([k]);
    pieces.push({k:'op',box:k,w:(k.m[3]||0)+k.b[3]+k.p[3],st:st2});
    walk(k.kids,st2);
    pieces.push({k:'cl',box:k,w:(k.m[1]||0)+k.b[1]+k.p[1],st:st2}); } };
  walk(box.kids,[]);
  // quebra de linha gulosa
  const lines=[]; let cur=[], cw0=0, grp=[], gw=0;
  const nl=(forced)=>{ lines.push({p:cur,forced}); cur=[]; cw0=0; };
  const visible=()=>cur.some(p=>p.k==='tx'||p.k==='at');
  const flush=()=>{ if(!grp.length) return; if(visible()&&cw0+gw>cw+0.5){ while(cur.length&&cur[cur.length-1].k==='sp'&&!cur[cur.length-1].keep){ cw0-=cur[cur.length-1].w; cur.pop(); } nl(false); }
    for(const p of grp){ if(p.bw&&cw0+p.w>cw+0.01&&p.s.length>1){ // quebra a palavra no meio
        let s=p.s; while(s){ let n=s.length; while(n>1&&cw0+tw(s.slice(0,n),p.cs)>cw+0.01) n--; const a=s.slice(0,n); cur.push({k:'tx',s:a,cs:p.cs,w:tw(a,p.cs),st:p.st}); cw0+=tw(a,p.cs); s=s.slice(n); if(s) nl(false); } continue; }
      cur.push(p); cw0+=p.w; }
    grp=[]; gw=0; };
  for(const p of pieces){
    if(p.k==='br'){ flush(); nl(true); continue; }
    if(p.k==='sp'&&!p.nb){ flush(); if(!visible()&&!p.keep){ continue; } cur.push(p); cw0+=p.w; continue; }
    if(p.k==='at'){ flush(); grp.push(p); gw+=p.w; flush(); continue; }
    grp.push(p); gw+=p.w; }
  flush(); if(cur.length) nl(false);
  // posições
  const ta=box.cs['text-align']||'start'; let y=y0, maxW=0; const clamp=+box.cs['-webkit-line-clamp']||0;
  box.lines=[]; let nlines=0;
  for(let li=0;li<lines.length;li++){ const L0=lines[li]; let ps=L0.p;
    while(ps.length&&ps[ps.length-1].k==='sp'&&!ps[ps.length-1].keep) ps.pop();
    const has=ps.some(p=>p.k==='tx'||p.k==='at')||L0.forced;
    if(!has){ for(const p of ps) if(p.k==='oof'){ p.box.sx=x0; p.box.sy=y; } continue; }
    if(clamp&&nlines>=clamp) break;
    let w=0; for(const p of ps) w+=p.w||0; maxW=Math.max(maxW,w);
    let x=x0+(ta==='center'?(cw-w)/2:(ta==='right'||ta==='end')?cw-w:0); if(ta==='center'&&w>cw) x=x0;
    // altura da linha (struts + pedaços)
    let A=0,D=0; const strut=cs=>{ const f=fmet(cs), lh=lineH(cs), a=f.asc*cs.fs, d=f.desc*cs.fs, hl=(lh-(a+d))/2; return [a+hl,d+hl]; };
    { const [a,d]=strut(box.cs); A=a; D=d; }
    const frags=[]; let run=null;
    for(const p of ps){
      if(p.k==='tx'||p.k==='sp'){ const sh=shiftOf(p.st); if(p.k==='tx'||run){ if(run&&run.cs===p.cs&&run.sh===sh&&run.st===p.st){ run.s+=p.s; run.w+=p.w; } else { run={k:'t',s:p.s,cs:p.cs,x,w:p.w,sh,st:p.st}; frags.push(run); const [a,d]=strut(p.cs); A=Math.max(A,a+sh); D=Math.max(D,d-sh); } } x+=p.w; continue; }
      run=null;
      if(p.k==='op'){ p.box.frags.push({line:box.lines.length,x0:x+(p.box.m[3]||0)}); const [a,d]=strut(p.box.cs); A=Math.max(A,a); D=Math.max(D,d); x+=p.w; continue; }
      if(p.k==='cl'){ const f=p.box.frags[p.box.frags.length-1]; if(f&&f.line===box.lines.length) f.x1=x+p.box.b[1]+p.box.p[1]; else p.box.frags.push({line:box.lines.length,x0:x0,x1:x+p.box.b[1]+p.box.p[1]}); x+=p.w; continue; }
      if(p.k==='oof'){ p.box.sx=x; p.box.sy=y; continue; }
      if(p.k==='at'){ const k=p.box, mh=k.h+(k.m[0]||0)+(k.m[2]||0); const va=k.cs['vertical-align']||'baseline';
        let a, d; if(va==='middle'){ const xh=0.5*box.cs.fs*0.48; a=mh/2+xh; d=mh/2-xh; } else if(va==='top'||va==='bottom'||va==='text-top'||va==='text-bottom'){ a=0; d=0; }
        else { const bl=(k.inner==='flow'&&k.lines&&k.lines.length&&(k.cs['overflow-y']||'visible')==='visible')?k.bN:(k.inner==='flex'||k.inner==='grid')&&k.b1!=null&&k.b1<k.h?k.b1:k.h; a=(k.m[0]||0)+bl; d=mh-a; const sh=shiftOf(p.st)+vshift(va,box.cs); a+=sh; d-=sh; }
        frags.push({k:'a',box:k,x:x+(k.m[3]||0),va,a,mh}); A=Math.max(A,a); D=Math.max(D,d); x+=p.w; } }
    let lh=A+D; for(const f of frags) if(f.k==='a'&&(f.va==='top'||f.va==='bottom'||f.va==='text-top'||f.va==='text-bottom')&&f.mh>lh){ D+=f.mh-lh; lh=f.mh; }
    const base=y+A;
    for(const f of frags){ if(f.k==='t'){ f.y=base-f.sh; } else { const k=f.box; k.x=f.x; if(f.va==='top'||f.va==='text-top') k.y=y+(k.m[0]||0); else if(f.va==='bottom'||f.va==='text-bottom') k.y=y+lh-f.mh+(k.m[0]||0); else k.y=base-f.a+(k.m[0]||0); } }
    box.lines.push({y,h:lh,base,frags,w});
    if(box.b1==null) box.b1=base; box.bN=base;
    y+=lh; nlines++; }
  if(clamp&&nlines>=clamp&&box.lines.length){ const ln=box.lines[box.lines.length-1]; const t=ln.frags.filter(f=>f.k==='t').pop(); if(t&&lines.length>nlines) t.s=t.s.replace(/\s*\S{0,3}$/,'')+'…'; }
  // retângulos das caixas inline (fundo, borda, foco)
  for(const line of box.lines) line.decos=[];
  for(const k of collectInl(box.kids)){ const segs=[]; for(const f of k.frags||[]){ const ln=box.lines[f.line]; if(!ln) continue; const fm=fmet(k.cs), a=fm.asc*k.cs.fs, d=fm.desc*k.cs.fs;
      segs.push({x:f.x0,y:ln.base-a-k.p[0]-k.b[0],w:Math.max(0,(f.x1!=null?f.x1:x0+cw)-f.x0),h:a+d+k.p[0]+k.p[2]+k.b[0]+k.b[2],line:f.line}); }
    k.segs=segs; for(const s of segs) box.lines[s.line].decos.push({box:k,s}); }
  box.cW=maxW; return y-y0; }
function collectInl(kids,out){ out=out||[]; for(const k of kids){ if(k.k==='el'&&!k.atom&&!k.oof&&k.inner!=='rep'&&k.inner!=='ctl'&&k.frags){ out.push(k); collectInl(k.kids,out); } } return out; }
function vshift(va,cs){ if(va==='sub') return -cs.fs*0.2; if(va==='super') return cs.fs*0.35; const l=/^-?[\d.]/.test(va)?len(va,cs.fs):null; return l?R(l,lineH(cs)):0; }
function shiftOf(st){ let s=0; if(st) for(const b of st){ const va=b.cs['vertical-align']; if(va&&va!=='baseline'&&va!=='middle') s+=vshift(va,b.par&&b.par.cs||b.cs); } return s; }
// flex
function layFlex(box,cw,dch){ const cs=box.cs; const dir=cs['flex-direction']||'row', row=!/column/.test(dir), rev=/reverse/.test(dir);
  const wrap=/wrap/.test(cs['flex-wrap']||'')&&!/nowrap/.test(cs['flex-wrap']||'');
  const mainAvail=row?cw:dch; const gM=gapOf(cs,row?'column-gap':'row-gap',row?cw:dch||0), gC=gapOf(cs,row?'row-gap':'column-gap',row?dch||0:cw);
  const x0=box.p[3]+box.b[3], y0=box.p[0]+box.b[0];
  const items=[]; for(const k of box.kids){ if(k.oof){ k.sx=x0; k.sy=y0; continue; } items.push(k); }
  items.sort((a,b)=>(+(a.cs&&a.cs.order)||0)-(+(b.cs&&b.cs.order)||0));
  for(const it of items){ if(it.k==='anon'){ it.m=[0,0,0,0]; it.p=[0,0,0,0]; it.b=[0,0,0,0]; } else edges(it,cw);
    const ics=it.cs; const pbM=row?it.p[1]+it.p[3]+it.b[1]+it.b[3]:it.p[0]+it.p[2]+it.b[0]+it.b[2];
    const mM=row?(it.m[1]||0)+(it.m[3]||0):(it.m[0]||0)+(it.m[2]||0); it.mM=mM;
    let basis=null; const fb=ics['flex-basis'];
    if(fb&&fb!=='auto'&&fb!=='content'){ const l=len(fb,ics.fs); if(l&&!(hasPct(l)&&mainAvail==null)) basis=R(l,mainAvail)+(BB(ics)?0:pbM); }
    if(basis==null){ const s=row?(it.k==='el'?specW(it,cw):null):(it.k==='el'?specH(it,dch):null); if(s!=null) basis=s; }
    const basisC=basis==null&&!row;
    if(basis==null){ if(row){ basis=intr(it)[1]; if(it.inner==='rep'){ const r=svgMeta(it).r; const H=it.k==='el'?specH(it,dch):null; if(H!=null&&r) basis=H*r; } } else { const cwI=crossW(it,cw,box); lay(it,cw,dch,cwI,null); basis=it.h; } }
    let mn=0; const mnv=ics[row?'min-width':'min-height'];
    if(mnv&&mnv!=='auto'){ const l=len(mnv,ics.fs); mn=l?R(l,row?cw:dch||0)+(BB(ics)?0:pbM):0; }
    else if(row&&(ics['overflow-x']||'visible')==='visible'&&it.k==='el'){ mn=Math.min(intr(it)[0],it.k==='el'&&specW(it,cw)!=null?specW(it,cw):Infinity); }
    else if(!row&&(ics['overflow-y']||'visible')==='visible'&&it.k==='el'&&it.inner!=='rep'&&it.inner!=='ctl'){ if(basisC) mn=basis; else { const cwI=crossW(it,cw,box); lay(it,cw,null,cwI,null); mn=Math.min(it.h,basis); } }
    let mx=Infinity; const mxv=ics[row?'max-width':'max-height']; if(mxv&&mxv!=='none'){ const l=len(mxv,ics.fs); if(l&&!(hasPct(l)&&(row?cw:dch)==null)) mx=R(l,row?cw:dch)+(BB(ics)?0:pbM); }
    mn=Math.max(mn,pbM);
    it.basis=basis; it.mn=mn; it.mx=mx; it.hyp=Math.max(mn,Math.min(mx,basis));
    it.grow=+(ics['flex-grow']||0)||0; it.shrink=ics['flex-shrink']!=null?+ics['flex-shrink']:1; if(isNaN(it.shrink)) it.shrink=1; }
  // linhas
  const lines=[]; let cur=[], used=0;
  for(const it of items){ const o=it.hyp+it.mM; if(wrap&&cur.length&&mainAvail!=null&&used+gM+o>mainAvail+0.01){ lines.push(cur); cur=[]; used=0; } used+=(cur.length?gM:0)+o; cur.push(it); }
  if(cur.length) lines.push(cur);
  // tamanhos flexíveis
  for(const ln of lines){ for(const it of ln){ it.tgt=it.hyp; it.fz=false; }
    if(mainAvail!=null){ for(let pass=0;pass<4;pass++){ let used=gM*(ln.length-1), sg=0, ss=0; for(const it of ln){ used+=(it.fz?it.tgt:it.basis)+it.mM; if(!it.fz){ sg+=it.grow; ss+=it.shrink*it.basis; } }
        const free=mainAvail-used; let viol=false;
        if(free>0&&sg>0){ for(const it of ln){ if(it.fz) continue; const t=it.basis+free*it.grow/sg; it.tgt=Math.max(it.mn,Math.min(it.mx,t)); if(it.tgt!==t){ it.fz=true; viol=true; } } }
        else if(free<0&&ss>0){ for(const it of ln){ if(it.fz) continue; const t=it.basis+free*it.shrink*it.basis/ss; it.tgt=Math.max(it.mn,Math.min(it.mx,t)); if(it.tgt!==t){ it.fz=true; viol=true; } } }
        else { for(const it of ln) if(!it.fz) it.tgt=it.hyp; }
        if(!viol) break; } } }
  // tamanho cruzado
  const crossDef=row?dch:cw; let totalCross=0; const lcs=[];
  for(const ln of lines){ let lc=0;
    for(const it of ln){ const ics=it.cs;
      if(row){ lay(it,cw,dch,it.tgt,(it.k==='el'&&specH(it,dch)!=null)?null:null); }
      else { const cwI=crossW(it,cw,box); lay(it,cw,dch,cwI,it.tgt); }
      const oc=row?it.h+(it.m[0]||0)+(it.m[2]||0):it.w+(it.m[1]||0)+(it.m[3]||0); lc=Math.max(lc,oc); }
    lcs.push(lc); totalCross+=lc; }
  totalCross+=gC*Math.max(0,lines.length-1);
  if(lines.length===1&&crossDef!=null) lcs[0]=crossDef;
  else if(crossDef!=null&&lines.length>1&&(!cs['align-content']||cs['align-content']==='normal'||cs['align-content']==='stretch')){ const extra=crossDef-totalCross; if(extra>0) for(let i=0;i<lcs.length;i++) lcs[i]+=extra/lines.length; }
  // estica e posiciona
  let cpos=row?y0:x0; let maxMain=0;
  const acnt=cs['align-content']||'normal'; if(crossDef!=null&&lines.length>1){ const used=lcs.reduce((a,b)=>a+b,0)+gC*(lines.length-1), free=crossDef-used; if(free>0){ if(acnt==='center') cpos+=free/2; else if(acnt==='flex-end'||acnt==='end') cpos+=free; } }
  lines.forEach((ln,li)=>{ const lc=lcs[li];
    for(const it of ln){ const al=alignOf(it,box); const auto=row?(it.m[0]==null||it.m[2]==null):(it.m[1]==null||it.m[3]==null);
      if(al==='stretch'&&!auto){ if(row){ if(it.k!=='el'||specH(it,dch)==null){ const h=Math.max(0,lc-(it.m[0]||0)-(it.m[2]||0)); if(Math.abs(h-it.h)>0.5) lay(it,cw,dch,it.tgt,clampHit(it,h,dch)); } } } }
    let used=gM*(ln.length-1); for(const it of ln) used+=(row?it.w:it.h)+it.mM;
    let free=(mainAvail!=null?mainAvail:used)-used; let autos=0; for(const it of ln){ if(row){ if(it.m[3]==null) autos++; if(it.m[1]==null) autos++; } else { if(it.m[0]==null) autos++; if(it.m[2]==null) autos++; } }
    let pos=row?x0:y0, between=gM; const jc=cs['justify-content']||'normal';
    if(autos&&free>0){ /* margens auto ficam com a sobra */ } else if(free>0||jc==='center'){ const n=ln.length;
      if(jc==='center') pos+=free/2; else if(jc==='flex-end'||jc==='end'||jc==='right') pos+=free; else if(jc==='space-between'&&n>1&&free>0) between+=free/(n-1); else if(jc==='space-around'&&free>0){ pos+=free/n/2; between+=free/n; } else if(jc==='space-evenly'&&free>0){ pos+=free/(n+1); between+=free/(n+1); } }
    const per=autos&&free>0?free/autos:0;
    const seq=rev?ln.slice().reverse():ln; if(rev&&!(autos&&free>0)&&(jc==='normal'||jc==='flex-start'||jc==='start')) pos+=Math.max(0,free);
    for(const it of seq){ const ms=row?it.m[3]:it.m[0], me=row?it.m[1]:it.m[2];
      pos+=ms==null?per:ms; if(row) it.x=pos; else it.y=pos; pos+=(row?it.w:it.h)+(me==null?per:me)+between;
      const oc=row?it.h+(it.m[0]||0)+(it.m[2]||0):it.w+(it.m[1]||0)+(it.m[3]||0); const al=alignOf(it,box); let off=0;
      const cms=row?it.m[0]:it.m[3], cme=row?it.m[2]:it.m[1];
      if(cms==null&&cme==null) off=(lc-oc)/2; else if(cms==null) off=lc-oc; else if(al==='center') off=(lc-oc)/2; else if(al==='flex-end'||al==='end'||al==='self-end') off=lc-oc;
      if(row) it.y=cpos+off+(it.m[0]||0); else it.x=cpos+off+(it.m[3]||0); }
    maxMain=Math.max(maxMain,pos-between-(row?x0:y0));
    cpos+=lc+gC; });
  const f=items[0]; if(f){ box.b1=f.y+(f.b1!=null?f.b1:f.h); }
  if(row){ box.cW=maxMain; return lines.length?lcs.reduce((a,b)=>a+b,0)+gC*(lines.length-1):0; }
  box.cW=Math.max(0,...lcs); return mainAvail!=null?Math.max(mainAvail,maxMain):maxMain; }
function clampHit(it,h,dch){ return it.k==='el'?clampH(it,h,dch):h; }
function alignOf(it,box){ const s=it.cs&&it.cs['align-self']; if(s&&s!=='auto') return s==='normal'?'stretch':s; const a=box.cs['align-items']; return !a||a==='normal'?'stretch':a; }
function crossW(it,cw,box){ if(it.k!=='el') return Math.max(0,cw); const s=specW(it,cw); if(s!=null) return clampW(it,s,cw); const al=alignOf(it,box); const m=(it.m[1]||0)+(it.m[3]||0);
  if(al==='stretch'&&it.m[1]!=null&&it.m[3]!=null) return clampW(it,Math.max(0,cw-m),cw);
  const [a,b]=intr(it); return clampW(it,Math.min(Math.max(a,cw-m),b),cw); }
// grid
function tracks(spec,avail,cs,gap){ if(!spec||spec==='none') return null; const out=[];
  const one=t=>{ t=t.trim(); let m;
    if((m=/^minmax\((.*)\)$/.exec(t))){ const [a,b]=splitTop(m[1],','); const mn=len(a,cs.fs), mx=len(b,cs.fs); return {mn:mn&&mn.fr==null?R(mn,avail):(a==='auto'||a==='min-content'?'auto':0),fr:mx&&mx.fr!=null?mx.fr:null,mx:mx&&mx.fr==null?R(mx,avail):(b==='auto'||b==='max-content'?'auto':null)}; }
    if((m=/^fit-content\((.*)\)$/.exec(t))){ const l=len(m[1],cs.fs); return {mn:'auto',mx:'auto',cap:l?R(l,avail):null}; }
    if(t==='auto'||t==='max-content'||t==='min-content') return {mn:'auto',mx:'auto'};
    const l=len(t,cs.fs); if(l&&l.fr!=null) return {mn:'auto0',fr:l.fr}; if(l) return {fix:R(l,avail)}; return {mn:'auto',mx:'auto'}; };
  for(const t of splitTop(spec,' ')){ if(/^\[/.test(t)) continue; const m=/^repeat\(\s*([^,]+),(.*)\)$/.exec(t);
    if(m){ const inner=splitTop(m[2].trim(),' ').filter(x=>!/^\[/.test(x)).map(one); let n=parseInt(m[1],10);
      if(/auto-(fill|fit)/.test(m[1])){ const sz=inner.reduce((s,tk)=>s+(tk.fix!=null?tk.fix:typeof tk.mn==='number'?tk.mn:0),0)||1; n=Math.max(1,Math.floor(((avail||VW)+gap)/(sz+gap*inner.length))); out.fit=/auto-fit/.test(m[1]); }
      for(let i=0;i<n;i++) for(const x of inner) out.push(Object.assign({},x)); } else out.push(one(t)); }
  return out; }
function gridCount(box){ const t=tracks(box.cs['grid-template-columns'],box.cw||VW,box.cs,gapOf(box.cs,'column-gap',0)); return t?t.length:1; }
function lineSpec(v){ if(!v||v==='auto') return {s:null,n:1}; const p=v.split('/').map(x=>x.trim()); let s=null,n=1; const a=p[0], b=p[1];
  if(/^span\s+(\d+)/.test(a)) n=+/^span\s+(\d+)/.exec(a)[1]; else if(/^-?\d+$/.test(a)) s=+a;
  if(b!=null){ if(/^span\s+(\d+)/.test(b)) n=+/^span\s+(\d+)/.exec(b)[1]; else if(/^-?\d+$/.test(b)&&s!=null){ const e=+b; n=e<0?-1:Math.max(1,e-s); } }
  return {s,n}; }
function layGrid(box,cw,dch){ const cs=box.cs; const gC=gapOf(cs,'column-gap',cw), gR=gapOf(cs,'row-gap',dch||0);
  const x0=box.p[3]+box.b[3], y0=box.p[0]+box.b[0];
  let cols=tracks(cs['grid-template-columns'],cw,cs,gC)||[{mn:'auto0',fr:1}]; const items=[];
  for(const k of box.kids){ if(k.oof){ k.sx=x0; k.sy=y0; continue; } items.push(k); }
  items.sort((a,b)=>(+(a.cs&&a.cs.order)||0)-(+(b.cs&&b.cs.order)||0));
  let nc=cols.length; let r=0,c=0; const occ=[];
  const used=(rr,cc)=>occ[rr]&&occ[rr][cc];
  for(const it of items){ const ics=it.cs||{}; const cl=lineSpec(ics['grid-column']||(ics['grid-column-start']?ics['grid-column-start']+(ics['grid-column-end']?' / '+ics['grid-column-end']:''):null)); const rl=lineSpec(ics['grid-row']);
    let span=cl.n<0?nc-((cl.s||1)-1):Math.min(cl.n,nc); let sc=cl.s!=null?(cl.s<0?nc+1+cl.s:cl.s)-1:null; if(sc!=null&&cl.n<0) span=Math.max(1,nc-sc);
    if(rl.s!=null){ r=rl.s-1; c=sc!=null?sc:0; }
    else if(sc!=null){ if(sc<c) r++; c=sc; }
    else { for(;;){ if(c+span>nc){ r++; c=0; continue; } let ok=true; for(let i=0;i<span;i++) if(used(r,c+i)) ok=false; if(ok) break; c++; } }
    it.gr=r; it.gc=c; it.gs=span; it.grs=Math.max(1,rl.n);
    for(let rr=r;rr<r+it.grs;rr++){ occ[rr]=occ[rr]||[]; for(let i=0;i<span;i++) occ[rr][c+i]=1; }
    c+=span; if(c>=nc&&rl.s==null){ c=0; r++; } }
  if(cols.fit){ let maxc=0; for(const it of items) maxc=Math.max(maxc,it.gc+it.gs); if(maxc<nc&&maxc>0){ cols=cols.slice(0,maxc); nc=maxc; } }
  // colunas
  const sz=new Array(nc).fill(0); let fixed=0, frs=0;
  for(let i=0;i<nc;i++){ const t=cols[i]; if(t.fix!=null){ sz[i]=t.fix; } else if(t.fr!=null){ frs+=t.fr; sz[i]=typeof t.mn==='number'?t.mn:0; } else { let m=0, mi=0; for(const it of items) if(it.gc===i&&it.gs===1){ const [a,b]=intr(it); m=Math.max(m,b+mpx(it)); mi=Math.max(mi,a+mpx(it)); } t.cmin=mi; sz[i]=t.cap!=null?Math.min(m,t.cap):(typeof t.mx==='number'?Math.min(m,t.mx):m); if(typeof t.mn==='number') sz[i]=Math.max(sz[i],t.mn); } }
  for(let i=0;i<nc;i++) if(cols[i].fr==null) fixed+=sz[i];
  const gaps=gC*(nc-1); let free=cw-fixed-gaps;
  if(frs>0){ if(free<0){ // colunas auto encolhem até o mínimo
      for(let i=0;i<nc;i++) if(cols[i].fr==null&&cols[i].fix==null&&cols[i].cmin!=null){ const can=sz[i]-cols[i].cmin; const take=Math.min(can,-free); sz[i]-=take; free+=take; if(free>=0) break; } }
    let rem=Math.max(0,free), fr=frs; const done=new Array(nc).fill(false);
    for(let pass=0;pass<3;pass++){ const unit=fr>0?rem/fr:0; let again=false; for(let i=0;i<nc;i++){ const t=cols[i]; if(t.fr==null||done[i]) continue; const want=unit*t.fr; const mn=typeof t.mn==='number'?t.mn:0; if(want<mn){ sz[i]=mn; done[i]=true; rem-=mn; fr-=t.fr; again=true; } } if(!again){ for(let i=0;i<nc;i++){ const t=cols[i]; if(t.fr!=null&&!done[i]) sz[i]=unit*t.fr; } break; } } }
  else if(free>0){ const autos=[]; for(let i=0;i<nc;i++) if(cols[i].fix==null&&cols[i].cap==null&&cols[i].mx!=='fixed') autos.push(i); const jc=cs['justify-content']; if(autos.length&&(!jc||jc==='normal'||jc==='stretch')) for(const i of autos) sz[i]+=free/autos.length; }
  else if(free<0){ let shr=-free; for(let i=0;i<nc&&shr>0;i++){ const t=cols[i]; if(t.fix==null&&t.cmin!=null){ const can=sz[i]-t.cmin; const take=Math.min(can,shr); sz[i]-=take; shr-=take; } } }
  const cx=[]; { let x=x0; for(let i=0;i<nc;i++){ cx.push(x); x+=sz[i]+gC; } }
  // linhas
  let nr=0; for(const it of items) nr=Math.max(nr,it.gr+it.grs);
  const rt=tracks(cs['grid-template-rows'],dch,cs,gR)||[]; const ar=cs['grid-auto-rows']; const art=ar?tracks(ar,dch,cs,gR):null;
  const rdef=i=>rt[i]||(art&&art[0])||{mn:'auto',mx:'auto'};
  nr=Math.max(nr,rt.length);
  const rh=new Array(nr).fill(0);
  for(const it of items){ const w=sz.slice(it.gc,it.gc+it.gs).reduce((a,b)=>a+b,0)+gC*(it.gs-1); it.cellW=w;
    const js=(it.cs&&it.cs['justify-self'])||cs['justify-items']||'stretch'; let fw=null;
    if(it.k==='el') edges(it,w); else { it.m=[0,0,0,0]; it.p=[0,0,0,0]; it.b=[0,0,0,0]; }
    if(it.k!=='el'||specW(it,w)==null){ if(js==='stretch'||js==='normal'||js==='auto') fw=Math.max(0,w-mpx(it)); else { const [a,b]=intr(it); fw=Math.min(Math.max(a,w-mpx(it)),b); } if(fw!=null&&it.k==='el') fw=clampW(it,fw,w); }
    lay(it,w,null,fw,null); if(it.grs===1) rh[it.gr]=Math.max(rh[it.gr],it.h+(it.m[0]||0)+(it.m[2]||0)); }
  { let fixedH=0, frs2=0; for(let i=0;i<nr;i++){ const t=rdef(i); if(t.fix!=null){ rh[i]=t.fix; fixedH+=rh[i]; } else if(t.fr!=null){ frs2+=t.fr; } else fixedH+=rh[i]; }
    if(frs2>0){ if(dch!=null){ const rem=Math.max(0,dch-fixedH-gR*(nr-1)); for(let i=0;i<nr;i++){ const t=rdef(i); if(t.fr!=null) rh[i]=Math.max(t.mn==='auto0'?rh[i]:(typeof t.mn==='number'?t.mn:0),rem*t.fr/frs2); } } }
    else if(dch!=null&&nr>0){ const ac=cs['align-content']; if(!ac||ac==='normal'||ac==='stretch'){ const rem=dch-fixedH-gR*(nr-1); const autos=[]; for(let i=0;i<nr;i++){ const t=rdef(i); if(t.fix==null) autos.push(i); } if(rem>0&&autos.length) for(const i of autos) rh[i]+=rem/autos.length; } } }
  const ry=[]; { let y=y0; for(let i=0;i<nr;i++){ ry.push(y); y+=rh[i]+gR; } }
  for(const it of items){ const h=rh.slice(it.gr,it.gr+it.grs).reduce((a,b)=>a+b,0)+gR*(it.grs-1); const as=(it.cs&&it.cs['align-self']&&it.cs['align-self']!=='auto')?it.cs['align-self']:(cs['align-items']||'stretch');
    if((as==='stretch'||as==='normal')&&it.k==='el'&&specH(it,null)==null&&it.m[0]!=null&&it.m[2]!=null){ const hh=Math.max(0,h-(it.m[0]||0)-(it.m[2]||0)); if(Math.abs(hh-it.h)>0.5) lay(it,it.cellW,null,it.w,clampH(it,hh,null)); }
    const oh=it.h+(it.m[0]||0)+(it.m[2]||0); let off=0; if(as==='center') off=(h-oh)/2; else if(as==='end'||as==='flex-end') off=h-oh;
    const js=(it.cs&&it.cs['justify-self'])||cs['justify-items']||'stretch'; const ow=it.w+mpx(it); let offx=0; if(js==='center') offx=(it.cellW-ow)/2; else if(js==='end'||js==='right') offx=it.cellW-ow;
    if(it.m[3]==null&&it.m[1]==null) offx=(it.cellW-it.w)/2;
    it.x=cx[it.gc]+offx+(it.m[3]||0); it.y=(ry[it.gr]||y0)+off+(it.m[0]||0); }
  const f=items[0]; if(f) box.b1=f.y+(f.b1!=null?f.b1:f.h);
  box.cW=sz.reduce((a,b)=>a+b,0)+gaps;
  return nr?rh.reduce((a,b)=>a+b,0)+gR*(nr-1):0; }
// posicionados (absolute/fixed): o layout acontece na hora de pintar, quando a caixa do bloco de contenção já tem posição
function layAbs(box,cbx,cby,cbw,cbh,sx,sy){ edges(box,cbw); const cs=box.cs, fs=cs.fs;
  const g=p=>{ const v=cs[p]; if(v==null||v==='auto') return null; const l=len(v,fs); return l?R(l,p==='top'||p==='bottom'?cbh:cbw):null; };
  const Lf=g('left'), Rt=g('right'), Tp=g('top'), Bt=g('bottom');
  let w=specW(box,cbw); const ml0=box.m[3]||0, mr0=box.m[1]||0, mt0=box.m[0]||0, mb0=box.m[2]||0;
  if(w==null){ if(Lf!=null&&Rt!=null) w=cbw-Lf-Rt-ml0-mr0; else { const [a,b]=intr(box); const av=cbw-(Lf||0)-(Rt||0)-ml0-mr0; w=box.inner==='rep'?a:Math.min(Math.max(a,av),b); } w=clampW(box,Math.max(0,w),cbw); }
  let fh=null; if(specH(box,cbh)==null&&Tp!=null&&Bt!=null) fh=clampH(box,Math.max(0,cbh-Tp-Bt-mt0-mb0),cbh);
  lay(box,cbw,cbh,w,fh);
  let x,y;
  if(Lf!=null&&Rt!=null&&box.m[3]==null&&box.m[1]==null) x=cbx+Lf+(cbw-Lf-Rt-box.w)/2; else if(Lf!=null) x=cbx+Lf+ml0; else if(Rt!=null) x=cbx+cbw-Rt-mr0-box.w; else x=sx+ml0;
  if(Tp!=null&&Bt!=null&&box.m[0]==null&&box.m[2]==null) y=cby+Tp+(cbh-Tp-Bt-box.h)/2; else if(Tp!=null) y=cby+Tp+mt0; else if(Bt!=null) y=cby+cbh-Bt-mb0-box.h; else y=sy+mt0;
  box.x=x; box.y=y; }

// ---------- pintura (lista de desenho) ----------
let OUT, FOC, LAYERS, SCN, CURLAYER, RECTS;
const r1=v=>Math.round(v*10)/10;
function radii(cs,w,h){ const g=p=>{ const v=cs[p]; if(!v||v==='0') return 0; const l=len(v.split(' ')[0],cs.fs); return l?Math.max(0,R(l,Math.min(w,h))):0; };
  let a=g('border-top-left-radius'), b=g('border-top-right-radius'), c=g('border-bottom-right-radius'), d=g('border-bottom-left-radius'); if(!a&&!b&&!c&&!d) return 0;
  const f=Math.min(1,w/((a+b)||1),w/((d+c)||1),h/((a+d)||1),h/((b+c)||1)); a*=f; b*=f; c*=f; d*=f; return a===b&&b===c&&c===d?r1(a):[r1(a),r1(b),r1(c),r1(d)]; }
function shadows(cs,x,y,w,h,rad,al){ const v=cs['box-shadow']; if(!v||v==='none') return;
  for(const s of splitTop(v,',').reverse()){ const t=splitTop(s,' '); if(t.includes('inset')) continue; const nums=[]; let c=null; for(const u of t){ const l=/^-?[\d.]/.test(u)?len(u,cs.fs):null; if(l&&nums.length<4) nums.push(R(l,0)); else c=color(u,cs.col)||c; }
    if(!c) c=cs.col; if(c[3]===0) continue; const [ox,oy,bl,sp]=[nums[0]||0,nums[1]||0,nums[2]||0,nums[3]||0];
    OUT.push(['sh',r1(x),r1(y),r1(w),r1(h),rad,r1(ox),r1(oy),r1(bl),r1(sp),col4(c,al)]); } }
function backgrounds(box,cs,x,y,w,h,rad,al){
  const bc=color(cs['background-color'],cs.col); if(bc&&bc[3]>0) OUT.push(['r',r1(x),r1(y),r1(w),r1(h),rad,col4(bc,al)]);
  const bi=cs['background-image']; if(bi&&bi!=='none'){ const layers=splitTop(bi,',').reverse();
    for(const l of layers){ const g=gradient(l,cs.col); if(g){ let ln; if(g.k==='l'){ const a=g.a*Math.PI/180; ln=Math.abs(w*Math.sin(a))+Math.abs(h*Math.cos(a)); } else ln=Math.max(w,h)/2;
        const st=gradStops(g,ln).map(([p,c])=>[p,col4(c,al)]); OUT.push(['g',r1(x),r1(y),r1(w),r1(h),rad,g.k,r1(g.a),g.cx,g.cy,st]); continue; }
      const m=/^url\(\s*["']?(data:image\/svg\+xml[^"')]*)["']?\s*\)$/.exec(l); if(m){ const s=m[1]; const k=s.indexOf(','); const body=s.slice(k+1); let src; try{ src=/;base64/.test(s.slice(0,k))?G.atob(body):decodeURIComponent(body); }catch(e){ src=null; } if(src) OUT.push(['s',r1(x),r1(y),r1(w),r1(h),I.svgId(src),2,al]); } } } }
function borders(cs,x,y,w,h,b,rad,al){ if(!b[0]&&!b[1]&&!b[2]&&!b[3]) return; const c=SIDES.map(s=>{ const v=cs['border-'+s+'-color']; return col4(color(v||'currentcolor',cs.col)||cs.col,al); });
  OUT.push(['b',r1(x),r1(y),r1(w),r1(h),rad,b.map(r1),c]); }
function transl(cs,w,h){ const t=cs.transform; if(!t||t==='none'||cs['animation-name']&&cs['animation-name']!=='none') return null; let dx=0,dy=0; const re=/translate(X|Y|3d)?\(([^)]*)\)/g; let m, any=false;
  while((m=re.exec(t))){ any=true; const a=splitTop(m[2],','); const f=(v,base)=>{ const l=len(v,cs.fs); return l?R(l,base):0; };
    if(m[1]==='X') dx+=f(a[0],w); else if(m[1]==='Y') dy+=f(a[0],h); else { dx+=f(a[0],w); dy+=f(a[1]||'0',h); } }
  return any?[dx,dy]:null; }
function relOff(box,cbw,cbh){ const cs=box.cs; const g=(p,base)=>{ const v=cs[p]; if(v==null||v==='auto') return null; const l=len(v,cs.fs); return l?R(l,base):null; };
  const l=g('left',cbw), r=g('right',cbw), t=g('top',cbh), b=g('bottom',cbh); return [l!=null?l:r!=null?-r:0, t!=null?t:b!=null?-b:0]; }
function isStack(box){ const cs=box.cs; if(box.pos!=='static') return true; const ox=cs['overflow-x'], oy=cs['overflow-y']; if(ox&&ox!=='visible'||oy&&oy!=='visible') return true; const op=cs.opacity; if(op!=null&&+op<1) return true; return false; }
function zOf(box){ const z=box.cs['z-index']; return z&&z!=='auto'?parseInt(z,10)||0:0; }
function paint(box,px,py,al,st,ctx){ // st: {deleg, inBtn, sc}
  const cs=box.cs; let x=px+box.x, y=py+box.y;
  if(box.pos==='relative'||box.pos==='sticky'){ const p=box.par; const [dx,dy]=relOff(box,p&&p.cw||VW,p&&p.ch||VH); x+=dx; y+=dy; }
  const tr=transl(cs,box.w,box.h); if(tr){ x+=tr[0]; y+=tr[1]; }
  let op=cs.opacity!=null?+cs.opacity:1; if(isNaN(op)) op=1; if(op<=0.01&&cs['animation-name']&&cs['animation-name']!=='none') op=1;
  const a=al*op;
  box.ax=x; box.ay=y;
  const el=box.el; if(el&&!box.pe){ el._lay={x,y,w:box.w,h:box.h,sw:box.w,sh:box.h,cw:box.cw||0,ch:box.ch||0,sy:0}; if(el._nid) RECTS[el._nid]=[r1(x),r1(y),r1(box.w),r1(box.h),st.sc==null?0:st.sc]; }
  if(a<=0.01) return;
  const vis=(cs.visibility||'visible')!=='hidden';
  const w=box.w, h=box.h, rad=radii(cs,w,h);
  if(vis&&box.k==='el'){ shadows(cs,x,y,w,h,rad,a); backgrounds(box,cs,x,y,w,h,rad,a); borders(cs,x,y,w,h,box.b,rad,a); }
  // foco
  let st2=st; if(el&&!box.pe){ const r=focusOf(box,el,st); st2=r.st; if(r.e){ r.e[1]=r1(x); r.e[2]=r1(y); r.e[3]=r1(w); r.e[4]=r1(h); FOC.push(r.e); } }
  // conteúdo
  if(box.inner==='rep'){ if(vis){ if(rad) OUT.push(['c',r1(x),r1(y),r1(w),r1(h),rad]); paintRep(box,x,y,a); if(rad) OUT.push(['/c']); } return; }
  if(box.inner==='ctl'){ if(vis) paintCtl(box,x,y,a); return; }
  const ox=cs['overflow-x']||'visible', oy=cs['overflow-y']||'visible'; const clip=ox!=='visible'||oy!=='visible';
  const scr=ox==='auto'||ox==='scroll'||oy==='auto'||oy==='scroll';
  let cx=x+box.b[3], cy=y+box.b[0], cw2=w-box.b[1]-box.b[3], ch2=h-box.b[0]-box.b[2];
  if(clip){ const ir=typeof rad==='number'?Math.max(0,rad-box.b[0]):rad;
    if(scr&&el){ const id=I.nidOf(el); const sw=Math.max(cw2,box.p[3]+(box.cW||0)+box.p[1]), sh=Math.max(ch2,box.p[0]+(box.ch||0)+box.p[2],ovfB(box,0)-box.b[0]+box.p[2]);
      OUT.push(['sc',id,r1(cx),r1(cy),r1(cw2),r1(ch2),r1(sw),r1(sh),ir,oy==='auto'||oy==='scroll'?1:0,ox==='auto'||ox==='scroll'?1:0,st.sc==null?0:st.sc,CURLAYER]); el._lay.sh=sh; el._lay.sw=sw; el._lay.ch=ch2; el._lay.cw=cw2; st2=Object.assign({},st2,{sc:id}); }
    else OUT.push(['c',r1(cx),r1(cy),r1(cw2),r1(ch2),ir]); }
  const stk=isStack(box)?{list:[]}:ctx;
  if(box.inl) paintLines(box,x,y,a,vis,st2,stk);
  else for(const k of box.kids){
    if(k.oof){ stk.list.push({k,px:x,py:y,al:a,st:st2,z:zOf(k),n:stk.list.length}); continue; }
    if(k.k==='el'&&k.pos!=='static'){ stk.list.push({k,px:x,py:y,al:a,st:st2,z:zOf(k),n:stk.list.length,rel:1}); continue; }
    if(k.k==='el'||k.k==='anon') paint(k,x,y,a,st2,stk); }
  if(stk!==ctx) flush(stk);
  if(clip) OUT.push([scr&&el?'/sc':'/c']); }
// fundo do transbordo dos descendentes (o navegador soma isso na altura de rolagem)
function ovfB(box,d){ let m=0; if(box.inl||d>30) return m;
  for(const k of box.kids||[]){ if(k.oof||k.y==null||!(k.k==='el'||k.k==='anon')) continue; let h=k.h||0;
    const c=k.cs&&((k.cs['overflow-y']||'visible')!=='visible'); if(!c){ const e=ovfB(k,d+1); if(e>h) h=e; }
    m=Math.max(m,k.y+h+((k.m&&k.m[2])||0)); } return m; }
function flush(stk){ const L=stk.list; L.sort((a,b)=>a.z-b.z||a.n-b.n); for(const d of L){ const k=d.k;
  if(k.oof){ const fixed=k.pos==='fixed'; let cbx,cby,cbw,cbh;
    if(fixed||!k.cb){ cbx=0; cby=0; cbw=VW; cbh=VH; } else { const c=k.cb; cbx=c.ax+c.b[3]; cby=c.ay+c.b[0]; cbw=c.w-c.b[1]-c.b[3]; cbh=c.h-c.b[0]-c.b[2]; }
    const par=k.par; const sx=d.px+(k.sx!=null?k.sx:(par&&par.p?par.p[3]+par.b[3]:0)), sy=d.py+(k.sy!=null?k.sy:(par&&par.p?par.p[0]+par.b[0]:0));
    layAbs(k,cbx,cby,cbw,cbh,sx,sy);
    const top=k.el&&k.el.parentNode===G.document.body; let li=null;
    if(top&&k.w*k.h>=VW*VH*0.45){ li=LAYERS.length; LAYERS.push(kindOf(k.el)); }
    const prev=CURLAYER; if(li!=null) CURLAYER=li;
    if(fixed) OUT.push(['fx']);
    paint(k,0,0,d.al,fixed?Object.assign({},d.st,{sc:-1}):d.st,{list:[]});
    if(fixed) OUT.push(['/fx']);
    CURLAYER=prev; }
  else paint(k,d.px,d.py,d.al,d.st,{list:[]}); } }
function kindOf(el){ const id=el.id; return id==='gameWrap'?'game':id==='modalWrap'?'modal':id==='sheetWrap'?'sheet':id==='splash'?'splash':'full'; }
function paintLines(box,x,y,al,vis,st,stk){
  for(const k of box.oofs||[]) stk.list.push({k,px:x,py:y,al,st,z:zOf(k),n:stk.list.length});
  for(const ln of box.lines||[]){
    if(vis) for(const d of ln.decos){ const k=d.box, s=d.s, cs=k.cs; if(cs.visibility==='hidden') continue; const rad=radii(cs,s.w,s.h);
      backgrounds(k,cs,x+s.x,y+s.y,s.w,s.h,rad,al); borders(cs,x+s.x,y+s.y,s.w,s.h,k.b,rad,al); }
    for(const f of ln.frags){
      if(f.k==='t'){ if(!vis||f.cs.visibility==='hidden') continue; const cs=f.cs; let s=f.s; if(!s.trim()) continue; const c=col4(cs.col,al); if(!c||c[3]<=0) continue;
        let fl=cs.dec||0; if(cs['font-style']==='italic'||cs['font-style']==='oblique') fl|=4;
        OUT.push(['t',r1(x+f.x),r1(y+f.y),r1(f.w),cs.fk,r1(cs.fs),c,s,fl]); }
      else { const k=f.box; if(k.pos!=='static'&&k.pos){ stk.list.push({k,px:x,py:y,al,st,z:zOf(k),n:stk.list.length,rel:1}); } else paint(k,x,y,al,st,stk); } } }
  // elementos inline focáveis (links no meio do texto)
  for(const k of collectInl(box.kids)){ if(!k.el||!k.segs||!k.segs.length) continue; const r=focusOf(k,k.el,st); if(!r.e) continue; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const s of k.segs){ x0=Math.min(x0,s.x); y0=Math.min(y0,s.y); x1=Math.max(x1,s.x+s.w); y1=Math.max(y1,s.y+s.h); }
    r.e[1]=r1(x+x0); r.e[2]=r1(y+y0); r.e[3]=r1(x1-x0); r.e[4]=r1(y1-y0); FOC.push(r.e); k.el._lay={x:x+x0,y:y+y0,w:x1-x0,h:y1-y0,sw:0,sh:0,cw:0,ch:0}; } }
function paintRep(box,x,y,al){ const el=box.el, t=el._lname; const cx=x+box.b[3]+box.p[3], cy=y+box.b[0]+box.p[0], cw=box.w-box.b[1]-box.b[3]-box.p[1]-box.p[3], ch=box.h-box.b[0]-box.b[2]-box.p[0]-box.p[2];
  let src=null; if(t==='svg') src=svgSource(el,box.cs); else src=svgMeta(box).src;
  if(!src){ const alt=el.getAttribute&&el.getAttribute('alt'); if(alt) OUT.push(['t',r1(cx),r1(cy+box.cs.fs),r1(tw(alt,box.cs)),box.cs.fk,r1(box.cs.fs),col4(box.cs.col,al),alt,0]); return; }
  const fit=box.cs['object-fit']==='cover'?2:box.cs['object-fit']==='fill'?1:0; OUT.push(['s',r1(cx),r1(cy),r1(cw),r1(ch),I.svgId(src),fit,al]); }
// SVG embutido na página: leva junto o que o CSS do jogo aplica nele (fill/stroke herdados, regras por classe, currentColor)
const SVGSRC=new Map(); const SVG_ALL=new Set([...SVGP,'stop-color','opacity','display','visibility']);
const escA=v=>String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
const escT=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function svgSource(el,cs){ const raw=I.outer(el); const c=cs.col; const cc=`rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
  const rootX=[]; for(const p of SVGP){ const v=cs[p]; if(v!=null&&v!=='') rootX.push(p+':'+v.replace(/currentcolor/gi,cc)); }
  const key=raw+'\u0001'+rootX.join(';')+'\u0001'+cc; let r=SVGSRC.get(key); if(r) return r;
  const walk=(n,root)=>{ if(n.nodeType===3) return escT(n._d); if(n.nodeType!==1) return '';
    let ex=root?rootX.slice():[]; if(!root){ for(const rl of rulesOf(n,null)){ if(rl.o===0) continue; for(const [p,v] of rl.d.concat(rl.im)) if(SVG_ALL.has(p)) ex.push(p+':'+(v.indexOf('var(')>=0?resolveVars(v,cs.$v,0):v)); } }
    let s='<'+n.tagName; let st=n._attrs.get('style')||'';
    for(const [k,v] of n._attrs){ if(k==='style') continue; s+=' '+k+'="'+escA(v)+'"'; }
    if(root&&!n._attrs.has('xmlns')) s+=' xmlns="http://www.w3.org/2000/svg"';
    const all=(ex.length?ex.join(';')+';':'')+st; if(all) s+=' style="'+escA(all)+'"';
    if(!n.childNodes.length) return s+'/>';
    s+='>'; for(const k of n.childNodes) s+=walk(k,false); return s+'</'+n.tagName+'>'; };
  r=walk(el,true).replace(/currentColor/gi,cc);
  if(SVGSRC.size>600) SVGSRC.clear(); SVGSRC.set(key,r); return r; }
function paintCtl(box,x,y,al){ const el=box.el, cs=box.cs, t=el._lname, ty=(el.type||'text').toLowerCase();
  const cx=x+box.b[3]+box.p[3], cy=y+box.b[0]+box.p[0], cw=box.w-box.b[1]-box.b[3]-box.p[1]-box.p[3], ch=box.h-box.b[0]-box.b[2]-box.p[0]-box.p[2];
  let v=String(el.value==null?'':el.value), ph=el.getAttribute('placeholder')||'';
  if(t==='select'){ const o=el.options&&el.options[el.selectedIndex]; v=o?o.textContent.trim():''; }
  const d={ty:t==='input'?ty:t,v};
  if(ty==='checkbox'||ty==='radio') d.ck=el.checked?1:0;
  if(ty==='range'){ d.min=+(el.getAttribute('min')||0); d.max=+(el.getAttribute('max')||100); d.val=+el.value; }
  if(ty==='password') d.v='•'.repeat(v.length);
  OUT.push(['in',r1(cx),r1(cy),r1(cw),r1(ch),d,ph,cs.fk,r1(cs.fs),col4(cs.col,al),r1(lineH(cs))]); }
function focusOf(box,el,st){ let deleg=st.deleg, inBtn=st.inBtn, nat=st.nat;
  const t=el._lname; const native=/^(button|a|input|select|textarea|summary)$/.test(t)&&(t!=='a'||el._attrs.has('href')||I.hasClick(el));
  const act=native?!inBtn||!nat:(!inBtn&&I.interactive(el,deleg));
  const st2={deleg:deleg||I.hasClick(el),inBtn:inBtn||act,nat:act?native:nat,sc:st.sc};
  if(!act) return {st:st2,e:null};
  let fl=1; if(el._attrs.has('disabled')||el._clsList().includes('dis')||el.getAttribute('aria-disabled')==='true') fl|=2;
  if(el.checked||el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-checked')==='true'||el.getAttribute('aria-selected')==='true') fl|=4;
  if(el.getAttribute('aria-current')||el._clsList().some(c=>c==='on'||c==='active'||c==='nav-active'||c==='sel'||c==='atual')) fl|=16;
  const info={}; if(el.id) info.id=el.id; const p=el.parentElement; if(p){ if(p.id) info.pid=p.id; else if(p.parentElement&&p.parentElement.id) info.pid=p.parentElement.id; }
  const tx=(el.textContent||'').replace(/\s+/g,' ').trim().slice(0,60).toLowerCase(); if(tx) info.tx=tx; else { const l=el.getAttribute('aria-label')||el.getAttribute('title'); if(l) info.tx=l.toLowerCase(); }
  if(t==='input'||t==='textarea'||t==='select'){ info.ctl=t==='select'?'select':t==='textarea'?'textarea':'input'; info.ty=t==='input'?(el.type||'text').toLowerCase():t; const x={v:String(el.value==null?'':el.value),ph:el.getAttribute('placeholder')||''};
    if(t==='select'){ x.opts=(el.options||[]).map(o=>[o.value,o.textContent.trim(),o.disabled?1:0]); x.si=el.selectedIndex; }
    if(el.type==='range'||el.type==='number'){ x.min=el.getAttribute('min'); x.max=el.getAttribute('max'); x.step=el.getAttribute('step'); }
    if(el.hasAttribute('readonly')) x.ro=1; if(el.getAttribute('maxlength')) x.ml=+el.getAttribute('maxlength'); const lab=el.getAttribute('aria-label')||el.getAttribute('title'); if(lab) x.lab=lab; if(el.id) x.id=el.id; info.x=x; }
  // um bloco clicável que tem um botão de verdade dentro deixa o foco para o botão
  if(!native&&el.querySelector&&el.querySelector('button,a[href],input,select,textarea')) return {st:Object.assign(st2,{inBtn:false}),e:null};
  return {st:st2,e:[I.nidOf(el),0,0,0,0,st.sc==null?0:st.sc,fl,CURLAYER,info]}; }

// ---------- entrada: monta tudo ----------
let LAST_MS=0;
const STYLES_SEEN=new Set();
function docStyles(){ for(const st of G.document.querySelectorAll('style')){ const t=st.textContent; if(t&&!STYLES_SEEN.has(t)){ STYLES_SEEN.add(t); addCSS(t,1); } } }
G.__nl_view=()=>{ const t0=Date.now(); I.begin(); docStyles(); OUT=[]; FOC=[]; RECTS={}; LAYERS=['app']; CURLAYER=0; CBSTACK=[];
  const html=G.document.documentElement; const root=build(html,null,null);
  if(!root||Array.isArray(root)) return {view:{d:[],f:[],L:LAYERS,ms:0},svg:I.svgs()};
  fixup(root); lay(root,VW,VH,VW,null); root.x=0; root.y=0;
  const docH=Math.max(VH,root.h);
  OUT.push(['sc',0,0,0,VW,VH,VW,r1(docH),0,1,0,-1,0]);
  paint(root,0,0,1,{deleg:false,inBtn:false,nat:false,sc:0},{list:[]});
  OUT.push(['/sc']);
  // fundo da página: o do body/html (como no navegador)
  const bcs=root.kids&&root.kids.find(k=>k.el&&k.el._lname==='body'); let bg=color(root.cs['background-color'],root.cs.col); if((!bg||!bg[3])&&bcs) bg=color(bcs.cs['background-color'],bcs.cs.col);
  LAST_MS=Date.now()-t0;
  return {view:{d:OUT,f:FOC,L:LAYERS,r:RECTS,bg:col4(bg||[255,255,255,1]),ms:LAST_MS},svg:I.svgs()}; };
G.__nl_layoutMs=()=>LAST_MS;
G.__nl_csOf=el=>{ const ch=[]; for(let n=el;n&&n.nodeType===1;n=n.parentNode) ch.unshift(n); let cs=null; for(const n of ch) cs=styleOf(n,cs,null); const o={}; for(const k in cs) if(k!=='$v') o[k]=cs[k]; o.$rules=rulesOf(el,null).length; return o; };
})(globalThis);
