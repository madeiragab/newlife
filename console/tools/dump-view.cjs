// Mostra a árvore da vista (o que o LÖVE recebe) em texto: node console/tools/dump-view.cjs [cena]
'use strict';
const vm=require('vm'),{build}=require('./bundle.cjs');
const B=build('2611071200'); const ctx=vm.createContext({}); let now=0;
vm.runInContext(B.dom,ctx); const call=m=>vm.runInContext(`__nl_in(${JSON.stringify(JSON.stringify(m))})`,ctx);
call({t:'init',ls:{},now:0}); vm.runInContext(B.code,ctx); call({t:'ready',now:0});
for(let i=0;i<60;i++){ now+=50; call({t:'tick',now}); }
const scene=process.argv[2]||'main';
if(scene!=='start'){ vm.runInContext(`newLife({}); document.getElementById('start').hidden=true; render.jump=true; render(); pump();`,ctx); for(let i=0;i<20;i++){ now+=50; call({t:'tick',now}); } }
if(scene==='age') vm.runInContext(`for(let i=0;i<14;i++){ ageUp(); } render(); `,ctx);
if(scene==='sheet') vm.runInContext(`UI.open(V.activities)`,ctx);
if(scene==='rel') vm.runInContext(`UI.open(V.relations)`,ctx);
if(scene==='modal') vm.runInContext(`MQ.length=0; modalOpen=false; document.getElementById('modalWrap').hidden=true; msg('Título','Texto do aviso')`,ctx);
for(let i=0;i<5;i++){ now+=50; call({t:'tick',now}); }
const o=JSON.parse(vm.runInContext('__nl_out("1")',ctx));
const out=[]; const S=x=>x&&typeof x==='object'?Object.entries(x).map(([k,v])=>k+'='+String(v).slice(0,40)).join(' '):'';
function pr(n,d){ if(typeof n==='string'){ const t=n.replace(/\s+/g,' ').trim(); if(t) out.push(' '.repeat(d)+'"'+t.slice(0,70)+'"'); return; }
  if(n[0]==='svg'){ out.push(' '.repeat(d)+'<svg '+n[2]+' nid='+n[1]+' '+n[4]+' '+S(n[5])+'>'); return; }
  out.push(' '.repeat(d)+'<'+n[0]+(n[6]?'#'+n[6]:'')+(n[4]?'.'+n[4].trim().replace(/\s+/g,'.'):'')+' '+n[2]+(n[1]?' nid='+n[1]:'')+(n[3]?' f='+n[3]:'')+(n[5]&&typeof n[5]==='object'?' {'+S(n[5])+'}':'')+'>');
  for(let i=7;i<n.length;i++) pr(n[i],d+1); }
pr(o.view,0); console.log(out.join('\n'));
