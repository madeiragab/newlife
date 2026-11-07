// depuração: node console/tools/dbg.cjs "código" (roda depois de abrir o jogo; o resultado da última expressão sai em JSON)
const vm=require('vm'),{build}=require('./bundle.cjs');const B=build('1');const ctx=vm.createContext({});vm.runInContext(B.dom,ctx);
const call=m=>vm.runInContext(`__nl_in(${JSON.stringify(JSON.stringify(m))})`,ctx); let now=0;
call({t:'init',ls:{},now:0});vm.runInContext(B.code,ctx);call({t:'ready',now:0});
(async()=>{ for(let i=0;i<+(process.env.NL_TICKS||100);i++){ now+=50; call({t:'tick',now}); await new Promise(r=>setImmediate(r)); vm.runInContext('__nl_out("")',ctx); }
  const code=process.argv.slice(2); for(const c of code.slice(0,-1)){ vm.runInContext(c,ctx); for(let i=0;i<20;i++){ now+=50; call({t:'tick',now}); await new Promise(r=>setImmediate(r)); vm.runInContext('__nl_out("")',ctx); } }
  console.log(JSON.stringify(vm.runInContext(code[code.length-1],ctx),null,1).slice(0,4000)); })();
