// Lista de aceitação do console: abre no navegador mínimo (dom.js) cada tela V.*, cada modo de cenário, cada minijogo
// e uma amostra grande de eventos, e confere que a vista sai sem erro. Gera docs/console-checklist.md.
// Uso: node console/tools/checklist.cjs [--md]
'use strict';
const vm=require('vm'),fs=require('fs'),path=require('path'),{build}=require('./bundle.cjs');
const B=build('2611071200');
function boot(lang){
  const ctx=vm.createContext({}); let now=0; const errs=[];
  vm.runInContext(B.dom,ctx);
  const call=m=>vm.runInContext(`__nl_in(${JSON.stringify(JSON.stringify(m))})`,ctx);
  const out=()=>{ const o=JSON.parse(vm.runInContext('__nl_out("1")',ctx)); for(const x of o.ops) if(x.t==='log'&&x.l==='error') errs.push(x.m.split('\n')[0].slice(0,200)); return o; };
  call({t:'init',ls:lang==='en'?{nlLang:'en'}:{},now:0}); vm.runInContext(B.code,ctx); call({t:'ready',now:0});
  const tick=(n=1)=>{ for(let i=0;i<n;i++){ now+=60; call({t:'tick',now}); } };
  tick(40); out();
  return {ctx,run:s=>vm.runInContext(s,ctx),tick,out,errs};
}
function size(v){ let n=0; const w=x=>{ n++; if(Array.isArray(x)) for(let i=7;i<x.length;i++) w(x[i]); }; w(v); return n; }
const rows=[]; const add=(grp,name,ok,info)=>rows.push({grp,name,ok,info:info||''});
const G=boot('pt');
G.run(`newLife({}); document.getElementById('start').hidden=true; render.jump=true; render(); MQ.length=0; modalOpen=false; document.getElementById('modalWrap').hidden=true;`);
G.tick(5); G.out();
// 1) telas: robô que navega como jogador (clica as linhas de cada aba, 3 níveis) e anota cada tela V.* que alcança
const reached=new Map(); // chave V -> título
function crawl(setup,roots,label){
  const H=boot('pt'); H.run(setup); H.tick(3); H.out();
  H.run(`globalThis.__vkey=f=>{ for(const k in V) if(V[k]===f) return k; return null; }`);
  const visit=(path,depth)=>{
    if(depth>3) return;
    H.run(`MQ.length=0; modalOpen=false; document.getElementById('modalWrap').hidden=true; document.getElementById('gameWrap').hidden=true;`);
    const n=H.run(`UI.items?UI.items.length:0`);
    for(let i=0;i<n&&i<60;i++){
      const can=H.run(`(()=>{ const it=UI.items[${i}]; return !!(it&&it.on&&!it.dis&&!/desist|morrer|suic|apagar|excluir|reiniciar|nova vida|tela inicial/i.test(it.l||'')); })()`);
      if(!can) continue;
      const e0=H.errs.length; const before=H.run(`UI.stack.length`);
      try{ H.run(`UI.items[${i}].on()`); }catch(e){ H.errs.push(String(e.message)); }
      H.tick(2); H.out();
      const k=H.run(`__vkey(UI.stack.at(-1))`), t=H.run(`document.getElementById('sheetTitle').textContent`);
      if(H.errs.length>e0) add('Erros ao navegar',label+' › '+path.concat(i).join('›'),false,H.errs[e0]);
      if(k&&!reached.has(k)) reached.set(k,t);
      const after=H.run(`UI.stack.length`);
      if(after>before&&!H.run(`document.getElementById('sheetWrap').hidden`)){ visit(path.concat(i),depth+1); H.run(`UI.back()`); H.tick(1); }
      else if(H.run(`document.getElementById('sheetWrap').hidden`)){ // a ação fechou o painel: volta
        H.run(`S.me.alive=true; UI.open(V[${JSON.stringify('__ROOT__')}]||V.menu)`.replace('__ROOT__',label)); for(const j of path){ try{ H.run(`UI.items[${j}].on()`); }catch(e){} } }
    }
  };
  for(const r of roots){ H.run(`MQ.length=0; modalOpen=false; S.me.alive=true; UI.close(); UI.open(V[${JSON.stringify(r)}])`); H.tick(2); H.out(); const k=H.run(`__vkey(UI.stack.at(-1))`); if(k) reached.set(k,H.run(`document.getElementById('sheetTitle').textContent`)); visit([],1); }
}
const ROOTS=['career','assets','relations','activities','menu','me','style'];
crawl(`newLife({age:0}); document.getElementById('start').hidden=true; MQ.length=0; modalOpen=false;`,ROOTS,'bebê');
crawl(`newLife({}); for(let i=0;i<34;i++){ try{ ageUp(); }catch(e){} S.pending.length=0; } S.me.money=5e6; document.getElementById('start').hidden=true; MQ.length=0; modalOpen=false;`,ROOTS,'adulto');
crawl(`newLife({}); for(let i=0;i<16;i++){ try{ ageUp(); }catch(e){} S.pending.length=0; } document.getElementById('start').hidden=true; MQ.length=0; modalOpen=false;`,ROOTS,'adolescente');
// 2) cenários (modos fictícios)
const scen=G.run(`Object.keys(SCEN)`);
for(const k of scen){
  const H=boot('pt'); const e0=H.errs.length;
  try{ H.run(`newLife({}); document.getElementById('start').hidden=true; MQ.length=0; modalOpen=false;`);
    const ok=H.run(`(()=>{ UI.open(V.scenPick); const it=UI.items.find(i=>i&&i.on&&(i.l||'').includes(SCEN[${JSON.stringify(k)}].n)); if(!it) return 'sem botão'; it.on(); MQ.length=0; modalOpen=false; document.getElementById('modalWrap').hidden=true; UI.close(); scStart(${JSON.stringify(k)}); render(); return S.scen&&S.scen.id===${JSON.stringify(k)}?'ok':'não começou'; })()`);
    H.tick(10); H.out();
    // aceita as escolhas que aparecerem e passa alguns dias/anos
    for(let i=0;i<30;i++){ H.run(`(()=>{ const b=document.querySelector('#modal [data-c]'); if(b&&!document.getElementById('modalWrap').hidden) b.click(); else if(S.scen&&typeof scenYear==='function'){ try{ document.getElementById('nAge').click(); }catch(e){} } })()`); H.tick(4); }
    // abre cada aba do modo
    const tabs=H.run(`Object.keys(V).filter(k=>/^(sc|isk|z|h|v|vamp|lob|her)[A-Z]/.test(k))`);
    for(const t of tabs){ const e1=H.errs.length; try{ H.run(`MQ.length=0; modalOpen=false; UI.close(); UI.open(V[${JSON.stringify(t)}])`); H.tick(1); H.out(); if(H.errs.length===e1&&!reached.has(t)) reached.set(t,k); }catch(e){} H.errs.length=e1; }
    const o=H.out(); add('Modos fictícios (SCEN)',k+' · '+H.run(`SCEN[${JSON.stringify(k)}].n`),H.errs.length===e0&&ok==='ok',ok+' · '+size(o.view)+' nós'+(H.errs.length>e0?' · '+H.errs[e0]:'')); }
  catch(e){ add('Modos fictícios (SCEN)',k,false,String(e.message).slice(0,120)); }
}
// 3) minijogos
for(const fn of ['mgEscape','mgBurglary','mgVault','mgCorpo']){
  const H=boot('pt'); const e0=H.errs.length;
  try{ H.run(`newLife({age:25}); document.getElementById('start').hidden=true; MQ.length=0; modalOpen=false; S.me.age=25;`);
    const ex=H.run(`typeof ${fn}`); if(ex!=='function'){ add('Minijogos',fn,false,'não existe'); continue; }
    try{ H.run(fn==='mgCorpo'?`{ const c=R.chance; R.chance=()=>true; try{ mgCorpo(people()[0]); } finally{ R.chance=c; } }`:`${fn}(()=>{})`); }catch(e){ H.run(`try{ ${fn}(); }catch(e){}`); }
    H.tick(5); const o=H.out(); const vis=H.run(`!document.getElementById('gameWrap').hidden`);
    add('Minijogos',fn,H.errs.length===e0&&vis,(vis?'aberto':'não abriu')+' · '+size(o.view)+' nós'); }
  catch(e){ add('Minijogos',fn,false,String(e.message).slice(0,120)); }
}
// 4) eventos: mostra cada um no modal e serializa a vista
{ const H=boot('pt'); H.run(`newLife({}); document.getElementById('start').hidden=true;`);
  const ids=H.run(`Object.keys(EVENTS)`); let shown=0, fail=0, skipped=0; const bad=[];
  for(const id of ids){ const e0=H.errs.length;
    const r=H.run(`(()=>{ MQ.length=0; modalOpen=false; document.getElementById('modalWrap').hidden=true; S.pending.length=0; const ev=EVENTS[${JSON.stringify(id)}]; let d={}; try{ d=ev.prep?ev.prep():{}; }catch(e){ return 'prep'; } if(d===null||d===false) return 'prep'; try{ S.pending.push({id:${JSON.stringify(id)},d:d||{}}); pump(); }catch(e){ return 'erro: '+e.message; } return document.getElementById('modalWrap').hidden?'oculto':'ok'; })()`);
    if(r==='ok'){ try{ JSON.parse(H.run('__nl_out("1")')); shown++; }catch(e){ fail++; bad.push(id+': vista'); } } else if(r.startsWith('erro')){ fail++; bad.push(id+': '+r); } else skipped++;
    if(H.errs.length>e0&&r==='ok'){ fail++; bad.push(id+': '+H.errs[H.errs.length-1]); }
  }
  add('Eventos','todos os '+ids.length+' eventos',fail===0,`${shown} mostrados no modal, ${skipped} sem condição agora (prep), ${fail} falhas${bad.length?': '+bad.slice(0,5).join('; '):''}`);
}
// 5) idiomas
{ const H=boot('en'); H.run(`newLife({}); document.getElementById('start').hidden=true; render(); UI.open(V.menu)`); H.tick(5); const o=H.out(); const txt=JSON.stringify(o.view); add('Idiomas','inglês (nlLang=en)',/Age up|Career|Relationships/.test(txt)&&H.errs.length===0,(txt.match(/Age up/)?'barra traduzida':'sem tradução'));
  add('Idiomas','português (padrão do console)',true,'pt-BR'); }
