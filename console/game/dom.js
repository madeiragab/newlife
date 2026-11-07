// ===== NewLife para console: navegador mínimo dentro do QuickJS =====
// O jogo do console roda o MESMO JavaScript do site/apps (src/*.js). Este arquivo imita só o que o jogo usa do
// navegador: DOM (com parser de HTML e seletores), eventos, timers, localStorage, MutationObserver e um
// AudioContext que manda a síntese para o LÖVE. O LÖVE desenha a "vista" que __nl_out() devolve.
// Protocolo (strings JSON): Lua chama __nl_in(msg) e depois __nl_out(); __nl_out devolve {ops,view?,focus}.
(function(G){
'use strict';
const OPS=[]; let DIRTY=true, NOW=0, NID=0;
const op=o=>{ OPS.push(o); };
G.__nl_op=op;
G.window=G; G.self=G; G.globalThis=G;
// ---------- console ----------
const fmt=a=>a.map(x=>{ if(typeof x==='string') return x; if(x instanceof Error) return x.message+'\n'+(x.stack||''); try{ return JSON.stringify(x); }catch(e){ return String(x); } }).join(' ');
G.console={ log:(...a)=>op({t:'log',l:'log',m:fmt(a)}), info:(...a)=>op({t:'log',l:'info',m:fmt(a)}), warn:(...a)=>op({t:'log',l:'warn',m:fmt(a)}),
  error:(...a)=>op({t:'log',l:'error',m:fmt(a)}), debug(){}, trace(){}, table(){}, group(){}, groupEnd(){}, time(){}, timeEnd(){}, assert(c,...a){ if(!c) op({t:'log',l:'error',m:'assert '+fmt(a)}); } };

// ---------- timers ----------
let TIMERS=[], TID=0;
function addTimer(fn,d,rep,args){ const id=++TID; TIMERS.push({id,at:NOW+Math.max(0,+d||0),fn,rep:rep?Math.max(1,+d||0):0,args}); return id; }
G.setTimeout=(fn,d,...a)=>addTimer(fn,d,false,a);
G.setInterval=(fn,d,...a)=>addTimer(fn,d,true,a);
G.clearTimeout=G.clearInterval=id=>{ TIMERS=TIMERS.filter(t=>t.id!==id); };
let RAF=[]; G.requestAnimationFrame=fn=>{ const id=++TID; RAF.push({id,fn}); return id; };
G.cancelAnimationFrame=id=>{ RAF=RAF.filter(r=>r.id!==id); };
G.queueMicrotask=fn=>Promise.resolve().then(fn);
G.requestIdleCallback=fn=>setTimeout(()=>fn({didTimeout:false,timeRemaining:()=>10}),1);
G.cancelIdleCallback=G.clearTimeout;
G.performance={ now:()=>NOW, mark(){}, measure(){} };
function runTimers(){
  const due=TIMERS.filter(t=>t.at<=NOW).sort((a,b)=>a.at-b.at||a.id-b.id);
  for(const t of due){ if(!TIMERS.includes(t)) continue;
    if(t.rep) t.at=NOW+t.rep; else TIMERS.splice(TIMERS.indexOf(t),1);
    try{ typeof t.fn==='function'?t.fn(...(t.args||[])):(0,eval)(String(t.fn)); }catch(e){ report(e); } }
  const r=RAF; RAF=[]; for(const x of r){ try{ x.fn(NOW); }catch(e){ report(e); } }
}
function report(e){ op({t:'log',l:'error',m:(e&&e.message||String(e))+'\n'+(e&&e.stack||'')}); try{ const ev=new Event('error'); ev.error=e; ev.message=e&&e.message; G.dispatchEvent(ev); }catch(x){} }

// ---------- entidades HTML ----------
const ENT={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0',copy:'©',reg:'®',hellip:'…',mdash:'—',ndash:'–',laquo:'«',raquo:'»',middot:'·',times:'×',bull:'•',deg:'°',rarr:'→',larr:'←',uarr:'↑',darr:'↓',hearts:'♥',star:'★',euro:'€',pound:'£',cent:'¢',trade:'™',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',shy:'\u00ad',zwj:'\u200d',thinsp:'\u2009',ensp:'\u2002',emsp:'\u2003',minus:'−',plusmn:'±',divide:'÷',frac12:'½',para:'¶',sect:'§',iexcl:'¡',iquest:'¿'};
function decode(s){ if(s.indexOf('&')<0) return s; return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi,(m,e)=>{ if(e[0]==='#'){ const c=e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):parseInt(e.slice(1),10); try{ return String.fromCodePoint(c); }catch(x){ return m; } } const v=ENT[e]; return v!==undefined?v:(ENT[e.toLowerCase()]!==undefined?ENT[e.toLowerCase()]:m); }); }
const escT=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\u00a0/g,'&nbsp;');
const escA=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/\u00a0/g,'&nbsp;');

// ---------- nós ----------
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const RAW=new Set(['script','style','textarea','title']);
let MUT_OBS=[];
function mutated(target,rec){ DIRTY=true; if(!MUT_OBS.length) return; for(const o of MUT_OBS) o._consider(target,rec); }

class EventTarget{
  addEventListener(type,fn,opt){ if(!fn) return; const cap=typeof opt==='boolean'?opt:!!(opt&&opt.capture); const once=!!(opt&&opt.once);
    const L=this._ls||(this._ls={}); const a=L[type]||(L[type]=[]); if(a.some(l=>l.fn===fn&&l.cap===cap)) return; a.push({fn,cap,once}); if(type==='click') DIRTY=true; }
  removeEventListener(type,fn,opt){ const cap=typeof opt==='boolean'?opt:!!(opt&&opt.capture); const a=this._ls&&this._ls[type]; if(!a) return; const i=a.findIndex(l=>l.fn===fn&&l.cap===cap); if(i>=0) a.splice(i,1); }
  dispatchEvent(ev){ ev.target=ev.target||this; const path=[]; for(let n=this;n;n=n.parentNode||(n===G.document?G:null)) { path.push(n); if(n===G) break; }
    const run=(n,phase)=>{ ev.currentTarget=n; ev.eventPhase=phase; const a=n._ls&&n._ls[ev.type];
      if(a) for(const l of a.slice()){ if(ev._stopImm) break; if(phase===1&&!l.cap||phase===3&&l.cap) continue; if(l.once) n.removeEventListener(ev.type,l.fn,l.cap); try{ l.fn.call(n,ev); }catch(e){ report(e); } }
      if(phase!==1&&!ev._stopImm){ const h=n['on'+ev.type]; if(typeof h==='function'){ try{ const r=h.call(n,ev); if(r===false) ev.preventDefault(); }catch(e){ report(e); } } } };
    for(let i=path.length-1;i>0&&!ev._stop;i--) run(path[i],1);
    if(!ev._stop) run(path[0],2);
    if(ev.bubbles) for(let i=1;i<path.length&&!ev._stop;i++) run(path[i],3);
    ev.currentTarget=null; return !ev.defaultPrevented; }
}
G.EventTarget=EventTarget;
class Event{ constructor(type,o){ o=o||{}; this.type=type; this.bubbles=!!o.bubbles; this.cancelable=!!o.cancelable; this.defaultPrevented=false; this.timeStamp=NOW; this.isTrusted=true; this.detail=o.detail; Object.assign(this,o); }
  preventDefault(){ if(this.cancelable!==false) this.defaultPrevented=true; } stopPropagation(){ this._stop=true; } stopImmediatePropagation(){ this._stop=this._stopImm=true; } composedPath(){ return []; } }
G.Event=Event; G.CustomEvent=class extends Event{}; G.MouseEvent=G.PointerEvent=G.KeyboardEvent=G.InputEvent=G.FocusEvent=G.UIEvent=class extends Event{};

class Node extends EventTarget{
  constructor(){ super(); this.parentNode=null; this.childNodes=[]; }
  get parentElement(){ const p=this.parentNode; return p&&p.nodeType===1?p:null; }
  get firstChild(){ return this.childNodes[0]||null; } get lastChild(){ return this.childNodes[this.childNodes.length-1]||null; }
  get nextSibling(){ const p=this.parentNode; if(!p) return null; const c=p.childNodes; return c[c.indexOf(this)+1]||null; }
  get previousSibling(){ const p=this.parentNode; if(!p) return null; const c=p.childNodes; return c[c.indexOf(this)-1]||null; }
  get isConnected(){ let n=this; while(n.parentNode) n=n.parentNode; return n===G.document; }
  get ownerDocument(){ return G.document; }
  hasChildNodes(){ return this.childNodes.length>0; }
  contains(o){ for(let n=o;n;n=n.parentNode) if(n===this) return true; return false; }
  _adopt(nodes){ const out=[]; for(const n of nodes){ if(n==null) continue; if(typeof n==='string'){ out.push(new Text(n)); continue; } if(n.nodeType===11){ out.push(...n.childNodes); n.childNodes=[]; continue; } out.push(n); } for(const n of out){ if(n.parentNode) n.parentNode._detach(n); n.parentNode=this; } return out; }
  _detach(n){ const i=this.childNodes.indexOf(n); if(i>=0){ this.childNodes.splice(i,1); n.parentNode=null; mutated(this,{type:'childList',removedNodes:[n],addedNodes:[]}); } }
  _insert(nodes,i){ const list=this._adopt(nodes); this.childNodes.splice(i<0?this.childNodes.length:i,0,...list); if(list.length) mutated(this,{type:'childList',addedNodes:list,removedNodes:[]}); return list; }
  appendChild(n){ this._insert([n],-1); return n; }
  append(...n){ this._insert(n,-1); } prepend(...n){ this._insert(n,0); }
  insertBefore(n,ref){ if(!ref) return this.appendChild(n); if(n===ref) return n; if(n.parentNode) n.parentNode._detach(n); const i=this.childNodes.indexOf(ref); this._insert([n],i<0?-1:i); return n; }
  removeChild(n){ this._detach(n); return n; }
  replaceChild(n,old){ this.insertBefore(n,old); this._detach(old); return old; }
  replaceChildren(...n){ const old=this.childNodes; this.childNodes=[]; for(const o of old) o.parentNode=null; if(old.length) mutated(this,{type:'childList',removedNodes:old,addedNodes:[]}); this._insert(n,-1); }
  remove(){ if(this.parentNode) this.parentNode._detach(this); }
  before(...n){ const p=this.parentNode; if(p) p._insert(n,p.childNodes.indexOf(this)); }
  after(...n){ const p=this.parentNode; if(p) p._insert(n,p.childNodes.indexOf(this)+1); }
  replaceWith(...n){ const p=this.parentNode; if(!p) return; const i=p.childNodes.indexOf(this); p._detach(this); p._insert(n,i); }
  get textContent(){ if(this.nodeType===3||this.nodeType===8) return this.data; let s=''; for(const c of this.childNodes) if(c.nodeType!==8) s+=c.textContent; return s; }
  set textContent(v){ if(this.nodeType===3){ this.data=String(v); return; } const old=this.childNodes; for(const o of old) o.parentNode=null; this.childNodes=[]; if(old.length) mutated(this,{type:'childList',removedNodes:old,addedNodes:[]}); if(v!=null&&v!=='') this._insert([new Text(String(v))],-1); }
  get nodeValue(){ return this.nodeType===3||this.nodeType===8?this.data:null; } set nodeValue(v){ if(this.nodeType===3||this.nodeType===8) this.data=v; }
  getRootNode(){ let n=this; while(n.parentNode) n=n.parentNode; return n; }
  normalize(){}
  isSameNode(o){ return o===this; }
}
G.Node=Node; Object.assign(Node,{ELEMENT_NODE:1,TEXT_NODE:3,COMMENT_NODE:8,DOCUMENT_NODE:9,DOCUMENT_FRAGMENT_NODE:11});
class Text extends Node{ constructor(t){ super(); this._d=String(t==null?'':t); }
  get nodeType(){ return 3; } get nodeName(){ return '#text'; }
  get data(){ return this._d; } set data(v){ v=String(v); if(v===this._d) return; this._d=v; mutated(this,{type:'characterData'}); }
  get wholeText(){ return this._d; } cloneNode(){ return new Text(this._d); } }
