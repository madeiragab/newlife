// Desenha a lista de desenho do console (layout.js) num SVG e tira um print com o Edge, para comparar com o jogo no navegador.
// Uso: node console/tools/render.cjs <saida.png> ["código JS para rodar depois de abrir"] [--foco] [--rolar=N]
// Sem LÖVE: serve para acertar o layout rápido. O que o LÖVE pinta tem de bater com isto.
'use strict';
const vm=require('vm'),fs=require('fs'),path=require('path'),cp=require('child_process'),{build}=require('./bundle.cjs');
const args=process.argv.slice(2); const outPng=path.resolve(args[0]||'console-shot.png'); const code=args[1]&&!args[1].startsWith('--')?args[1]:'';
const showFoc=args.includes('--foco'); const scrollArg=(args.find(a=>a.startsWith('--rolar='))||'').slice(8);
const ctx=vm.createContext({}); let now=0; const ls={};
const B=build('2611071200'); vm.runInContext(B.dom,ctx,{filename:'dom.js'});
const call=m=>vm.runInContext(`__nl_in(${JSON.stringify(JSON.stringify(m))})`,ctx);
let view=null; const svgs={}; const errs=[];
function out(want){ const o=JSON.parse(vm.runInContext(`__nl_out(${want?'"1"':'""'})`,ctx)); for(const x of o.ops){ if(x.t==='ls') ls[x.k]=x.v; if(x.t==='log'&&x.l==='error') errs.push(x.m.slice(0,400)); } if(o.view){ view=o.view; Object.assign(svgs,o.svg); } return o; }
call({t:'init',ls:process.env.NL_LANG?{nlLang:process.env.NL_LANG}:{},now:0,lang:'pt-BR'});
vm.runInContext(B.code,ctx,{filename:'game.js'}); call({t:'ready',now:0}); out();
const sleep=()=>new Promise(r=>setImmediate(r));
const tick=async ms=>{ now+=ms; call({t:'tick',now}); await sleep(); out(); };
(async()=>{
for(let i=0;i<+(process.env.NL_TICKS||300);i++) await tick(50);
if(code){ call({t:'eval',code,now,id:1}); for(let i=0;i<60;i++) await tick(50); }
out(true); draw(); })();
function draw(){
if(errs.length) console.log('ERROS:',errs.slice(0,5).join('\n'));
console.log('layout',view.ms,'ms ·',view.d.length,'itens ·',view.f.length,'focáveis · camadas',view.L.join(','));
// ---- SVG ----
const F=p=>fs.readFileSync(path.join(__dirname,'..','fonts',p)).toString('base64');
const FONTS={n400:'Nunito-400',n600:'Nunito-600',n700:'Nunito-700',n800:'Nunito-800',f500:'Fredoka-500',f600:'Fredoka-600'};
let css=''; for(const k in FONTS) css+=`@font-face{font-family:${k};src:url(data:font/ttf;base64,${F(FONTS[k]+'.ttf')})}`; css+=`@font-face{font-family:emo;src:url(data:font/ttf;base64,${F('NotoEmoji-Regular.ttf')})}`;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const rgba=c=>c?`rgba(${Math.round(c[0]*255)},${Math.round(c[1]*255)},${Math.round(c[2]*255)},${c[3]})`:'none';
function rr(x,y,w,h,r){ if(!r) return `M${x},${y}h${w}v${h}h${-w}z`; const [a,b,c,d]=Array.isArray(r)?r:[r,r,r,r];
  return `M${x+a},${y}H${x+w-b}A${b},${b} 0 0 1 ${x+w},${y+b}V${y+h-c}A${c},${c} 0 0 1 ${x+w-c},${y+h}H${x+d}A${d},${d} 0 0 1 ${x},${y+h-d}V${y+a}A${a},${a} 0 0 1 ${x+a},${y}Z`; }
let defs='', body='', gid=0; const stack=[]; const scrolls={}; if(scrollArg) for(const p of scrollArg.split(',')){ const [id,v]=p.split(':'); scrolls[id]=+v; }
for(const it of view.d){ const k=it[0];
  if(k==='sc'||k==='c'){ const [x,y,w,h,r]=k==='sc'?[it[2],it[3],it[4],it[5],it[8]]:[it[1],it[2],it[3],it[4],it[5]]; const id='c'+(++gid); defs+=`<clipPath id="${id}"><path d="${rr(x,y,w,h,r)}"/></clipPath>`; const dy=k==='sc'?-(scrolls[it[1]]||0):0; body+=`<g clip-path="url(#${id})"><g transform="translate(0,${dy})">`; stack.push(k); continue; }
  if(k==='/sc'||k==='/c'){ body+='</g></g>'; stack.pop(); continue; }
  if(k==='fx'){ body+='<g>'; continue; } if(k==='/fx'){ body+='</g>'; continue; }
  if(k==='r'){ body+=`<path d="${rr(it[1],it[2],it[3],it[4],it[5])}" fill="${rgba(it[6])}"/>`; continue; }
  if(k==='g'){ const id='g'+(++gid); const st=it[10].map(([p,c])=>`<stop offset="${p}" stop-color="${rgba(c)}"/>`).join('');
    if(it[6]==='l'){ const a=(it[7]-90)*Math.PI/180; const dx=Math.cos(a)/2, dy=Math.sin(a)/2; defs+=`<linearGradient id="${id}" x1="${.5-dx}" y1="${.5-dy}" x2="${.5+dx}" y2="${.5+dy}">${st}</linearGradient>`; }
    else defs+=`<radialGradient id="${id}" cx="${it[8]}" cy="${it[9]}" r=".7">${st}</radialGradient>`;
    body+=`<path d="${rr(it[1],it[2],it[3],it[4],it[5])}" fill="url(#${id})"/>`; continue; }
  if(k==='b'){ const [x,y,w,h,r,bw,bc]=it.slice(1); if(bw.every(v=>v===bw[0])&&bc.every(c=>JSON.stringify(c)===JSON.stringify(bc[0]))){ const t=bw[0]; body+=`<path d="${rr(x+t/2,y+t/2,w-t,h-t,typeof r==='number'?Math.max(0,r-t/2):r)}" fill="none" stroke="${rgba(bc[0])}" stroke-width="${t}"/>`; }
    else { if(bw[0]) body+=`<rect x="${x}" y="${y}" width="${w}" height="${bw[0]}" fill="${rgba(bc[0])}"/>`; if(bw[2]) body+=`<rect x="${x}" y="${y+h-bw[2]}" width="${w}" height="${bw[2]}" fill="${rgba(bc[2])}"/>`; if(bw[3]) body+=`<rect x="${x}" y="${y}" width="${bw[3]}" height="${h}" fill="${rgba(bc[3])}"/>`; if(bw[1]) body+=`<rect x="${x+w-bw[1]}" y="${y}" width="${bw[1]}" height="${h}" fill="${rgba(bc[1])}"/>`; } continue; }
  if(k==='sh'){ const [x,y,w,h,r,ox,oy,bl,sp,c]=it.slice(1); const id='f'+(++gid); defs+=`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${bl/2}"/></filter>`; body+=`<path d="${rr(x+ox-sp,y+oy-sp,w+2*sp,h+2*sp,r)}" fill="${rgba(c)}" filter="url(#${id})"/>`; continue; }
  if(k==='t'){ const [x,y,w,fk,fs,c,s,fl]=it.slice(1); body+=`<text x="${x}" y="${y}" font-family="${fk},emo" font-size="${fs}" fill="${rgba(c)}" textLength="${w}" lengthAdjust="spacingAndGlyphs"${fl&4?' font-style="italic"':''}${fl&1?' text-decoration="underline"':''} xml:space="preserve">${esc(s)}</text>`; continue; }
  if(k==='s'){ const [x,y,w,h,id,fit,al]=it.slice(1); let s=svgs[id]; if(!s) continue; if(!/xmlns=/.test(s.slice(0,300))) s=s.replace(/<svg/,`<svg xmlns="http://www.w3.org/2000/svg"`); const par=fit===2?' preserveAspectRatio="xMidYMid slice"':fit===1?' preserveAspectRatio="none"':''; body+=`<image x="${x}" y="${y}" width="${w}" height="${h}"${par} opacity="${al==null?1:al}" href="data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}"/>`; continue; }
  if(k==='in'){ const [x,y,w,h,d,ph,fk,fs,c,lh]=it.slice(1); const txt=d.ty==='checkbox'||d.ty==='radio'?(d.ck?'✔':''):d.ty==='range'?'':(d.v||ph); body+=`<text x="${x+2}" y="${y+h/2+fs*0.35}" font-family="${fk},emo" font-size="${fs}" fill="${rgba(c)}" opacity="${d.v?1:.5}">${esc(txt)}</text>`; if(d.ty==='range'){ body+=`<rect x="${x}" y="${y+h/2-2}" width="${w}" height="4" rx="2" fill="#888"/><circle cx="${x+w*((d.val-d.min)/((d.max-d.min)||1))}" cy="${y+h/2}" r="7" fill="#6a5cff"/>`; } continue; }
}
if(showFoc) for(const f of view.f) body+=`<rect x="${f[1]}" y="${f[2]}" width="${f[3]}" height="${f[4]}" fill="none" stroke="${f[7]===view.L.length-1?'#f0f':'#0ff'}" stroke-width="1"/>`;
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><style>${css}</style><defs>${defs}</defs><rect width="640" height="480" fill="${rgba(view.bg)}"/>${body}</svg>`;
const tmp=path.join(require('os').tmpdir(),'nl-render-'+process.pid+'.svg'); fs.writeFileSync(tmp,svg);
const edge=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(f=>fs.existsSync(f));
cp.spawnSync(edge,['--headless=new','--disable-gpu','--hide-scrollbars','--user-data-dir='+path.join(require('os').tmpdir(),'nl-render-prof'),'--window-size=640,480','--screenshot='+outPng,'file:///'+tmp.replace(/\\/g,'/')],{stdio:'ignore'});
fs.unlinkSync(tmp); console.log('print:',outPng);
if(process.env.NL_DUMP) fs.writeFileSync(process.env.NL_DUMP,JSON.stringify(view));

}