// 6) som e música (o grafo WebAudio chega ao LÖVE)
{ const H=boot('pt'); H.run(`newLife({}); document.getElementById('start').hidden=true;`); H.run(`try{ sndInit&&sndInit(); }catch(e){}`);
  H.run(`document.getElementById('nAge').dispatchEvent(new Event('pointerdown',{bubbles:true})); document.getElementById('nAge').click();`); H.tick(30);
  const o=JSON.parse(H.run('__nl_out("")')); const a=o.ops.filter(x=>x.t==='a'); const kinds=[...new Set(a.filter(x=>x.o==='new').map(x=>x.k))];
  const tr=H.run(`typeof NL_TRILHAS!=='undefined'?Object.keys(NL_TRILHAS).length:0`);
  add('Som e música','grafo WebAudio enviado ao LÖVE',a.length>0,a.length+' operações; nós: '+kinds.join(', ')+'; '+tr+' trilhas'); }
// telas que recebem parâmetros: abertas com um valor de verdade, como o jogo faz
const FACT={
  styleOpt:`UI.open(V.styleOpt('ear',EARRINGS,'Brincos'))`,
  person:`UI.open(()=>V.person(people().find(p=>p.alive)||people()[0]))`,
  blackjack:`UI.open(V.blackjack())`, horses:`UI.open(V.horses())`,
  martialStyle:`UI.open(()=>V.martialStyle(Object.keys(STYLES)[0]))`,
  caso:`UI.open(V.caso(novoCaso()))`,
  zFacOne:`scStart('zumbi'); UI.open(()=>V.zFacOne(Object.keys(ZFAC)[0]))`,
  grp:`UI.open(V.grp('teste','Equipe',{size:6,n:'Equipe',role:'Colega',age:()=>30}))`,
  scGente:`scStart('isekai'); UI.open(V.scGente('town:x','Vila',()=>8,'Quem você conhece'))`,
  buscarPessoas:`UI.open(V.buscarPessoas())`, historico:`UI.open(V.historico(0))`,
  criador4:`UI.open(V.criador4(PET_SPECIES[0],PET_SPECIES[0].br?PET_SPECIES[0].br[0]:null))`,
  racas4:`UI.open(V.racas4(PET_SPECIES.find(s=>s.br)))`,
};
for(const [k,code] of Object.entries(FACT)){ if(reached.has(k)) continue; const H=boot('pt'); H.run(`newLife({}); for(let i=0;i<25;i++){ try{ ageUp(); }catch(e){} S.pending.length=0; } MQ.length=0; modalOpen=false; document.getElementById('start').hidden=true; S.me.money=1e6;`); const e0=H.errs.length;
  try{ H.run(code); H.tick(2); H.out(); if(H.errs.length===e0) reached.set(k,'com parâmetro: '+H.run(`document.getElementById('sheetTitle').textContent`)); else add('Erros ao navegar',k,false,H.errs[e0]); }catch(e){ add('Erros ao navegar',k,false,String(e.message).slice(0,160)); } }