class Comment extends Node{ constructor(t){ super(); this.data=String(t||''); } get nodeType(){ return 8; } get nodeName(){ return '#comment'; } cloneNode(){ return new Comment(this.data); } }
G.Text=Text; G.Comment=Comment;

// ---------- seletores ----------
const SEL_CACHE=new Map();
function parseSel(src){
  let c=SEL_CACHE.get(src); if(c) return c;
  const groups=[]; let i=0; const s=src.trim();
  const ws=()=>{ while(i<s.length&&/\s/.test(s[i])) i++; };
  const ident=()=>{ let j=i; while(j<s.length&&/[\w\-\u00c0-\uffff\\]/.test(s[j])) j++; const r=s.slice(i,j).replace(/\\(.)/g,'$1'); i=j; return r; };
  function compound(){ const c={tag:null,id:null,cls:[],attrs:[],pseudo:[]}; let any=false;
    for(;;){ const ch=s[i];
      if(ch==='*'){ i++; any=true; continue; }
      if(ch==='#'){ i++; c.id=ident(); any=true; continue; }
      if(ch==='.'){ i++; c.cls.push(ident()); any=true; continue; }
      if(ch==='['){ i++; ws(); const name=ident().toLowerCase(); ws(); let opr=null,val=null;
        if(s[i]!==']'){ opr=s[i]==='='?'=':s.slice(i,i+2); i+=opr.length; ws(); const q=s[i]; if(q==='"'||q==="'"){ const j=s.indexOf(q,i+1); val=s.slice(i+1,j); i=j+1; } else val=ident(); ws(); if(/^[iI]$/.test(s[i])){ i++; ws(); } }
        i++; c.attrs.push({name,opr,val}); any=true; continue; }
      if(ch===':'){ i++; if(s[i]===':'){ i++; ident(); c.pseudo.push({n:'never'}); any=true; continue; } const n=ident().toLowerCase(); let arg=null;
        if(s[i]==='('){ let d=1,j=i+1; while(j<s.length&&d){ if(s[j]==='(') d++; else if(s[j]===')') d--; j++; } arg=s.slice(i+1,j-1); i=j; }
        c.pseudo.push({n,raw:arg,arg:n==='not'||n==='is'||n==='where'?parseSel(arg):arg}); any=true; continue; }
      if(ch&&/[\w\-]/.test(ch)&&!any){ c.tag=ident().toUpperCase(); any=true; continue; }
      break; }
    return c; }
  for(;;){ ws(); const parts=[]; let comb=null;
    for(;;){ ws(); if(i>=s.length||s[i]===',') break; if(/[>+~]/.test(s[i])){ comb=s[i]; i++; continue; }
      const c=compound(); if(!c) break; parts.push({c,comb:parts.length?(comb||' '):null}); comb=null; }
    groups.push(parts); if(s[i]===','){ i++; continue; } break; }
  SEL_CACHE.set(src,groups); return groups; }
function matchCompound(el,c){
  if(el.nodeType!==1) return false;
  if(c.tag&&el.tagName!==c.tag) return false;
  if(c.id&&el.getAttribute('id')!==c.id) return false;
  if(c.cls.length){ const k=el._clsList(); for(const x of c.cls) if(!k.includes(x)) return false; }
  for(const a of c.attrs){ const v=el.getAttribute(a.name); if(v==null) return false; if(!a.opr) continue;
    const t=a.val; if(a.opr==='='&&v!==t||a.opr==='~='&&!v.split(/\s+/).includes(t)||a.opr==='^='&&!v.startsWith(t)||a.opr==='$='&&!v.endsWith(t)||a.opr==='*='&&!v.includes(t)||a.opr==='|='&&!(v===t||v.startsWith(t+'-'))) return false; }
  for(const p of c.pseudo){ const n=p.n;
    if(n==='never') return false;
    if(n==='not'){ if(matchGroups(el,p.arg)) return false; continue; }
    if(n==='is'||n==='where'){ if(!matchGroups(el,p.arg)) return false; continue; }
    if(n==='has'){ if(!qs(el,String(p.raw).replace(/^\s*>/,''))) return false; continue; }
    if(n==='disabled'){ if(!el.hasAttribute('disabled')) return false; continue; }
    if(n==='enabled'){ if(el.hasAttribute('disabled')) return false; continue; }
    if(n==='checked'){ if(!el.checked&&!el.selected) return false; continue; }
    const sib=el.parentNode?el.parentNode.children:[el], ix=sib.indexOf(el);
    if(n==='first-child'){ if(ix!==0) return false; continue; }
    if(n==='last-child'){ if(ix!==sib.length-1) return false; continue; }
    if(n==='only-child'){ if(sib.length!==1) return false; continue; }
    if(n==='first-of-type'){ if(sib.find(x=>x.tagName===el.tagName)!==el) return false; continue; }
    if(n==='last-of-type'){ if(sib.filter(x=>x.tagName===el.tagName).pop()!==el) return false; continue; }
    if(n==='nth-child'||n==='nth-of-type'){ const list=n==='nth-of-type'?sib.filter(x=>x.tagName===el.tagName):sib; const k=list.indexOf(el)+1; const a=String(p.arg).trim();
      let ok; if(a==='odd') ok=k%2===1; else if(a==='even') ok=k%2===0; else { const m=a.match(/^([+-]?\d*)n\s*([+-]\s*\d+)?$/); if(m){ const A=m[1]===''||m[1]==='+'?1:m[1]==='-'?-1:+m[1], B=m[2]?+m[2].replace(/\s/g,''):0; ok=A===0?k===B:(k-B)/A>=0&&(k-B)%A===0; } else ok=k===+a; }
      if(!ok) return false; continue; }
    if(n==='empty'){ if(el.childNodes.some(x=>x.nodeType===1||x.nodeType===3&&x.data)) return false; continue; }
    if(n==='focus'||n==='focus-visible'||n==='focus-within'){ if(G.document.activeElement!==el) return false; continue; }
    if(n==='hover'||n==='active'||n==='visited'||n==='target') return false;
    if(n==='root'){ if(el!==G.document.documentElement) return false; continue; }
    if(n==='scope'||n==='link'||n==='any-link') continue;
  }
  return true; }
function matchParts(el,parts,k){
  const {c,comb}=parts[k]; if(!matchCompound(el,c)) return false; if(k===0) return true;
  const prev=k-1;
  if(comb===' '){ for(let p=el.parentElement;p;p=p.parentElement) if(matchParts(p,parts,prev)) return true; return false; }
  if(comb==='>'){ const p=el.parentElement; return !!p&&matchParts(p,parts,prev); }
  const sib=el.parentNode?el.parentNode.children:[]; const ix=sib.indexOf(el);
  if(comb==='+') return ix>0&&matchParts(sib[ix-1],parts,prev);
  if(comb==='~'){ for(let j=ix-1;j>=0;j--) if(matchParts(sib[j],parts,prev)) return true; return false; }
  return false; }
function matchGroups(el,groups){ for(const g of groups) if(g.length&&matchParts(el,g,g.length-1)) return true; return false; }
function walk(root,fn){ const st=[...root.childNodes].reverse(); while(st.length){ const n=st.pop(); if(n.nodeType!==1) continue; if(fn(n)===true) return n; for(let i=n.childNodes.length-1;i>=0;i--) st.push(n.childNodes[i]); } return null; }
function qsa(root,sel){ const g=parseSel(sel), out=[]; walk(root,n=>{ if(matchGroups(n,g)) out.push(n); }); return out; }
function qs(root,sel){ const m=/^#([\w\-]+)$/.exec(sel); if(m&&root.isConnected!==false){ const e=G.document&&G.document._byId(m[1]); if(e&&root.contains(e)&&e!==root) return e; if(root===G.document) return null; }
  const g=parseSel(sel); return walk(root,n=>matchGroups(n,g)); }

// ---------- parser de HTML ----------
const AUTOCLOSE={p:/^(p|div|ul|ol|table|h[1-6]|section|header|footer|nav|form|pre|blockquote|hr|dl|details|figure|main|article|aside)$/,li:/^li$/,option:/^(option|optgroup)$/,dt:/^(dt|dd)$/,dd:/^(dt|dd)$/,tr:/^tr$/,td:/^(td|th|tr)$/,th:/^(td|th|tr)$/};
function parseHTML(html,ctxSvg){
  const frag=new DocumentFragment(); const stack=[frag]; let i=0; const L=html.length;
  const top=()=>stack[stack.length-1];
  const add=n=>{ const t=top(); n.parentNode=t; t.childNodes.push(n); };
  while(i<L){
    const lt=html.indexOf('<',i);
    if(lt<0){ add(new Text(decode(html.slice(i)))); break; }
    if(lt>i) add(new Text(decode(html.slice(i,lt))));
    i=lt;
    if(html.startsWith('<!--',i)){ const e=html.indexOf('-->',i+4); add(new Comment(html.slice(i+4,e<0?L:e))); i=e<0?L:e+3; continue; }
    if(html[i+1]==='!'||html[i+1]==='?'){ const e=html.indexOf('>',i); i=e<0?L:e+1; continue; }
    if(html[i+1]==='/'){ const m=/^<\/\s*([^\s>]+)\s*>/.exec(html.slice(i,i+80)); if(!m){ add(new Text('<')); i++; continue; } const name=m[1].toLowerCase(); i+=m[0].length;
      for(let k=stack.length-1;k>0;k--){ if(stack[k]._lname===name){ stack.length=k; break; } } continue; }
    const tm=/^<([a-zA-Z][^\s\/>]*)/.exec(html.slice(i,i+64)); if(!tm){ add(new Text('<')); i++; continue; }
    const tag=tm[1]; i+=tm[0].length; const attrs=[];
    // atributos
    for(;;){ while(i<L&&/\s/.test(html[i])) i++; if(i>=L) break; const ch=html[i]; if(ch==='>'||ch==='/'&&html[i+1]==='>') break; if(ch==='/'){ i++; continue; }
      let j=i; while(j<L&&!/[\s=>]/.test(html[j])&&!(html[j]==='/'&&html[j+1]==='>')) j++; const name=html.slice(i,j); i=j; while(i<L&&/\s/.test(html[i])) i++;
      let val=''; if(html[i]==='='){ i++; while(i<L&&/\s/.test(html[i])) i++; const q=html[i]; if(q==='"'||q==="'"){ const e=html.indexOf(q,i+1); val=html.slice(i+1,e<0?L:e); i=e<0?L:e+1; } else { let k=i; while(k<L&&!/[\s>]/.test(html[k])) k++; val=html.slice(i,k); i=k; } }
      if(name) attrs.push([name,decode(val)]); }
    let selfClose=false; if(html[i]==='/'){ selfClose=true; i++; } if(html[i]==='>') i++;
    const lname=tag.toLowerCase(); const inSvg=ctxSvg||stack.some(n=>n._svg)||lname==='svg';
    if(!inSvg){ const ac=AUTOCLOSE[top()._lname]; if(ac&&ac.test(lname)) stack.pop(); }
    const el=G.document.createElement(inSvg?tag:lname, inSvg);
    for(const [k,v] of attrs) el._attrs.set(inSvg?k:k.toLowerCase(),v);
    if(el._attrs.has('id')) el._idChanged(null);
    add(el);
    if(RAW.has(lname)&&!inSvg){ const re=new RegExp('</'+lname+'\\s*>','i'); re.lastIndex=0; const rest=html.slice(i); const m=re.exec(rest); const txt=m?rest.slice(0,m.index):rest;
      if(txt) { const t=new Text(lname==='textarea'||lname==='title'?decode(txt):txt); t.parentNode=el; el.childNodes.push(t); } i+=m?m.index+m[0].length:rest.length; continue; }
    if(selfClose&&inSvg||VOID.has(lname)) continue;
    stack.push(el);
  }
  return frag; }

