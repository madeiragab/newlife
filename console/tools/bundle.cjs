// Monta o JavaScript do console a partir das MESMAS listas do build.ps1 (CSS, body.html e src/*.js),
// para o console acompanhar sozinho cada versão nova do jogo. Saída: dom.js (navegador mínimo, roda primeiro)
// e game.js (o jogo inteiro, um script só). O Lua roda dom.js, manda o localStorage salvo e só então roda game.js.
// Uso: node console/tools/bundle.cjs <pasta-saida> [versao]
'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..','..'), src=path.join(root,'src');
function lists(){
  const b=fs.readFileSync(path.join(root,'build.ps1'),'utf8');
  const js=/\$js\s*=\s*\(@\(([^)]*)\)/.exec(b); if(!js) throw new Error('lista $js não encontrada no build.ps1');
  const css=/\$css\s*=\s*([^\r\n]*)/.exec(b); if(!css) throw new Error('lista $css não encontrada no build.ps1');
  const names=s=>[...s.matchAll(/'([^']+\.(?:js|css))'/g)].map(m=>m[1]);
  return {js:names(js[1]),css:names(css[1])};
}
function build(ver){
  const L=lists(); const rd=f=>fs.readFileSync(path.join(src,f),'utf8');
  const css=L.css.map(rd).join('\n'), body=rd('body.html');
  // dom.js (navegador mínimo) + larguras das fontes + layout.js (motor de CSS)
  const g=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const dom=g('game/dom.js')+'\nglobalThis.__NL_FM='+g('fonts/metrics.json').trim()+';\n'+g('game/layout.js');
  const parts=[
    `window.NL_VER=${JSON.stringify(String(ver))};window.NL_CONSOLE=1;`,
    `__nl_css(${JSON.stringify(css)});`,
    `document.body.innerHTML=${JSON.stringify(body)};`,
    fs.readFileSync(path.join(__dirname,'..','game','console.js'),'utf8'),
    L.js.map(rd).join('\n'),
    'startApp();'];
  return {dom,code:parts.join('\n'),files:L.js.length};
}
if(require.main===module){
  const out=process.argv[2]||path.join(root,'console','build');
  const ver=process.argv[3]||new Date().toISOString().replace(/\D/g,'').slice(2,12);
  const r=build(ver); fs.mkdirSync(out,{recursive:true}); fs.writeFileSync(path.join(out,'game.js'),r.code); fs.writeFileSync(path.join(out,'dom.js'),r.dom);
  console.log('game.js',r.code.length,'bytes,',r.files,'arquivos, versão',ver);
}
module.exports={build,lists};