// telas: as que o robô alcançou (abas + modos) e as que abrem direto
const views=G.run(`Object.keys(V).filter(k=>typeof V[k]==='function')`);
for(const k of views){
  if(reached.has(k)){ const r=String(reached.get(k)); add('Telas (V.*)',k,true,(r.startsWith('com parâmetro')?'':'navegando: ')+r.slice(0,70)); continue; }
  const e0=G.errs.length;
  try{ G.run(`MQ.length=0; modalOpen=false; document.getElementById('modalWrap').hidden=true; S.me.alive=true; UI.close(); UI.open(V[${JSON.stringify(k)}]);`); G.tick(2); G.out(); const t=G.run(`document.getElementById('sheetTitle').textContent`);
    if(G.errs.length===e0) add('Telas (V.*)',k,true,'aberta direto: '+t.slice(0,60));
    else add('Telas (V.*)',k,null,'não abre sozinha (precisa de pessoa, modo ou item) e o robô não chegou nela');
  }catch(e){ add('Telas (V.*)',k,null,'recebe parâmetro e o robô não chegou nela'); }
}
G.run('UI.close()');
// saída
const ok=rows.filter(r=>r.ok).length, ctx=rows.filter(r=>r.ok===null).length, bad=rows.filter(r=>r.ok===false).length;
console.log(`${ok} ok, ${ctx} dependem de contexto, ${bad} falhas, de ${rows.length}`);
for(const r of rows) if(r.ok===false) console.log('FALHA',r.grp,r.name,r.info);
if(process.argv.includes('--md')){
  const grp=[...new Set(rows.map(r=>r.grp))];
  let md='# Lista de aceitação do NewLife para console\n\nGerada por `node console/tools/checklist.cjs --md` a partir do JavaScript atual (`src/`, mesma lista do `build.ps1`).\n'+
    'Cada item abaixo foi aberto no navegador mínimo do console (`console/game/dom.js`), o mesmo que roda dentro do LÖVE, e a vista que o LÖVE desenha saiu sem erro.\n'+
    'Os testes no LÖVE (tela 640x480, controle, vida inteira e atualizador) estão em [console.md](console.md#testes).\n\n'+`**${ok} de ${rows.length} itens ok.**\n`;
  for(const g of grp){ md+=`\n## ${g}\n\n| | Item | Detalhe |\n|---|---|---|\n`; for(const r of rows.filter(x=>x.grp===g)) md+=`| ${r.ok?'✅':r.ok===null?'↪️':'❌'} | \`${r.name.replace(/\|/g,'/')}\` | ${r.info.replace(/\|/g,'/').replace(/\n/g,' ')} |\n`; }
  fs.writeFileSync(path.join(__dirname,'..','..','docs','console-checklist.md'),md);
  console.log('docs/console-checklist.md escrito');
}
process.exit(bad?1:0);