// ---------- serializador ----------
function serialize(n){ let s=''; for(const c of n.childNodes) s+=outer(c); return s; }
function outer(n){ if(n.nodeType===3){ const p=n.parentNode; return p&&p.nodeType===1&&RAW.has(p._lname)&&p._lname!=='textarea'?n.data:escT(n.data); } if(n.nodeType===8) return '<!--'+n.data+'-->';
  const t=n._svg?n.tagName:n._lname; let a=''; for(const [k,v] of n._attrs) a+=' '+k+(v===''&&!n._svg?'':'="'+escA(v)+'"');
  if(VOID.has(n._lname)&&!n._svg) return '<'+t+a+'>';
  if(n._svg&&!n.childNodes.length) return '<'+t+a+'/>';
  return '<'+t+a+'>'+serialize(n)+'</'+t+'>'; }

// ---------- estilo inline ----------
const camel=s=>s.replace(/-([a-z])/g,(m,c)=>c.toUpperCase()); const kebab=s=>s.replace(/[A-Z]/g,m=>'-'+m.toLowerCase());
function styleOf(el){ if(el._st) return el._st; const map=new Map(); const parse=t=>{ map.clear(); String(t||'').split(';').forEach(d=>{ const k=d.indexOf(':'); if(k>0){ const p=d.slice(0,k).trim().toLowerCase(), v=d.slice(k+1).trim(); if(p) map.set(p,v); } }); };
  parse(el._attrs.get('style'));
  const sync=()=>{ el._noStyleParse=true; const s=[...map].map(([k,v])=>k+':'+v).join(';'); if(s) el._attrs.set('style',s); else el._attrs.delete('style'); el._noStyleParse=false; DIRTY=true; };
  const api={ get cssText(){ return [...map].map(([k,v])=>k+': '+v).join('; '); }, set cssText(v){ parse(v); sync(); },
    setProperty(k,v){ if(v==null||v==='') map.delete(k); else map.set(k,String(v)); sync(); }, removeProperty(k){ const o=map.get(k); map.delete(k); sync(); return o||''; },
    getPropertyValue(k){ return map.get(k)||''; }, get length(){ return map.size; }, item(i){ return [...map.keys()][i]; }, _map:map, _parse:parse };
  el._st=new Proxy(api,{ get(t,k){ if(k in t) return t[k]; if(typeof k!=='string') return undefined; return map.get(kebab(k))||''; },
    set(t,k,v){ if(k in t){ t[k]=v; return true; } const p=kebab(k); if(v==null||v==='') map.delete(p); else map.set(p,String(v)); sync(); return true; } });
  return el._st; }

