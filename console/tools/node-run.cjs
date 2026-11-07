// Roda o jogo do console no Node (sem LÖVE), com o mesmo protocolo que o Lua usa (console/game/host.lua).
// Serve para testar o dom.js e jogar vidas inteiras sozinho: node console/tools/node-run.cjs [vidas] [passos-max]
'use strict';
const vm=require('vm'),fs=require('fs'),path=require('path'),{build}=require('./bundle.cjs');
const LIVES=+(process.argv[2]||1), MAXSTEP=+(process.argv[3]||20000);
const ctx=vm.createContext({}); let now=0; const ls={}; let errors=0; const errs=[];
const B=build('2611071200');
const T=Date.now();
vm.runInContext(B.dom,ctx,{filename:'dom.js'});
const call=(m)=>vm.runInContext(`__nl_in(${JSON.stringify(JSON.stringify(m))})`,ctx);
const flush=()=>new Promise(r=>setImmediate(r));
let view=null, svgs={};
async function out(){ await flush(); const o=JSON.parse(vm.runInContext('__nl_out("")',ctx));
  for(const x of o.ops){ if(x.t==='ls'){ if(x.v==null) delete ls[x.k]; else ls[x.k]=x.v; } else if(x.t==='log'&&x.l==='warn'&&process.env.NL_WARN) console.log('WARN',x.m.slice(0,300)); if(x.t==='log'&&(x.l==='error')){ errors++; if(errs.length<15) errs.push(x.m.slice(0,600)); } }
  if(o.view){ view=o.view; Object.assign(svgs,o.svg); } return o; }
call({t:'init',ls:process.env.NL_LANG?{nlLang:process.env.NL_LANG}:{},now:0,lang:'pt-BR'});
const t1=Date.now(); vm.runInContext(B.code,ctx,{filename:'game.js'}); const tBoot=Date.now()-t1;
call({t:'ready',now:0});
// ---- utilidades da vista ----
const isEl=n=>Array.isArray(n);
function* each(n,anc){ if(!isEl(n)) return; yield [n,anc]; if(n[0]==='svg') return; const a=anc.concat([n]); for(let i=7;i<n.length;i++) yield* each(n[i],a); }
const text=n=>!isEl(n)?String(n):n[0]==='svg'?'':n.slice(7).map(text).join('');
const idIn=(anc,id)=>anc.some(a=>a[6]===id);
function focusables(){ const r=[]; for(const [n,anc] of each(view,[])) if(n[3]&1) r.push({n,anc,t:text(n).trim(),dis:!!(n[3]&2)}); return r; }
function layerOf(){ const ids=new Set(); for(const [n] of each(view,[])) if(n[6]) ids.add(n[6]); return ids; }
async function tick(ms){ now+=ms; call({t:'tick',now}); await out(); }
async function click(f){ call({t:'click',n:f.n[1],now}); await out(); await tick(16); }
const R=()=>Math.random();
(async()=>{
  await out(); for(let i=0;i<120;i++) await tick(50); // splash e timers do início
  let lives=0, steps=0, ages=0, maxAge=0; const seen={};
  while(lives<LIVES&&steps<MAXSTEP){ steps++;
    const ids=layerOf(), fs=focusables(); const pick=(arr)=>arr[Math.floor(R()*arr.length)];
    const inn=id=>fs.filter(f=>idIn(f.anc,id)&&!f.dis);
    let c=null;
    if(ids.has('nlUpd')) { await tick(500); continue; }
    if(ids.has('gameWrap')&&inn('game').length){ c=pick(inn('game')); }
    else if(ids.has('modalWrap')&&inn('modal').length){ c=pick(inn('modal')); }
    else if(ids.has('death')&&inn('death').length){ lives++; seen.death=(seen.death||0)+1; if(lives>=LIVES) break; c=inn('death').find(f=>f.n[6]==='dNew')||pick(inn('death')); }
    else if(ids.has('start')&&inn('start').length){ const s=inn('start'); c=s.find(f=>f.n[6]==='stRand')||s.find(f=>f.n[6]==='stNew')||pick(s); }
    else if(ids.has('sheetWrap')&&inn('sheetWrap').length){ const s=inn('sheetBody'); seen.sheet=(seen.sheet||0)+1; c=R()<.35&&s.length?pick(s):inn('sheetWrap').find(f=>f.n[6]==='sheetClose'); }
    else { const a=fs.find(f=>f.n[6]==='nAge'&&!f.dis); if(R()<.08){ const nv=fs.filter(f=>/^(nCareer|nAssets|nRel|nAct)$/.test(f.n[6])); c=pick(nv); } else c=a; if(c===a) ages++; }
    if(!c){ await tick(300); if(steps%50===0) console.log('sem ação', [...ids].slice(0,30).join(',')); continue; }
    await click(c); for(let k=0;k<3;k++) await tick(120);
  }
  const age=vm.runInContext('S&&S.me?S.me.age:-1',ctx);
  console.log(JSON.stringify({boot_ms:tBoot,total_ms:Date.now()-T,steps,ages,lives,last_age:age,errors,svgs:Object.keys(svgs).length,ls_keys:Object.keys(ls).length,seen}));
  for(const e of errs) console.log('ERRO:',e);
})().catch(e=>{ console.error('FALHOU',e); process.exit(1); });