// ---------- Element ----------
const BOOL_ATTRS=['hidden','disabled','checked','selected','readonly','required','multiple','open','autofocus'];
class Element extends Node{
  constructor(tag,svg){ super(); this._svg=!!svg; this._lname=tag.toLowerCase(); this.tagName=svg?tag:tag.toUpperCase(); this._attrs=new Map(); }
  get nodeType(){ return 1; } get nodeName(){ return this.tagName; } get localName(){ return this._lname; }
  get children(){ return this.childNodes.filter(n=>n.nodeType===1); } get childElementCount(){ return this.children.length; }
  get firstElementChild(){ return this.childNodes.find(n=>n.nodeType===1)||null; } get lastElementChild(){ const c=this.children; return c[c.length-1]||null; }
  get nextElementSibling(){ const p=this.parentNode; if(!p) return null; const c=p.childNodes; for(let i=c.indexOf(this)+1;i<c.length;i++) if(c[i].nodeType===1) return c[i]; return null; }
  get previousElementSibling(){ const p=this.parentNode; if(!p) return null; const c=p.childNodes; for(let i=c.indexOf(this)-1;i>=0;i--) if(c[i].nodeType===1) return c[i]; return null; }
  getAttribute(k){ k=this._svg?k:String(k).toLowerCase(); const v=this._attrs.get(k); return v===undefined?null:v; }
  setAttribute(k,v){ k=this._svg?String(k):String(k).toLowerCase(); v=String(v); const old=this._attrs.get(k); if(old===v) return; this._attrs.set(k,v); if(k==='style'&&this._st&&!this._noStyleParse) this._st._parse(v); if(k==='id') this._idChanged(old); if(k==='class') this._cl=null; mutated(this,{type:'attributes',attributeName:k}); }
  removeAttribute(k){ k=this._svg?k:String(k).toLowerCase(); if(!this._attrs.has(k)) return; const old=this._attrs.get(k); this._attrs.delete(k); if(k==='style'&&this._st) this._st._parse(''); if(k==='id') this._idChanged(old); if(k==='class') this._cl=null; mutated(this,{type:'attributes',attributeName:k}); }
  hasAttribute(k){ return this._attrs.has(this._svg?k:String(k).toLowerCase()); }
  toggleAttribute(k,f){ const h=this.hasAttribute(k); const want=f===undefined?!h:!!f; if(want&&!h) this.setAttribute(k,''); else if(!want&&h) this.removeAttribute(k); return want; }
  getAttributeNames(){ return [...this._attrs.keys()]; }
  get attributes(){ return [...this._attrs].map(([name,value])=>({name,value})); }
  setAttributeNS(ns,k,v){ this.setAttribute(k,v); } getAttributeNS(ns,k){ return this.getAttribute(k); } removeAttributeNS(ns,k){ this.removeAttribute(k); }
  _idChanged(old){ const d=G.document; if(!d) return; if(old&&d._ids.get(old)===this) d._ids.delete(old); const id=this._attrs.get('id'); if(id) d._ids.set(id,this); }
  get id(){ return this.getAttribute('id')||''; } set id(v){ this.setAttribute('id',v); }
  get className(){ return this.getAttribute('class')||''; } set className(v){ this.setAttribute('class',v); }
  _clsList(){ if(!this._cl) this._cl=(this._attrs.get('class')||'').split(/\s+/).filter(Boolean); return this._cl; }
  get classList(){ const el=this; const L=()=>el._clsList().slice(); const set=a=>{ el.setAttribute('class',a.join(' ')); };
    return { add(...c){ const a=L(); let ch=false; for(const x of c) if(!a.includes(x)){ a.push(x); ch=true; } if(ch) set(a); },
      remove(...c){ const a=L(); const b=a.filter(x=>!c.includes(x)); if(b.length!==a.length) set(b); },
      toggle(c,f){ const a=L(); const h=a.includes(c); const w=f===undefined?!h:!!f; if(w&&!h){ a.push(c); set(a); } else if(!w&&h) set(a.filter(x=>x!==c)); return w; },
      contains(c){ return el._clsList().includes(c); }, replace(o,n){ const a=L(); const i=a.indexOf(o); if(i<0) return false; a[i]=n; set(a); return true; },
      get length(){ return el._clsList().length; }, item(i){ return el._clsList()[i]; }, get value(){ return el.className; }, forEach(f){ el._clsList().forEach(f); }, [Symbol.iterator](){ return el._clsList()[Symbol.iterator](); } }; }
  get dataset(){ const el=this; return new Proxy({},{ get(t,k){ if(typeof k!=='string') return undefined; const v=el.getAttribute('data-'+kebab(k)); return v===null?undefined:v; },
    set(t,k,v){ el.setAttribute('data-'+kebab(k),v); return true; }, deleteProperty(t,k){ el.removeAttribute('data-'+kebab(k)); return true; },
    has(t,k){ return el.hasAttribute('data-'+kebab(String(k))); }, ownKeys(){ return el.getAttributeNames().filter(a=>a.startsWith('data-')).map(a=>camel(a.slice(5))); },
    getOwnPropertyDescriptor(t,k){ const v=el.getAttribute('data-'+kebab(String(k))); return v===null?undefined:{value:v,enumerable:true,configurable:true,writable:true}; } }); }
  get style(){ return styleOf(this); } set style(v){ styleOf(this).cssText=v; }
  get innerHTML(){ return serialize(this); }
  set innerHTML(h){ const old=this.childNodes; for(const o of old) o.parentNode=null; this.childNodes=[]; const f=parseHTML(String(h==null?'':h),this._svg); this._insert([f],-1); if(old.length) mutated(this,{type:'childList',removedNodes:old,addedNodes:[]}); }
  get outerHTML(){ return outer(this); } set outerHTML(h){ const f=parseHTML(String(h)); this.replaceWith(f); }
  get innerText(){ return this.textContent; } set innerText(v){ this.textContent=v; }
  insertAdjacentHTML(pos,h){ const f=parseHTML(String(h)); this._insertAdj(pos,f); }
  insertAdjacentElement(pos,e){ this._insertAdj(pos,e); return e; } insertAdjacentText(pos,t){ this._insertAdj(pos,new Text(t)); }
  _insertAdj(pos,n){ pos=String(pos).toLowerCase(); if(pos==='beforebegin') this.before(n); else if(pos==='afterend') this.after(n); else if(pos==='afterbegin') this.prepend(n); else this.append(n); }
  cloneNode(deep){ const e=G.document.createElement(this._svg?this.tagName:this._lname,this._svg); for(const [k,v] of this._attrs) e._attrs.set(k,v); if(this._val!==undefined) e._val=this._val; if(this._chk!==undefined) e._chk=this._chk; if(deep) for(const c of this.childNodes){ const k=c.cloneNode(true); k.parentNode=e; e.childNodes.push(k); } return e; }
  matches(s){ return matchGroups(this,parseSel(s)); } webkitMatchesSelector(s){ return this.matches(s); }
  closest(s){ const g=parseSel(s); for(let n=this;n&&n.nodeType===1;n=n.parentNode) if(matchGroups(n,g)) return n; return null; }
  querySelector(s){ return qs(this,s); } querySelectorAll(s){ return qsa(this,s); }
  getElementsByTagName(t){ return qsa(this,t); } getElementsByClassName(c){ return qsa(this,c.split(/\s+/).filter(Boolean).map(x=>'.'+x).join('')); }
  // formulários
  get value(){ const t=this._lname; if(t==='select'){ const o=this._selOpt(); return o?o.value:''; } if(t==='option'){ const v=this.getAttribute('value'); return v!==null?v:this.textContent.trim(); }
    if(t==='textarea') return this._val!==undefined?this._val:this.textContent; if(t==='input'){ if(this._val!==undefined) return this._val; const v=this.getAttribute('value'); if(v!==null) return v; return this.type==='checkbox'||this.type==='radio'?'on':this.type==='color'?'#000000':this.type==='range'?String(((+this.getAttribute('min')||0)+(+(this.getAttribute('max')||100)))/2):''; }
    if(t==='button'||t==='li'||t==='data'||t==='meter'||t==='progress') return this.getAttribute('value')||''; return this._val!==undefined?this._val:undefined; }
  set value(v){ const t=this._lname; v=v==null?'':String(v); if(t==='select'){ const os=this.options; let hit=false; for(const o of os){ const on=!hit&&o.value===v; o._sel=on; if(on) hit=true; } DIRTY=true; return; } if(t==='option'){ this.setAttribute('value',v); return; } this._val=v; DIRTY=true; }
  get defaultValue(){ return this.getAttribute('value')||''; } set defaultValue(v){ this.setAttribute('value',v); }
  get options(){ return qsa(this,'option'); }
  _selOpt(){ const os=this.options; return os.find(o=>o._sel===true)||os.find(o=>o._sel!==false&&o.hasAttribute('selected'))||os.find(o=>o._sel!==false&&!o.disabled)||os[0]||null; }
  get selectedIndex(){ const o=this._selOpt(); return o?this.options.indexOf(o):-1; } set selectedIndex(i){ this.options.forEach((o,k)=>o._sel=k===+i); DIRTY=true; }
  get selectedOptions(){ const o=this._selOpt(); return o?[o]:[]; }
  get selected(){ if(this._lname!=='option') return false; const s=this.closest('select'); return s?s._selOpt()===this:this.hasAttribute('selected'); } set selected(v){ const s=this.closest('select'); if(s&&v){ s.options.forEach(o=>o._sel=o===this); } else this._sel=!!v; DIRTY=true; }
  get checked(){ return this._chk!==undefined?this._chk:this.hasAttribute('checked'); } set checked(v){ v=!!v; this._chk=v; if(v&&this.type==='radio'&&this.name){ for(const r of qsa(G.document,'input[type=radio]')) if(r!==this&&r.name===this.name) r._chk=false; } DIRTY=true; }
  get defaultChecked(){ return this.hasAttribute('checked'); }
  get type(){ const t=this.getAttribute('type'); return t?t.toLowerCase():this._lname==='button'?'submit':this._lname==='input'?'text':this._lname==='select'?'select-one':''; } set type(v){ this.setAttribute('type',v); }
  get name(){ return this.getAttribute('name')||''; } set name(v){ this.setAttribute('name',v); }
  get form(){ return this.closest('form'); } get labels(){ return []; }
  get selectionStart(){ return this._lname==='input'||this._lname==='textarea'?String(this.value).length:undefined; } get selectionEnd(){ return this.selectionStart; }
  setSelectionRange(){} select(){} setCustomValidity(){} checkValidity(){ return true; } reportValidity(){ return true; } get validity(){ return {valid:true}; }
  get valueAsNumber(){ return +this.value; } set valueAsNumber(v){ this.value=String(v); }
  // foco, rolagem e geometria (o LÖVE cuida da posição de verdade)
  focus(){ const d=G.document; if(d._active===this) return; const old=d._active; d._active=this; if(old&&old!==d.body) old.dispatchEvent(new Event('blur')); this.dispatchEvent(new Event('focus')); op({t:'focus',n:nidOf(this)}); DIRTY=true; }
  blur(){ const d=G.document; if(d._active===this){ d._active=null; this.dispatchEvent(new Event('blur')); DIRTY=true; } }
  click(){ fireClick(this); }
  scrollIntoView(o){ op({t:'scrollTo',n:nidOf(this),id:this.id||'',start:!!(o&&(o===true||o.block==='start'))}); }
  scrollTo(x,y){ const t=typeof x==='object'?x.top:y; if(t!=null) this.scrollTop=t; } scrollBy(x,y){ const t=typeof x==='object'?x.top:y; if(t) op({t:'scrollBy',n:nidOf(this),id:this.id||'',d:t}); }
  get scrollTop(){ return this._sTop||0; } set scrollTop(v){ this._sTop=Math.max(0,Math.min(+v||0,Math.max(0,this.scrollHeight-this.clientHeight))); op({t:'scrollSet',n:nidOf(this),id:this.id||'',v:+v||0}); }
  get scrollLeft(){ return 0; } set scrollLeft(v){}
  get scrollHeight(){ return (this._sh||this.childNodes.length*40); } get clientHeight(){ return this._ch||G.innerHeight; } get clientWidth(){ return G.innerWidth; } get scrollWidth(){ return G.innerWidth; }
  get offsetWidth(){ return G.innerWidth; } get offsetHeight(){ return 40; } get offsetTop(){ return 0; } get offsetLeft(){ return 0; } get offsetParent(){ return this.parentElement; }
  getBoundingClientRect(){ return {x:0,y:0,top:0,left:0,right:G.innerWidth,bottom:40,width:G.innerWidth,height:40}; } getClientRects(){ return [this.getBoundingClientRect()]; }
  animate(){ const a={ finished:null, onfinish:null, playState:'finished', cancel(){}, finish(){}, pause(){}, play(){}, reverse(){}, currentTime:0, effect:null, addEventListener(t,f){ if(t==='finish') setTimeout(f,0); }, removeEventListener(){} };
    a.finished=new Promise(r=>setTimeout(()=>{ r(a); if(typeof a.onfinish==='function') a.onfinish(); },0)); return a; }
  getAnimations(){ return []; }
  attachShadow(){ return this; }
  requestFullscreen(){ return Promise.resolve(); }
  showModal(){ this.setAttribute('open',''); } show(){ this.setAttribute('open',''); } close(){ this.removeAttribute('open'); }
  get tabIndex(){ const t=this.getAttribute('tabindex'); return t===null?(/^(button|input|select|textarea|a)$/.test(this._lname)?0:-1):+t; } set tabIndex(v){ this.setAttribute('tabindex',v); }
  get href(){ return this.getAttribute('href')||''; } set href(v){ this.setAttribute('href',v); }
  get src(){ return this.getAttribute('src')||''; } set src(v){ this.setAttribute('src',v); if(this._lname==='img') setTimeout(()=>{ this.complete=true; this.dispatchEvent(new Event('load')); if(typeof this.onload==='function'&&!this._ls) {} },0); }
  get htmlFor(){ return this.getAttribute('for')||''; }
  get placeholder(){ return this.getAttribute('placeholder')||''; } set placeholder(v){ this.setAttribute('placeholder',v); }
  get title(){ return this.getAttribute('title')||''; } set title(v){ this.setAttribute('title',v); }
  get lang(){ return this.getAttribute('lang')||''; } set lang(v){ this.setAttribute('lang',v); }
  get dir(){ return this.getAttribute('dir')||''; } set dir(v){ this.setAttribute('dir',v); }
  get role(){ return this.getAttribute('role'); }
  get download(){ return this.getAttribute('download')||''; } set download(v){ this.setAttribute('download',v); }
  get rows(){ return +(this.getAttribute('rows')||2); } set rows(v){ this.setAttribute('rows',v); }
  get min(){ return this.getAttribute('min')||''; } get max(){ return this.getAttribute('max')||''; } get step(){ return this.getAttribute('step')||''; }
  get maxLength(){ return +(this.getAttribute('maxlength')||-1); }
  get isContentEditable(){ return false; }
}
for(const b of BOOL_ATTRS){ if(b==='checked'||b==='selected') continue; Object.defineProperty(Element.prototype,b==='readonly'?'readOnly':b,{get(){ return this.hasAttribute(b); },set(v){ this.toggleAttribute(b,!!v); },configurable:true}); }
G.Element=G.HTMLElement=G.SVGElement=G.HTMLInputElement=G.HTMLButtonElement=G.HTMLSelectElement=G.HTMLTextAreaElement=G.HTMLDivElement=G.HTMLCanvasElement=G.HTMLImageElement=G.HTMLAnchorElement=Element;
class DocumentFragment extends Node{ get nodeType(){ return 11; } get nodeName(){ return '#document-fragment'; } get children(){ return this.childNodes.filter(n=>n.nodeType===1); }
  querySelector(s){ return qs(this,s); } querySelectorAll(s){ return qsa(this,s); } getElementById(id){ return walk(this,n=>n.getAttribute('id')===id); } get firstElementChild(){ return this.children[0]||null; }
  cloneNode(deep){ const f=new DocumentFragment(); if(deep) for(const c of this.childNodes){ const k=c.cloneNode(true); k.parentNode=f; f.childNodes.push(k); } return f; } }
G.DocumentFragment=DocumentFragment;
// <template>.content
Object.defineProperty(Element.prototype,'content',{get(){ if(this._lname!=='template') return undefined; const f=new DocumentFragment(); for(const c of this.childNodes) f.appendChild(c.cloneNode(true)); return f; },configurable:true});
Object.defineProperty(Element.prototype,'complete',{get(){ return true; },set(){},configurable:true});
Object.defineProperty(Element.prototype,'naturalWidth',{get(){ return 100; },configurable:true});

function fireClick(el){
  if(el.hasAttribute&&el.hasAttribute('disabled')){ return; }
  const t=el._lname, ty=el.type;
  if(t==='input'&&(ty==='checkbox'||ty==='radio')){ const before=el.checked; el.checked=ty==='radio'?true:!before;
    const ev=new Event('click',{bubbles:true,cancelable:true}); ev.target=el; if(!el.dispatchEvent(ev)){ el.checked=before; return; }
    if(el.checked!==before){ el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); } return; }
  const ev=new Event('click',{bubbles:true,cancelable:true,button:0,detail:1,clientX:0,clientY:0}); ev.target=el; const ok=el.dispatchEvent(ev);
  if(!ok) return;
  if(t==='label'){ const f=el.htmlFor?G.document.getElementById(el.htmlFor):el.querySelector('input,select,textarea'); if(f&&f!==el&&(f.type==='checkbox'||f.type==='radio')) fireClick(f); else if(f) f.focus(); }
  const a=el.closest&&el.closest('a[href]'); if(a){ const h=a.getAttribute('href'); if(a.hasAttribute('download')) op({t:'download',name:a.getAttribute('download'),href:h,data:BLOBS.get(h)}); else if(h&&h[0]==='#'){ G.location.hash=h; } else if(h&&!/^javascript:/i.test(h)) op({t:'open',url:h}); }
}
// Clique "do jogador": o mesmo que um toque (pointerdown/up antes do click), para o som e o áudio começarem.
function userClick(el){
  for(const ty of ['pointerdown','mousedown','touchstart']) { const e=new Event(ty,{bubbles:true,cancelable:true,button:0,pointerType:'touch'}); e.target=el; el.dispatchEvent(e); }
  for(const ty of ['pointerup','mouseup','touchend']) { const e=new Event(ty,{bubbles:true,cancelable:true,button:0}); e.target=el; el.dispatchEvent(e); }
  if(/^(button|input|select|textarea|a)$/.test(el._lname)||el.hasAttribute('tabindex')) { if(G.document._active!==el) { const d=G.document; d._active=el; } }
  fireClick(el); }

// ---------- Document ----------
class Document extends Node{
  constructor(){ super(); this._ids=new Map(); this._active=null; this.readyState='loading'; this.cookie=''; this.hidden=false; this.visibilityState='visible'; this.fonts={ready:Promise.resolve(),load:()=>Promise.resolve([]),check:()=>true,add(){},addEventListener(){}}; this.referrer=''; this.characterSet='UTF-8'; }
  get nodeType(){ return 9; } get nodeName(){ return '#document'; }
  _byId(id){ const e=this._ids.get(id); if(e&&e.isConnected&&e.getAttribute('id')===id) return e; const f=walk(this,n=>n.getAttribute('id')===id); if(f) this._ids.set(id,f); return f; }
  getElementById(id){ return this._byId(String(id)); }
  createElement(t,svg){ return new Element(String(t),svg===true); }
  createElementNS(ns,t){ return new Element(String(t),/svg/.test(ns||'')); }
  createTextNode(t){ return new Text(t); } createComment(t){ return new Comment(t); } createDocumentFragment(){ return new DocumentFragment(); }
  createEvent(){ const e=new Event(''); e.initEvent=(t,b,c)=>{ e.type=t; e.bubbles=b; e.cancelable=c; }; e.initCustomEvent=(t,b,c,d)=>{ e.type=t; e.bubbles=b; e.detail=d; }; return e; }
  createRange(){ return { selectNodeContents(){}, setStart(){}, setEnd(){}, collapse(){}, createContextualFragment:h=>parseHTML(h), getBoundingClientRect:()=>({top:0,left:0,width:0,height:0}) }; }
  createTreeWalker(root,show){ const all=[]; const rec=n=>{ for(const c of n.childNodes){ if(show===4?c.nodeType===3:c.nodeType===1) all.push(c); rec(c); } }; rec(root); let i=-1; return { currentNode:root, nextNode(){ i++; this.currentNode=all[i]||null; return this.currentNode; } }; }
  get documentElement(){ return this._html; } get body(){ return this._body; } get head(){ return this._head; }
  get activeElement(){ const a=this._active; return a&&a.isConnected?a:this._body; }
  get title(){ return this._title||''; } set title(v){ this._title=String(v); }
  querySelector(s){ return qs(this,s); } querySelectorAll(s){ return qsa(this,s); }
  getElementsByTagName(t){ return qsa(this,t); } getElementsByClassName(c){ return qsa(this,c.split(/\s+/).filter(Boolean).map(x=>'.'+x).join('')); }
  get children(){ return this.childNodes.filter(n=>n.nodeType===1); }
  get location(){ return G.location; } get defaultView(){ return G; } get scrollingElement(){ return this._body; }
  hasFocus(){ return true; }
  execCommand(c){ if(c==='copy') return true; return false; }
  getSelection(){ return G.getSelection(); }
  open(){ this._written=''; } write(s){ this._written=(this._written||'')+s; } close(){ if(this._written!=null){ this._body.innerHTML=this._written; this._written=null; } }
  elementFromPoint(){ return null; }
  startViewTransition(f){ try{ f&&f(); }catch(e){ report(e); } return {finished:Promise.resolve(),ready:Promise.resolve(),updateCallbackDone:Promise.resolve()}; }
}
const document=new Document(); G.document=document; G.Document=Document; G.HTMLDocument=Document;
document._html=document.createElement('html'); document._head=document.createElement('head'); document._body=document.createElement('body');
document._insert([document._html],-1); document._html._insert([document._head,document._body],-1); document._html.setAttribute('lang','pt-BR');

// ---------- window ----------
G.innerWidth=640; G.innerHeight=480; G.outerWidth=640; G.outerHeight=480; G.devicePixelRatio=1; G.scrollX=G.scrollY=G.pageXOffset=G.pageYOffset=0;
G.screen={width:640,height:480,availWidth:640,availHeight:480,orientation:{type:'landscape-primary',angle:0,addEventListener(){},lock:()=>Promise.resolve()}};
G.scrollTo=G.scroll=G.scrollBy=()=>{};
{ const P=EventTarget.prototype; G.addEventListener=function(...a){ return P.addEventListener.apply(G,a); }; G.removeEventListener=function(...a){ return P.removeEventListener.apply(G,a); }; G.dispatchEvent=function(e){ return P.dispatchEvent.call(G,e); }; }
G.matchMedia=q=>({ matches:/prefers-reduced-motion:\s*reduce/.test(q)?false:/(max-width:\s*(\d+))/.test(q)?640<=+RegExp.$2:/(min-width:\s*(\d+))/.test(q)?640>=+RegExp.$2:false, media:q, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){}, onchange:null });
G.getComputedStyle=el=>{ const s=el&&el.style; return new Proxy({},{ get(t,k){ if(k==='getPropertyValue') return p=>s?s.getPropertyValue(p):''; if(k==='display') return el&&el.hidden?'none':(s&&s.display)||'block'; return s&&typeof k==='string'?s[k]:''; } }); };
G.getSelection=()=>({ removeAllRanges(){}, addRange(){}, toString:()=>'', rangeCount:0 });
G.alert=m=>{ op({t:'log',l:'info',m:'alert: '+m}); }; G.confirm=()=>true; G.prompt=(m,d)=>d==null?null:String(d);
G.print=()=>{}; G.focus=()=>{}; G.blur=()=>{}; G.close=()=>{}; G.stop=()=>{};
G.open=(url)=>{ op({t:'open',url:String(url||'')}); return null; };
G.navigator={ userAgent:'Mozilla/5.0 (Linux; NewLife Console LOVE) NewLifeConsole', language:'pt-BR', languages:['pt-BR'], platform:'Linux aarch64', onLine:true, maxTouchPoints:0, hardwareConcurrency:4, deviceMemory:1, cookieEnabled:false,
  vibrate:()=>true, clipboard:{ writeText:t=>{ op({t:'clipboard',v:String(t)}); return Promise.resolve(); }, readText:()=>Promise.resolve('') }, share:undefined, canShare:()=>false,
  serviceWorker:undefined, storage:{ persist:()=>Promise.resolve(true), estimate:()=>Promise.resolve({usage:0,quota:1e9}) }, getGamepads:()=>[], wakeLock:undefined, sendBeacon:()=>false };
const LOC={ href:'file:///console/index.html', protocol:'file:', host:'', hostname:'', port:'', pathname:'/console/index.html', search:'', origin:'null', _hash:'',
  get hash(){ return this._hash; }, set hash(v){ v=String(v); if(v&&v[0]!=='#') v='#'+v; if(v==='#') v=''; const ch=v!==this._hash; this._hash=v; if(ch) setTimeout(()=>G.dispatchEvent(new Event('hashchange')),0); },
  reload(){ op({t:'reload'}); }, assign(u){ op({t:'open',url:String(u)}); }, replace(u){ op({t:'open',url:String(u)}); }, toString(){ return this.href; } };
G.location=LOC;
G.history={ length:1, state:null, pushState(){}, replaceState(){}, back(){}, forward(){}, go(){} };
// localStorage: o Lua manda tudo no início e grava cada mudança em disco (fica no save do LÖVE, fora do .love)
class Storage{ constructor(p){ this._p=p; this._m=new Map(); }
  getItem(k){ k=String(k); return this._m.has(k)?this._m.get(k):null; }
  setItem(k,v){ k=String(k); v=String(v); if(this._m.get(k)===v) return; this._m.set(k,v); if(this._p) op({t:'ls',k,v}); }
  removeItem(k){ k=String(k); if(!this._m.has(k)) return; this._m.delete(k); if(this._p) op({t:'ls',k,v:null}); }
  clear(){ for(const k of [...this._m.keys()]) this.removeItem(k); } key(i){ return [...this._m.keys()][i]||null; } get length(){ return this._m.size; } }
const LS=new Storage(true), SS=new Storage(false);
G.localStorage=new Proxy(LS,{ get(t,k){ if(k in t||typeof k!=='string') { const v=t[k]; return typeof v==='function'?v.bind(t):v; } return t.getItem(k)??undefined; }, set(t,k,v){ t.setItem(k,v); return true; }, ownKeys(t){ return [...t._m.keys()]; }, getOwnPropertyDescriptor(t,k){ return t._m.has(k)?{value:t._m.get(k),enumerable:true,configurable:true}:undefined; } });
G.sessionStorage=SS; G.Storage=Storage;
// observadores
class MutationObserver{ constructor(cb){ this._cb=cb; this._t=[]; this._q=[]; }
  observe(target,o){ this._t.push({target,o:o||{}}); if(!MUT_OBS.includes(this)) MUT_OBS.push(this); }
  disconnect(){ this._t=[]; MUT_OBS=MUT_OBS.filter(x=>x!==this); this._q=[]; } takeRecords(){ const q=this._q; this._q=[]; return q; }
  _consider(target,rec){ for(const {target:t,o} of this._t){ const inside=t===target||o.subtree&&t.contains(target); if(!inside) continue;
      if(rec.type==='childList'&&!o.childList||rec.type==='characterData'&&!o.characterData||rec.type==='attributes'&&!(o.attributes||o.attributeFilter)) continue;
      if(rec.type==='attributes'&&o.attributeFilter&&!o.attributeFilter.includes(rec.attributeName)) continue;
      this._q.push(Object.assign({target,addedNodes:[],removedNodes:[]},rec)); if(!this._sched){ this._sched=true; Promise.resolve().then(()=>{ this._sched=false; const q=this.takeRecords(); if(q.length) try{ this._cb(q,this); }catch(e){ report(e); } }); } return; } } }
G.MutationObserver=MutationObserver;
G.ResizeObserver=class{ constructor(cb){ this._cb=cb; } observe(){} unobserve(){} disconnect(){} };
G.IntersectionObserver=class{ constructor(cb){ this._cb=cb; } observe(el){ setTimeout(()=>{ try{ this._cb([{target:el,isIntersecting:true,intersectionRatio:1}],this); }catch(e){} },0); } unobserve(){} disconnect(){} };
// Blob / URL / Image / TextDecoder / crypto / fetch
const BLOBS=new Map(); let BLOBN=0;
G.Blob=class{ constructor(parts,o){ this._s=(parts||[]).map(p=>typeof p==='string'?p:p&&p._s!==undefined?p._s:String(p)).join(''); this.type=o&&o.type||''; this.size=this._s.length; } text(){ return Promise.resolve(this._s); } };
G.File=G.Blob;
G.URL=class{ constructor(u,b){ this.href=String(u); this.searchParams=new URLSearchParams(this.href.split('?')[1]||''); } toString(){ return this.href; }
  static createObjectURL(b){ const u='blob:nl/'+(++BLOBN); BLOBS.set(u,b&&b._s!==undefined?{type:b.type,s:b._s}:null); return u; } static revokeObjectURL(u){ BLOBS.delete(u); } };
G.__nl_blob=u=>BLOBS.get(u);
G.URLSearchParams=class{ constructor(q){ this._m=new Map(); String(q||'').replace(/^\?/,'').split('&').filter(Boolean).forEach(p=>{ const [k,v]=p.split('='); this._m.set(decodeURIComponent(k),decodeURIComponent(v||'')); }); } get(k){ return this._m.has(k)?this._m.get(k):null; } has(k){ return this._m.has(k); } set(k,v){ this._m.set(k,String(v)); } toString(){ return [...this._m].map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&'); } };
G.Image=class extends Element{ constructor(){ super('img'); } };
G.TextDecoder=class{ decode(b){ if(!b) return ''; let s=''; const u=new Uint8Array(b.buffer||b); for(let i=0;i<u.length;i++) s+=String.fromCharCode(u[i]); try{ return decodeURIComponent(escape(s)); }catch(e){ return s; } } };
G.TextEncoder=class{ encode(s){ const u=unescape(encodeURIComponent(String(s))); const a=new Uint8Array(u.length); for(let i=0;i<u.length;i++) a[i]=u.charCodeAt(i); return a; } };
G.crypto={ getRandomValues(a){ for(let i=0;i<a.length;i++) a[i]=Math.floor(Math.random()*4294967296); return a; }, randomUUID:()=>'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{ const r=Math.random()*16|0; return (c==='x'?r:(r&3|8)).toString(16); }), subtle:undefined };
// fetch: o console é offline para o JS; o atualizador é do LÖVE (curl), não do jogo
G.fetch=()=>Promise.reject(new TypeError('offline'));
G.XMLHttpRequest=class{ open(){} send(){ setTimeout(()=>{ this.status=0; if(this.onerror) this.onerror(new Event('error')); },0); } setRequestHeader(){} abort(){} addEventListener(){} };
G.Worker=undefined; G.SharedWorker=undefined; G.WebSocket=undefined;
G.atob=s=>{ const A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; s=String(s).replace(/[^A-Za-z0-9+/]/g,''); let o='',b=0,n=0; for(const c of s){ b=b<<6|A.indexOf(c); n+=6; if(n>=8){ n-=8; o+=String.fromCharCode(b>>n&255); } } return o; };
G.btoa=s=>{ const A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; s=String(s); let o=''; for(let i=0;i<s.length;i+=3){ const a=s.charCodeAt(i),b=s.charCodeAt(i+1),c=s.charCodeAt(i+2); const n=a<<16|(b||0)<<8|(c||0); o+=A[n>>18&63]+A[n>>12&63]+(i+1<s.length?A[n>>6&63]:'=')+(i+2<s.length?A[n&63]:'='); } return o; };
// toLocaleString('pt-BR'/'en-US') com separador de milhar (o QuickJS não tem Intl)
const nfmt=(n,loc,o)=>{ o=o||{}; if(!isFinite(n)) return String(n); const en=/^en/i.test(loc||'pt'); const mx=o.maximumFractionDigits!=null?o.maximumFractionDigits:(o.minimumFractionDigits!=null?Math.max(o.minimumFractionDigits,3):3), mn=o.minimumFractionDigits||0;
  let s=Math.abs(n).toFixed(mx); let [i,f='']=s.split('.'); f=f.replace(/0+$/,''); while(f.length<mn) f+='0';
  i=i.replace(/\B(?=(\d{3})+(?!\d))/g,en?',':'.'); let r=i+(f?(en?'.':',')+f:''); if(n<0&&+s!==0) r='-'+r;
  if(o.style==='currency'){ const sym=o.currency==='USD'?'$':o.currency==='EUR'?'€':'R$'; r=(n<0?'-':'')+sym+(en?'':'\u00a0')+r.replace('-',''); } else if(o.style==='percent') r=nfmt(n*100,loc,{maximumFractionDigits:o.maximumFractionDigits||0})+'%';
  return r; };
Number.prototype.toLocaleString=function(loc,o){ return nfmt(+this,loc,o); };
G.Intl={ NumberFormat:class{ constructor(l,o){ this.l=l; this.o=o; } format(n){ return nfmt(+n,this.l,this.o); } formatToParts(n){ return [{type:'literal',value:this.format(n)}]; } resolvedOptions(){ return {locale:this.l||'pt-BR'}; } },
  DateTimeFormat:class{ constructor(l,o){ this.l=l; } format(d){ d=new Date(d==null?Date.now():d); return d.toLocaleDateString(this.l); } resolvedOptions(){ return {locale:this.l||'pt-BR',timeZone:'UTC'}; } },
  PluralRules:class{ select(n){ return n===1?'one':'other'; } }, Collator:class{ compare(a,b){ return String(a).localeCompare(String(b)); } }, Segmenter:undefined };
const p2=n=>String(n).padStart(2,'0');
Date.prototype.toLocaleDateString=function(loc){ return /^en/i.test(loc||'')?(this.getMonth()+1)+'/'+this.getDate()+'/'+this.getFullYear():p2(this.getDate())+'/'+p2(this.getMonth()+1)+'/'+this.getFullYear(); };
Date.prototype.toLocaleTimeString=function(){ return p2(this.getHours())+':'+p2(this.getMinutes())+':'+p2(this.getSeconds()); };
Date.prototype.toLocaleString=function(loc){ return this.toLocaleDateString(loc)+' '+this.toLocaleTimeString(); };
String.prototype.localeCompare=(function(orig){ const fold=s=>String(s).normalize?String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase():String(s).toLowerCase(); return function(b){ const x=fold(this), y=fold(b); return x<y?-1:x>y?1:orig.call(String(this),String(b)); }; })(String.prototype.localeCompare);

// ---------- WebAudio: grafo espelhado no LÖVE ----------
let AID=0;
class AParam{ constructor(node,name,v){ this._n=node; this._k=name; this._v=v; this.defaultValue=v; this.minValue=-3.4e38; this.maxValue=3.4e38; }
  get value(){ return this._v; } set value(v){ this._v=+v; op({t:'a',o:'pv',n:this._n._id,p:this._k,v:+v}); }
  setValueAtTime(v,t){ this._v=+v; op({t:'a',o:'pa',n:this._n._id,p:this._k,f:'set',v:+v,at:+t}); return this; }
  linearRampToValueAtTime(v,t){ this._v=+v; op({t:'a',o:'pa',n:this._n._id,p:this._k,f:'lin',v:+v,at:+t}); return this; }
  exponentialRampToValueAtTime(v,t){ this._v=+v; op({t:'a',o:'pa',n:this._n._id,p:this._k,f:'exp',v:+v,at:+t}); return this; }
  setTargetAtTime(v,t,c){ this._v=+v; op({t:'a',o:'pa',n:this._n._id,p:this._k,f:'tgt',v:+v,at:+t,c:+c}); return this; }
  setValueCurveAtTime(a,t,d){ const n=a.length; for(let i=0;i<n;i++) this.linearRampToValueAtTime(a[i],t+d*i/Math.max(1,n-1)); return this; }
  cancelScheduledValues(t){ op({t:'a',o:'pc',n:this._n._id,p:this._k,at:+t}); return this; } cancelAndHoldAtTime(t){ return this.cancelScheduledValues(t); } }
class ANode{ constructor(ctx,type,params,extra){ this.context=ctx; this._id=++AID; this.numberOfInputs=1; this.numberOfOutputs=1; this.channelCount=2; op({t:'a',o:'new',n:this._id,k:type,x:extra||null});
    for(const [k,v] of Object.entries(params||{})) this[k]=new AParam(this,k,v); }
  connect(d){ if(d instanceof AParam) op({t:'a',o:'cp',n:this._id,d:d._n._id,p:d._k}); else if(d) op({t:'a',o:'c',n:this._id,d:d._id}); return d; }
  disconnect(d){ op({t:'a',o:'dc',n:this._id,d:d&&d._id||0}); } addEventListener(){} removeEventListener(){} }
class OscNode extends ANode{ constructor(c){ super(c,'osc',{frequency:440,detune:0}); this._type='sine'; } get type(){ return this._type; } set type(v){ this._type=v; op({t:'a',o:'set',n:this._id,k:'type',v}); }
  start(t){ op({t:'a',o:'start',n:this._id,at:+(t||0)}); } stop(t){ op({t:'a',o:'stop',n:this._id,at:+(t||0)}); const at=+(t||0); setTimeout(()=>{ if(typeof this.onended==='function') this.onended(); },Math.max(0,(at-this.context.currentTime)*1000)); } setPeriodicWave(){} }
class BiqNode extends ANode{ constructor(c){ super(c,'biq',{frequency:350,Q:1,gain:0,detune:0}); this._type='lowpass'; } get type(){ return this._type; } set type(v){ this._type=v; op({t:'a',o:'set',n:this._id,k:'type',v}); } getFrequencyResponse(){} }
class ABuffer{ constructor(ch,len,sr){ this.numberOfChannels=ch; this.length=len; this.sampleRate=sr; this.duration=len/sr; this._d=[]; for(let i=0;i<ch;i++) this._d.push(new Float32Array(len)); this._id=0; }
  getChannelData(i){ this._sent=false; return this._d[i]; } copyToChannel(src,i){ this._d[i].set(src); this._sent=false; } copyFromChannel(dst,i){ dst.set(this._d[i]); }
  _ship(){ if(this._sent&&this._id) return this._id; this._id=++AID; this._sent=true; // PCM 16 bits em base64 (uma vez por buffer)
    const parts=[]; for(const d of this._d){ let s=''; for(let i=0;i<d.length;i++){ let v=Math.max(-1,Math.min(1,d[i]))*32767|0; if(v<0) v+=65536; s+=String.fromCharCode(v&255,v>>8); } parts.push(G.btoa(s)); }
    op({t:'a',o:'buf',n:this._id,sr:this.sampleRate,len:this.length,ch:parts}); return this._id; } }
class SrcNode extends ANode{ constructor(c){ super(c,'src',{playbackRate:1,detune:0}); this._buf=null; this._loop=false; }
  get buffer(){ return this._buf; } set buffer(b){ this._buf=b; if(b) op({t:'a',o:'set',n:this._id,k:'buffer',v:b._ship()}); }
  get loop(){ return this._loop; } set loop(v){ this._loop=!!v; op({t:'a',o:'set',n:this._id,k:'loop',v:!!v}); }
  start(t,off,dur){ if(this._buf) op({t:'a',o:'set',n:this._id,k:'buffer',v:this._buf._ship()}); op({t:'a',o:'start',n:this._id,at:+(t||0),off:+(off||0),dur:dur==null?null:+dur}); }
  stop(t){ op({t:'a',o:'stop',n:this._id,at:+(t||0)}); } }
class ConvNode extends ANode{ constructor(c){ super(c,'conv',{}); this._buf=null; this.normalize=true; } get buffer(){ return this._buf; } set buffer(b){ this._buf=b; if(b) op({t:'a',o:'set',n:this._id,k:'ir',v:b.duration}); } }
class AudioContext{
  constructor(o){ this.sampleRate=(o&&o.sampleRate)||G.__NL_SR||22050; this._t0=NOW; this.state='suspended'; this._id=0; this.destination={_id:0,context:this,maxChannelCount:2}; this.listener={}; op({t:'a',o:'ctx',sr:this.sampleRate}); this.baseLatency=0.05; this.outputLatency=0.05;
    this.onstatechange=null; setTimeout(()=>{ if(USER_GESTURE) this.resume(); },0); }
  get currentTime(){ return G.__NL_ATIME!=null?G.__NL_ATIME:(NOW-this._t0)/1000; }
  resume(){ if(this.state!=='running'){ this.state='running'; op({t:'a',o:'resume'}); if(typeof this.onstatechange==='function') this.onstatechange(); } return Promise.resolve(); }
  suspend(){ if(this.state==='running'){ this.state='suspended'; op({t:'a',o:'suspend'}); if(typeof this.onstatechange==='function') this.onstatechange(); } return Promise.resolve(); }
  close(){ this.state='closed'; op({t:'a',o:'suspend'}); return Promise.resolve(); }
  createGain(){ return new ANode(this,'gain',{gain:1}); }
  createOscillator(){ return new OscNode(this); }
  createBiquadFilter(){ return new BiqNode(this); }
  createDelay(m){ return new ANode(this,'delay',{delayTime:0},{max:m||1}); }
  createBuffer(ch,len,sr){ return new ABuffer(ch,len,sr); }
  createBufferSource(){ return new SrcNode(this); }
  createConvolver(){ return new ConvNode(this); }
  createDynamicsCompressor(){ return new ANode(this,'gain',{gain:1,threshold:-24,knee:30,ratio:12,attack:.003,release:.25}); }
  createStereoPanner(){ return new ANode(this,'pan',{pan:0}); }
  createWaveShaper(){ const n=new ANode(this,'gain',{gain:1}); n.curve=null; n.oversample='none'; return n; }
  createAnalyser(){ const n=new ANode(this,'gain',{gain:1}); n.fftSize=2048; n.frequencyBinCount=1024; n.getByteFrequencyData=a=>a.fill(0); n.getFloatTimeDomainData=a=>a.fill(0); n.getByteTimeDomainData=a=>a.fill(128); return n; }
  createChannelMerger(){ return new ANode(this,'gain',{gain:1}); } createChannelSplitter(){ return new ANode(this,'gain',{gain:1}); }
  createMediaElementSource(){ return new ANode(this,'gain',{gain:1}); }
  createPeriodicWave(){ return {}; }
  decodeAudioData(){ return Promise.reject(new Error('sem decodificação')); }
  addEventListener(){} removeEventListener(){} }
G.AudioContext=G.webkitAudioContext=AudioContext; G.OfflineAudioContext=undefined;
let USER_GESTURE=false;
G.speechSynthesis=undefined;

// ---------- CSS: cascata pequena (display, cores, grade, alinhamento) ----------
// Só seletores comuns; regras indexadas pela classe/id/tag do último composto para ficar rápido no QuickJS.
const CSS_PROPS=new Set(['display','flex-direction','background','background-color','color','font-weight','font-size','text-align','aspect-ratio','border-radius','grid-template-columns','justify-content','opacity','width','height','border-color','border','border-left','visibility','white-space','text-transform','font-style','text-decoration','gap','flex-wrap']);
const RULES={cls:new Map(),id:new Map(),tag:new Map(),any:[]}; let RULEN=0; const VARRULES=[];
function cssBlocks(css){ const out=[]; let i=0; const L=css.length;
  while(i<L){ const o=css.indexOf('{',i); if(o<0) break; const sel=css.slice(i,o).trim(); let d=1,j=o+1; while(j<L&&d){ const c=css[j]; if(c==='{') d++; else if(c==='}') d--; j++; }
    const body=css.slice(o+1,j-1); i=j;
    if(/^@(media|supports|layer|container)/i.test(sel)){ if(/prefers-color-scheme:\s*light|hover|pointer|print|prefers-reduced|min-width:\s*(7|8|9|\d{4})\d*px|orientation:\s*portrait/i.test(sel)) continue; out.push(...cssBlocks(body)); }
    else if(!/^@/.test(sel)) out.push([sel,body]); }
  return out; }
function declsOf(body){ const d={}, v={}; let any=false, anyv=false; for(const part of body.split(/;(?![^(]*\))/)){ const k=part.indexOf(':'); if(k<0) continue; const p=part.slice(0,k).trim().toLowerCase(), val=part.slice(k+1).trim().replace(/\s*!important$/,''); if(!p) continue; if(p.startsWith('--')){ v[p]=val; anyv=true; } else if(CSS_PROPS.has(p)){ d[p]=val; any=true; } } return {d:any?d:null,v:anyv?v:null}; }
function loadCSS(css){ css=String(css||'').replace(/\/\*[\s\S]*?\*\//g,'');
  for(const [sel,body] of cssBlocks(css)){ const {d,v}=declsOf(body); if(!d&&!v) continue;
    for(const s of sel.split(/,(?![^(]*\))/)){ const t=s.trim(); if(!t||/::?(before|after|placeholder|selection|marker|-webkit|-moz|hover|active|focus|visited|backdrop|first-line|first-letter)/.test(t)) continue; let g; try{ g=parseSel(t); }catch(e){ continue; } if(!g[0]||!g[0].length) continue;
      const key=g[0][g[0].length-1].c; const r={g,key,d,v,n:++RULEN};
      if(v) VARRULES.push(r);
      if(!d) continue;
      if(key.id){ const a=RULES.id.get(key.id)||[]; a.push(r); RULES.id.set(key.id,a); }
      else if(key.cls.length){ const c=key.cls[0]; const a=RULES.cls.get(c)||[]; a.push(r); RULES.cls.set(c,a); }
      else if(key.tag){ const a=RULES.tag.get(key.tag)||[]; a.push(r); RULES.tag.set(key.tag,a); }
      else RULES.any.push(r); } } }
G.__nl_css=loadCSS;
function rulesFor(el){ const out=[]; const add=a=>{ if(a) for(const r of a) if(matchGroups(el,r.g)) out.push(r); };
  const id=el._attrs.get('id'); if(id) add(RULES.id.get(id)); for(const c of el._clsList()) add(RULES.cls.get(c)); add(RULES.tag.get(el.tagName)); add(RULES.any);
  if(out.length>1) out.sort((a,b)=>a.n-b.n); return out; }
let VCACHE=new Map();
function varOf(el,name){ for(let n=el;n&&n.nodeType===1;n=n.parentNode){ const st=n._attrs.get('style'); if(st&&st.indexOf(name)>=0){ const k=st.indexOf(name+':')>=0?st.indexOf(name+':'):st.indexOf(name); const rest=st.slice(k+name.length).replace(/^\s*:\s*/,''); const e=rest.indexOf(';'); return (e<0?rest:rest.slice(0,e)).trim(); }
    let vm=VCACHE.get(n); if(vm===undefined){ vm=null; for(const r of VARRULES){ if(matchGroups(n,r.g)){ vm=vm||{}; Object.assign(vm,r.v); } } VCACHE.set(n,vm); } if(vm&&vm[name]!=null) return vm[name]; } return null; }
function resolveVars(el,val,depth){ depth=depth||0; if(val.indexOf('var(')<0||depth>6) return val;
  let out='', i=0; while(i<val.length){ const k=val.indexOf('var(',i); if(k<0){ out+=val.slice(i); break; } out+=val.slice(i,k); let d=1,j=k+4; while(j<val.length&&d){ if(val[j]==='(') d++; else if(val[j]===')') d--; j++; }
    const inner=val.slice(k+4,j-1); const c=inner.indexOf(','); const name=(c<0?inner:inner.slice(0,c)).trim(); const fb=c<0?'':inner.slice(c+1).trim();
    const v=varOf(el,name); out+=resolveVars(el,v!=null?v:fb,depth+1); i=j; }
  return out; }
function styleMap(el){ const map={}; for(const r of rulesFor(el)) Object.assign(map,r.d); const sa=el._attrs.get('style'); if(sa){ for(const dcl of sa.split(/;(?![^(]*\))/)){ const k=dcl.indexOf(':'); if(k<0) continue; const p=dcl.slice(0,k).trim().toLowerCase(); if(CSS_PROPS.has(p)) map[p]=dcl.slice(k+1).trim(); } } return map; }
const BLOCK=new Set(['div','p','section','header','footer','nav','main','article','aside','h1','h2','h3','h4','h5','h6','ul','ol','li','form','fieldset','table','tr','pre','blockquote','details','summary','figure','figcaption','dl','dt','dd','hr','address','legend','dialog','tbody','thead','menu','body','html']);
function dispOf(el,map){
  const t=el._lname; if(t==='style'||t==='script'||t==='template'||t==='head'||t==='meta'||t==='link'||t==='title'||t==='noscript'||t==='datalist'||t==='option'||t==='optgroup') return 'n';
  if(el._attrs.has('hidden')) return 'n';
  if(t==='dialog'&&!el._attrs.has('open')) return 'n';
  const d0=map.display; if(d0==='none'||map.visibility==='hidden') return 'n';
  const d=d0||(BLOCK.has(t)?'block':'inline'); const col=/column/.test(map['flex-direction']||'');
  if(d==='flex'||d==='inline-flex') return col?'b':'r';
  if(d==='grid'||d==='inline-grid') return 'g';
  if(d==='inline-block'||d==='table-cell') return 'k';
  if(d==='inline'||d==='contents') return 'i';
  return 'b'; }
const SHORT={'background':'bg','background-color':'bg','color':'c','font-weight':'fw','font-size':'fs','text-align':'ta','aspect-ratio':'ar','border-radius':'br','grid-template-columns':'gtc','justify-content':'jc','opacity':'op','width':'w','height':'h','border-color':'bc','border':'bd','border-left':'bl','white-space':'ws','text-transform':'tt','font-style':'fst','text-decoration':'td','gap':'gap','flex-wrap':'fwr'};
function compact(el,map){ let o=null; for(const k in map){ const s=SHORT[k]; if(!s) continue; let v=map[k]; if(v.indexOf('var(')>=0) v=resolveVars(el,v); if(v==='') continue; (o||(o={}))[s]=v; } return o; }

// ---------- vista para o LÖVE ----------
// Cada nó vira [tag, nid, disp, flags, classes, estilo, id, filhos...] e texto vira string.
// <svg> vira ['svg', nid, disp, flags, classes, {w,h,vb,st}, svgId]; o texto do SVG vai uma vez só em out.svg[svgId].
const SVGS=new Map(), SVGBYID=new Map(); let SVGN=0; const SVG_SENT=new Set();
let VIEW_NIDS=new Map();
function nidOf(el){ if(!el) return 0; if(!el._nid){ el._nid=++NID; } VIEW_NIDS.set(el._nid,el); return el._nid; }
function hasClick(el){ const L=el._ls; return typeof el.onclick==='function'||!!(L&&(L.click&&L.click.length||L.pointerdown&&L.pointerdown.length||L.mousedown&&L.mousedown.length))||el._attrs.has('onclick'); }
function interactive(el,deleg){ const t=el._lname; if(t==='button'||t==='select'||t==='textarea'||t==='summary') return true; if(t==='input') return el.type!=='hidden'; if(t==='a'&&el._attrs.has('href')) return true; if(t==='label'&&el.querySelector('input[type=checkbox],input[type=radio]')) return true;
  if(hasClick(el)) return el!==G.document.body&&el.id!=='app'&&!/^(modal|game|sheetBody|log|palco|death|start|sheetWrap|modalWrap|gameWrap|sheetPath|sheetNav|sheetSections)$/.test(el.id);
  const r=el._attrs.get('role'); if(r==='button'||r==='tab'||r==='checkbox'||r==='switch'||r==='menuitem'||r==='option') return true;
  const ti=el._attrs.get('tabindex'); if(ti!=null&&+ti>=0) return true;
  if(deleg){ for(const k of el._attrs.keys()) if(k.startsWith('data-')&&k!=='data-tip') return true; if(el._clsList().some(c=>c==='fam3'||c==='row'||c==='chip'||c==='card-btn')) return true; }
  return false; }
function viewOf(el,deleg,inBtn){
  const map=styleMap(el); const d=dispOf(el,map); if(d==='n') return null;
  const t=el._lname;
  if(t==='svg'||el._svg&&t!=='foreignobject'){ const s=outer(el); let id=SVGS.get(s); if(!id){ id=++SVGN; if(SVGS.size>1500){ SVGS.clear(); SVGBYID.clear(); SVG_SENT.clear(); } SVGS.set(s,id); SVGBYID.set(id,s); } const o=['svg',0,d==='b'?'b':'k',0,'',null,id]; if(!SVG_SENT.has(id)){ SVG_SENT.add(id); NEW_SVG[id]=s; } const w=el.getAttribute('width'),h=el.getAttribute('height'); o[5]={w:w||'',h:h||'',vb:el.getAttribute('viewBox')||'',s:compact(el,map),cls:el.className||''}; if(hasClick(el)) o[1]=nidOf(el); return o; }
  if(t==='img'){ const src=el.getAttribute('src')||''; let svg=null; if(/^data:image\/svg\+xml/.test(src)){ const k=src.indexOf(','); const body=src.slice(k+1); svg=/;base64/.test(src.slice(0,k))?G.atob(body):decodeURIComponent(body); } else if(/^blob:/.test(src)){ const b=BLOBS.get(src); if(b) svg=b.s; }
    if(svg){ let id=SVGS.get(svg); if(!id){ id=++SVGN; if(SVGS.size>1500){ SVGS.clear(); SVGBYID.clear(); SVG_SENT.clear(); } SVGS.set(svg,id); SVGBYID.set(id,svg); } if(!SVG_SENT.has(id)){ SVG_SENT.add(id); NEW_SVG[id]=svg; } return ['svg',hasClick(el)?nidOf(el):0,d==='b'?'b':'k',0,el.className||'',{w:el.getAttribute('width')||'',h:el.getAttribute('height')||'',s:compact(el,map)},id]; }
    const alt=el.getAttribute('alt'); return alt?alt:null; }
  if(t==='br') return '\n';
  const native=/^(button|a|input|select|textarea|summary)$/.test(t)&&(t!=='a'||el._attrs.has('href')||hasClick(el));
  let act=native?!inBtn||!NATIVE_PARENT:(!inBtn&&interactive(el,deleg));
  let flags=0; // 1 focável, 2 desabilitado, 4 marcado, 8 foco atual, 16 pressionado/atual
  if(act) flags|=1; if(el._attrs.has('disabled')||el._clsList().includes('dis')||el.getAttribute('aria-disabled')==='true') flags|=2;
  if(el.checked||el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-checked')==='true'||el.getAttribute('aria-selected')==='true') flags|=4;
  if(G.document._active===el) flags|=8; if(el.getAttribute('aria-current')||el._clsList().some(c=>c==='on'||c==='active'||c==='nav-active'||c==='sel'||c==='atual')) flags|=16;
  const st=compact(el,map);
  const o=[t,act?nidOf(el):0,d,flags,el._attrs.get('class')||'',st,el._attrs.get('id')||''];
  if(t==='input'||t==='textarea'||t==='select'){ const x={ty:el.type,v:String(el.value==null?'':el.value),ph:el.getAttribute('placeholder')||'',id:el.id||''};
    if(t==='select'){ x.opts=el.options.map(op=>[op.value,op.textContent.trim(),op.disabled?1:0]); x.si=el.selectedIndex; }
    if(el.type==='range'||el.type==='number'){ x.min=el.getAttribute('min'); x.max=el.getAttribute('max'); x.step=el.getAttribute('step'); }
    if(el.hasAttribute('readonly')) x.ro=1; if(el.getAttribute('maxlength')) x.ml=+el.getAttribute('maxlength');
    const lab=el.getAttribute('aria-label')||el.getAttribute('title'); if(lab) x.lab=lab; o.push(x); return o; }
  const dg=deleg||hasClick(el);
  const lab=el.getAttribute('aria-label'); if(act&&lab&&!el.textContent.trim()) o.push(lab);
  // um botão de verdade dentro de um bloco clicável (ex.: rostos da família) continua focável; o bloco deixa de ser
  const n0=NATIVE_N, prevNP=NATIVE_PARENT; if(act) NATIVE_PARENT=native;
  if(native&&act) NATIVE_N++;
  for(const c of el.childNodes){ if(c.nodeType===3){ if(c.data) o.push(c.data); } else if(c.nodeType===1){ const v=viewOf(c,dg,inBtn||act); if(v!=null) o.push(v); } }
  NATIVE_PARENT=prevNP;
  if(act&&!native&&NATIVE_N>n0){ o[1]=0; o[3]&=~1; }
  return o; }
let NATIVE_N=0, NATIVE_PARENT=false;
let NEW_SVG={};
G.__nl_view=()=>{ VIEW_NIDS=new Map(); NEW_SVG={}; VCACHE=new Map(); const b=G.document.body; const v=viewOf(b,false,false); return {v,svg:NEW_SVG}; };
G.__nl_el=n=>VIEW_NIDS.get(+n)||null;

// ---------- entrada vinda do LÖVE ----------
function keyEv(type,key,target){ const code={ArrowUp:'ArrowUp',ArrowDown:'ArrowDown',ArrowLeft:'ArrowLeft',ArrowRight:'ArrowRight',Enter:'Enter',Escape:'Escape',' ':'Space',Backspace:'Backspace',Tab:'Tab'}[key]||('Key'+String(key).toUpperCase());
  const ev=new Event(type,{bubbles:true,cancelable:true,key,code,keyCode:{Enter:13,Escape:27,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,Backspace:8,Tab:9,' ':32}[key]||String(key).toUpperCase().charCodeAt(0),repeat:false,shiftKey:false,ctrlKey:false,altKey:false,metaKey:false});
  ev.which=ev.keyCode; ev.target=target; return target.dispatchEvent(ev); }
function handle(m){
  if(m.now!=null) NOW=+m.now;
  if(m.at!=null) G.__NL_ATIME=+m.at;
  switch(m.t){
    case 'init':{ for(const k in (m.ls||{})) LS._m.set(k,m.ls[k]); if(m.lang) G.navigator.language=m.lang; if(m.css) loadCSS(m.css); if(m.hash) LOC._hash=m.hash; G.__NL_SR=m.sr||22050; G.innerWidth=m.w||640; G.innerHeight=m.h||480; break; }
    case 'ready':{ document.readyState='interactive'; document.dispatchEvent(new Event('readystatechange')); document.dispatchEvent(new Event('DOMContentLoaded',{bubbles:true})); document.readyState='complete'; G.dispatchEvent(new Event('load')); break; }
    case 'tick': break;
    case 'svg':{ for(const id of m.ids||[]){ const s=SVGBYID.get(+id); if(s) op({t:'svgdata',id:+id,s}); } break; }
    case 'scroll':{ const el=m.id?document.getElementById(m.id):VIEW_NIDS.get(+m.n); if(el){ el._sh=+m.h||0; el._ch=+m.ch||0; el._sTop=+m.top||0; el.dispatchEvent(new Event('scroll')); } break; }
    case 'click':{ const el=VIEW_NIDS.get(+m.n); if(el){ USER_GESTURE=true; userClick(el); } break; }
    case 'set':{ const el=VIEW_NIDS.get(+m.n); if(!el) break; if(el._lname==='select'){ el.selectedIndex=+m.i; } else el.value=m.v; el.dispatchEvent(new Event('input',{bubbles:true})); if(m.change!==false) el.dispatchEvent(new Event('change',{bubbles:true})); break; }
    case 'focus':{ const el=VIEW_NIDS.get(+m.n); if(el&&document._active!==el){ const old=document._active; document._active=el; if(old) old.dispatchEvent(new Event('blur')); el.dispatchEvent(new Event('focus')); el.dispatchEvent(new Event('focusin',{bubbles:true})); } break; }
    case 'key':{ const tgt=(m.n&&VIEW_NIDS.get(+m.n))||document.activeElement||document.body; USER_GESTURE=true; const ok=keyEv('keydown',m.key,tgt); keyEv('keyup',m.key,tgt); if(ok&&m.key==='Enter'&&tgt._lname==='input'){ const f=tgt.closest('form'); if(f) f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); } break; }
    case 'hidden':{ document.hidden=!!m.v; document.visibilityState=m.v?'hidden':'visible'; document.dispatchEvent(new Event('visibilitychange')); if(m.v) G.dispatchEvent(new Event('pagehide')); break; }
    case 'eval':{ try{ const r=(0,eval)(m.code); op({t:'evalr',id:m.id,v:r===undefined?null:String(r)}); }catch(e){ op({t:'evalr',id:m.id,err:String(e&&e.message||e)}); } break; }
  }
}
G.__nl_in=s=>{ let m; try{ m=JSON.parse(s); }catch(e){ return 'bad'; } try{ handle(m); }catch(e){ report(e); } try{ runTimers(); }catch(e){ report(e); } return ''; };
G.__nl_out=want=>{ const o={ops:OPS.splice(0)}; if(DIRTY||want==='1'){ DIRTY=false; try{ const v=G.__nl_view(); o.view=v.v; o.svg=v.svg; }catch(e){ o.ops.push({t:'log',l:'error',m:'view: '+e.message+'\n'+e.stack}); } }
  const a=document._active; o.focus=a&&a.isConnected&&a._nid?a._nid:0; o.timers=TIMERS.length?Math.max(0,Math.min(...TIMERS.map(t=>t.at))-NOW):-1; o.raf=RAF.length; o.theme=document.documentElement.getAttribute('data-theme')||''; try{ o.mgkey=typeof MG!=='undefined'&&MG&&MG.key?1:0; }catch(e){ o.mgkey=0; } return JSON.stringify(o); };
G.__nl_dirty=()=>{ DIRTY=true; };
})(globalThis);
