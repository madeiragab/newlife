// Peças de arte independentes do NewLife. As coordenadas de cada molde usam um corpo de 400 unidades.
const NL_OPCOES_ROSTO={
  olhar:['Natural','Redondo','Amendoado','Estreito'],
  sobrancelha:['Natural','Fina','Cheia','Arqueada'],
  nariz:['Natural','Fino','Largo','Curto'],
  boca:['Natural','Pequena','Larga','Lábios cheios'],
  pinta:['Sem pintas','Bochecha esquerda','Bochecha direita','Acima do lábio','Duas pintas']
};
(function(){
  const original=window.corpoSVG;
  const alias={'tranças':'trancas',afro:'blackPower',rabo:'raboAlto'};
  const catPorItem=new Map();
  const safe=(s,f)=>/^#[0-9a-f]{6}$/i.test(s)?s:f;
  let count=0;
  window.corpoSVG=function(c={}){
    if(c.criatura==='lobisomem'&&(c.forma==='lobo'||c.transformado)){
      const roupa={...c.roupa},acess=[];
      for(const raw of c.acess||[]){const item=typeof raw==='string'?{k:raw}:raw;
        if(['gravata','borboleta','lenco','cinto','cintoFerramentas','suspensorio','dragonas','luvas','capa'].includes(item.k))roupa[item.k]=['gravata','capa'].includes(item.k)?{cor:item.cor}:item.cor||true;
        else acess.push(item.k.startsWith('otica_')?{k:'oculosSol',cor:item.cor}:item);
      }return original({...c,roupa,acess});
    }
    const age=c.idade??27, sx=c.sexo==='F'?'F':'M';
    const tipo=['magro','medio','gordo','musculoso'].includes(c.tipo)?c.tipo:'medio';
    const fase=age<3?'bebe':age<13?'crianca':age<18?'teen':age>=60?'idoso':'adulto';
    const key=sx+'-'+(fase==='bebe'||fase==='crianca'?fase:fase==='adulto'?tipo:fase+'-'+tipo);
    const d=NL_RIG[key], cx=d.cx, n=d.neck, s=d.skull, eyeY=(d.eyes[0][1]+d.eyes[1][1])/2;
    if(!catPorItem.size)for(const e of ACESSORIOS)catPorItem.set(e.item.k,e.cat);
    const uid='nl'+(++count)+'_', defs=[], layers=[], filtros=new Map();
    const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
    function tint(color){
      if(!color)return '';
      color=safe(color,'#716457'); if(filtros.has(color))return filtros.get(color);
      const id=uid+'t'+filtros.size;
      const transfer=rgb(color).map((v,i)=>'<feFunc'+['R','G','B'][i]+' type="table" tableValues="'+[.018+v*.015,.055+v*.15,v*.53,v,Math.min(1,v+(1-v)*.49)].map(x=>x.toFixed(3)).join(' ')+'"/>').join('');
      defs.push('<filter id="'+id+'" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".299 .587 .114 0 0 .299 .587 .114 0 0 .299 .587 .114 0 0 0 0 0 1 0"/><feComponentTransfer>'+transfer+'</feComponentTransfer></filter>');
      const val=' filter="url(#'+id+')"';filtros.set(color,val);return val;
    }
    const ids=new Map();
    function sprite(group,name,x,y,w,h,color){
      const data=NL_ARTE_CORPOS[group]?.[name];if(!data||!(w>0&&h>0))return '';
      const token=group+'/'+name;
      if(!ids.has(token)){
        const id=uid+'i'+ids.size;ids.set(token,id);
        defs.push('<image id="'+id+'" width="1" height="1" preserveAspectRatio="none" href="data:image/webp;base64,'+data+'"/>');
      }
      return '<use href="#'+ids.get(token)+'" transform="translate('+x+' '+y+') scale('+w+' '+h+')"'+tint(color)+'/>';
    }
    let topoVisual=0;
    function elem(g,name,x,y,w,h,col){topoVisual=Math.min(topoVisual,y);layers.push(sprite(g,name,x,y,w,h,col));}
    const box=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/>';
    function clip(mark,shape){const id=uid+'c'+defs.length;defs.push('<clipPath id="'+id+'">'+shape+'</clipPath>');return '<g clip-path="url(#'+id+')">'+mark+'</g>';}
    const circ=(x,y,r,color,op=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" opacity="'+op+'"/>';
    const pele=safe(c.pele,'#eab591'), ink=c.criatura==='vampiro'?mixHex(pele,'#e9e6ec',.5):pele, dress={...c.roupa}, accessories=(c.acess||[]).map(a=>typeof a==='string'?{k:a}:a).filter(Boolean);
    // "listras" não tem molde próprio: é a camiseta com estampa listrada (sem isso a peça sumia e o corpo ficava nu)
    for(const slot of ['sob','top','sobre']){const p=dress[slot];if(p&&typeof p==='object'&&p.tipo==='listras')dress[slot]={...p,tipo:'camiseta',padrao:p.padrao||'listras',cor2:p.cor2||(p.cor&&/^#f/i.test(p.cor)?'#2b4c7e':'#f6f1e7')};else if(p==='listras')dress[slot]={tipo:'camiseta',padrao:'listras',cor2:'#f6f1e7'};}
    const incorporados=new Set(['gravata','borboleta','cinto','suspensorio','lenco','dragonas','cintoFerramentas']);
    for(const item of accessories)if(incorporados.has(item.k)){
      dress[item.k]=item.k==='gravata'?{cor:item.cor||'#833f51'}:item.cor||({borboleta:'#2c2830',cinto:'#584538',lenco:'#a54f46',suspensorio:'#684739',dragonas:'#c7a155'}[item.k]||true);
    }
    const hairCol=safe(c.corCabelo,'#4a3025');
    const hairTint=age>45&&!c.tinta?mixHex(hairCol,'#c6bfb6',Math.max(0,Math.min(.86,(age-45+(c.grisalho||0))/57))):hairCol;
    const wear=(p)=>typeof p==='string'?{tipo:p}:p;
    const full=(g,col)=>sprite(g,key,0,0,d.w,400,col);
    const ratio=k=>{const z=NL_ENCAIXES.tamanhos[k];return z?z[1]/z[0]:1;};
    function acc(a){
      const k=a.k; if(incorporados.has(k))return; if(k==='medalhas'||k==='faixaPresidencial'){detail(k,a.cor);return;}

      let x=cx,y=0,w=s,h,col=a.cor,cat=catPorItem.get(k);
      if(k.startsWith('otica_')){
        const modelo=GLASSES.find(o=>o.id===k.slice(6)), escala=(d.eyes[1][0]-d.eyes[0][0])/19;
        if(modelo)layers.push('<g transform="translate('+((d.eyes[1][0]+d.eyes[0][0])/2)+' '+eyeY+') scale('+escala+') translate(-50 -52.5)">'+modelo.d()+'</g>');return;
      }
      if(k==='capaceteAstronauta'){w=s*1.42;h=n*1.42;y=-n*.20;}
      else if(cat==='chapéu'){w=s*(/cowboy|Praia|Palha|Astronauta/.test(k)?1.45:1.15);h=Math.min(w*ratio(k),n*.83);y=n*.29-h;col=col||c.corChapeu;}
      else if(cat==='óculos'){w=Math.min(s*1.03,(d.eyes[1][0]-d.eyes[0][0])*1.98);h=w*ratio(k);x=(d.eyes[0][0]+d.eyes[1][0])/2;y=eyeY-h*.52;}
      else if(cat==='cabelo'){const band=/tiara|faixa|bandana|coroa|oculos/.test(k);w=s*(band?1.04:.27);h=Math.min(w*ratio(k),n*.51);y=n*.27-h*.85;if(!band)x+=s*.38;}
      else if(cat==='orelha'){w=s*({brinco:.062,brincoPerola:.073,argola:.13,argolaGrande:.20}[k]||.11);h=Math.min(n*.20,w*ratio(k));y=eyeY+n*.16;for(const side of [-1,1])elem('acessorio',k,cx+side*s*.49-w/2,y,w,h,col);return;}
      else if(cat==='pescoço'){w=s*(/cachecol|esteto/.test(k)?.91:.58);h=Math.min(w*ratio(k),n*(/esteto|cracha|apito/.test(k)?.82:.54));y=n*.98;col=col||(k==='cachecol'?c.corCachecol:null);}
      else if(cat==='rosto'){w=s*(k==='mascara'?.75:.074);h=w*ratio(k);y=(k==='piercingSobrancelha'?d.faceY[0]:k==='piercingLabio'?d.faceY[2]:d.faceY[1])-h*.4;if(k==='piercingSobrancelha')x+=s*.27;if(k==='piercingNariz')x+=s*.055;}
      else if(k==='fones'||k==='headset'){w=s*1.16;h=n*.74;y=-n*.02;}
      else if(k==='capa'||k==='veu'||k==='capuz'){w=k==='capuz'?s*1.25:d.seat*3.1;h=k==='capuz'?n*1.17:(400-n)*.87;y=k==='capa'?n*.99:-n*.12;}
      else if(k==='mochila'){w=d.seat*1.62;h=Math.min(d.hip-d.shoulder,w*ratio(k));x-=d.bust*.99;y=d.shoulder+6;col=col||c.corMochila;}
      else if(k==='luvas'){
        const bb=d.maoBox, hands=bb?[bb[0]+s*.108,bb[0]+bb[2]-s*.108]:[cx-d.wristX,cx+d.wristX];
        h=bb?bb[3]+4:s*.29;w=Math.min(h/ratio(k),s*.30);y=bb?bb[1]-3:d.wristY;
        const left=sprite('acessorio',k,hands[0]-w/2,y,w,h,col);
        layers.push(left,'<g transform="translate('+(hands[0]+hands[1])+' 0) scale(-1 1)">'+left+'</g>');return;
      }
      else if(cat==='mão'){w=s*(k==='relogio'?.16:.21);h=k==='relogio'?w*.95:w*.65;y=d.wristY-h*.39;x+=d.wristX;}
      else {
        const pegada={bengala:[.27,.55,.08],vassoura:[.43,.49,.48],guardaChuva:[.26,.49,.11],bolsa:[.74,.48,.11],maleta:[.87,.50,.12],sacola:[.59,.50,.10],celular:[.18,.49,.67],microfone:[.17,.50,.73],chave:[.19,.48,.66],copoCafe:[.25,.50,.62],buque:[.47,.50,.82],livro:[.37,.37,.65],prancheta:[.42,.22,.52]};
        const [largura,px,py]=pegada[k]||[.40,.50,.50];w=s*largura;h=Math.min(w*ratio(k),400-d.wristY+8);
        const hand=d.maoBox,gripX=hand?hand[0]+hand[2]-s*.09:cx+d.wristX,gripY=hand?hand[1]+hand[3]*.54:d.wristY+6;
        x=gripX+w*(.5-px);y=gripY-h*py;
      }
      elem('acessorio',k,x-w/2,y,w,h,col);
    }
    function stamp(p,shape,x,y,w,h){
      if((!p.padrao||p.padrao==='liso')&&!p.estampa)return;
      const m=uid+'m'+defs.length;
      defs.push('<mask id="'+m+'" maskUnits="userSpaceOnUse" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" style="mask-type:alpha">'+shape+'</mask>');
      let print='';
      if(p.padrao&&p.padrao!=='liso'){
        const col=safe(p.cor2,'#f2e4c8'), pat=uid+'p'+defs.length, step=/Finas|jeans|trico/.test(p.padrao)?5:10;
        const line=(x1,y1,x2,y2)=>'<path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" stroke="'+col+'" stroke-width="1.6"/>';
        let tile=/xadrez|quadriculado/.test(p.padrao)?line(0,2,step,2)+line(2,0,2,step):p.padrao==='listrasV'?line(2,0,2,step):/lis|risca/.test(p.padrao)?line(0,2,step,2):/jeans|trico|espinha/.test(p.padrao)?line(0,step,step,0):/flor|tropic/.test(p.padrao)?[0,1,2,3,4].map(i=>circ(5+2*Math.cos(i*1.26),5+2*Math.sin(i*1.26),1.5,col)).join(''):p.padrao==='camuflado'?'<path d="M0 2Q5 -1 8 3T3 8L0 6Z" fill="'+col+'"/>':circ(3,4,1.8,col);
        defs.push('<pattern id="'+pat+'" patternUnits="userSpaceOnUse" width="'+step+'" height="'+step+'">'+tile+'</pattern>');
        print+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="url(#'+pat+')" opacity="'+(p.padrao==='jeans'?.13:.42)+'"/>';
      }
      if(p.estampa){const label={coracao:'♥',estrela:'★',raio:'ϟ',caveira:'☠',logo:'◆',circulo:'●',numero:String(p.numero||10),faixa:'━'}[p.estampa]||'◆';print+='<text x="'+cx+'" y="'+(d.chest+4)+'" text-anchor="middle" font-family="sans-serif" font-size="'+s*.21+'" font-weight="bold" fill="'+safe(p.corEstampa,'#fbefe0')+'">'+label+'</text>';}
      layers.push('<g mask="url(#'+m+')">'+print+'</g>');
    }
    function garment(k,p,x,y,w,h,customEnd){
      const fitName=customEnd!=null&&NL_AJUSTES[key]?.['vest-'+k]?'vest-'+k:k; const fit=NL_AJUSTES[key]?.[fitName];let group='roupa',name=k;
      if(fit){const end=customEnd??(k.startsWith('saia')?y+h:null);[x,y,w,h]=fit;if(end!=null)h=end-y;group='ajuste';name=key+'-'+fitName;}
      const mark=sprite(group,name,x,y,w,h,safe(p.cor,window.PECA[k]?.cor||'#b1a492'));layers.push(mark);stamp(p,mark,x,y,w,h);
    }
    function shirt(raw,endOverride){
      const p=wear(raw);if(!p)return;const k=p.tipo||'camiseta', spec=window.PECA[k]||{};
      const noSleeve=spec.manga==='nenhuma',long=spec.manga==='longa', w=noSleeve?Math.max(d.bust,d.belt)*2.24:Math.max(d.armTop*2.63,(long?d.wristX*1.92:d.belt*2.65));
      let y=k==='tomara'?d.chest-10:n+(.035*(400-n));
      let bottom=endOverride||({top:d.chest+14,cropped:d.waist-7,cintura:d.waist+11,joelho:d.crotch+52,tornozelo:373,macacao:386,longo:d.hip+18}[spec.comp]||d.hip+6);
      garment(k,p,cx-w/2,y,w,bottom-y,endOverride);
    }
    function skirt(p){const form={reta:'Reta',lapis:'Lapis',gode:'Gode',rodada:'Rodada',plissada:'Plissada',sereia:'Sereia'};
      const k='saia'+(form[p.forma]||'Reta'), w=d.seat*(/Rodada|Gode|Plissada|Sereia/.test(k)?3.02:2.36);
      const end=d.waist+(400-d.waist)*Math.min(.98,Math.max(.31,((p.comp||5.1)-3.1)/4.4));
      garment(k,p,cx-w/2,d.waist-4,w,end-d.waist+4);
    }
    const shoe=wear(dress.sapato), shoeType=shoe&&(shoe.tipo||'tenis'), bottom=wear(dress.baixo), gown=dress.vestido;
    const shoeFit=NL_AJUSTES[key][shoeType], instepFit=NL_AJUSTES[key]['pe-'+shoeType];
    const ankle=shoeFit?shoeFit[1]+Math.max(3,shoeFit[3]*.16):400;
    accessories.filter(a=>['capa','veu','mochila'].includes(a.k)).forEach(acc);
    if(dress.capa)acc({k:'capa',cor:dress.capa.cor});
    const hides=[], arms=[];
    const sleeveKeys=[dress.sob?.tipo,dress.top?.tipo,dress.sobre?.tipo,dress.colete?.tipo];
    if(gown)sleeveKeys.push(({longa:'vest-longa',curta:'vest-curta',curtinha:'vest-blusa'})[gown.alca]);
    for(const k of sleeveKeys){const limite=d.fimManga[k];if(!limite)continue;
      const end=Math.max(d.shoulder,limite-Math.max(9,(400-n)*.038));
      // Preserve visible skin in the collar and the gap between an open jacket's lapels.
      for(const side of [-1,1]){
        const edge=cx+side*(d.w+20), collar=cx+side*s*.245, inner=cx+side*d.bust*.80;
        arms.push('<path fill="black" d="M'+edge+' '+(n+4)+' L'+collar+' '+(n+4)+' L'+inner+' '+Math.min(d.chest,end)+' L'+inner+' '+end+' L'+edge+' '+end+' Z"/>');
      }
    }
    // Onde a roupa cobre, o corpo some para a pele não aparecer pelas bordas. Para nunca abrir um buraco
    // quando o molde tem uma falha (quadril do macacão, entre as pernas), o mesmo trecho ganha um forro na cor da peça.
    const forros=[];
    function hideInterval(start,end,cor){if(end>start){hides.push(box(-40,start,d.w+80,end-start));forros.push([start,end,mixHex(safe(cor,'#8a8378'),'#1d1a20',.18)]);}}
    if(gown){
      const hem=d.waist+(400-d.waist)*Math.min(.98,Math.max(.31,((gown.comp||5.1)-3.1)/4.4));
      hideInterval(d.chest+7,hem-4,gown.cor);
    }
    for(const raw of [dress.sob,dress.top,dress.colete,dress.sobre]){
      if(!raw)continue; const top=wear(raw),k=top.tipo||'colete', b=NL_AJUSTES[key][k];
      if(!b)continue;
      // As aberturas intencionais preservam a pele ou a blusa usada por baixo.
      if(window.PECA[k]?.aberto&&!dress.sob)continue;
      hideInterval(d.chest+8,b[1]+b[3]-5,top.cor);
    }
    if(bottom){const k=bottom.tipo;const b=NL_AJUSTES[key][k];
      const end=k==='saia'?d.waist+(400-d.waist)*Math.min(.98,Math.max(.31,((bottom.comp||5.1)-3.1)/4.4)):b?b[1]+b[3]:d.crotch;
      hideInterval(d.waist+3,end-4,bottom.cor);
    }
    let body=full('pele',ink);
    if(hides.length||arms.length){
      const id=uid+'interior', segments=id+'Faixas';
      defs.push('<clipPath id="'+segments+'">'+hides.join('')+'</clipPath><mask maskUnits="userSpaceOnUse" x="-40" y="-2" width="'+(d.w+80)+'" height="404" id="'+id+'"><rect x="-40" y="-2" width="'+(d.w+80)+'" height="404" fill="white"/><path d="'+d.interior+'" fill="black" clip-path="url(#'+segments+')"/>'+arms.join('')+'</mask>');
      body='<g mask="url(#'+id+')">'+body+'</g>';
    }
    const fitAnkle=mark=>shoeFit?clip(mark,'<path d="'+d.tornozelos[shoeType]+'"/>'):mark;
    layers.push(fitAnkle(body));
    for(const [a,b,cor] of forros)layers.push(fitAnkle(clip(clip(full('pele',cor),'<path d="'+d.interior+'"/>'),box(-40,a,d.w+80,b-a))));
    if(!dress.top&&!dress.sob&&!gown&&!dress.sobre)layers.push(clip(full('forro',fase==='bebe'?'#97bbae':'#e4d8c6'),box(0,0,d.w,bottom?d.waist:400)));
    if(!bottom&&!gown&&dress.intima!==false&&!['macacao','trajeEspacial','manto','toga'].includes(dress.top?.tipo)&&(dress.top||dress.sob))layers.push(clip(full('forro','#76868b'),box(0,d.waist,d.w,400-d.waist)));
    if(dress.meiaCalca)layers.push(fitAnkle(clip('<g opacity=".53">'+full('pele',safe(dress.meiaCalca,'#302a32'))+'</g>',box(0,d.crotch+14,d.w,ankle-d.crotch-14))));
    if(shoe?.meia){const start=shoe.meiaAlta?342:371;if(ankle>start)layers.push(fitAnkle(clip(full('pele',safe(shoe.meia,'#efebdb')),box(0,start,d.w,ankle-start))));}
    function footwear(){
      if(!shoeFit)return;
      elem('ajuste',key+'-'+shoeType,...shoeFit,shoe.cor);
      if(instepFit){
        const color=shoe.meia?safe(shoe.meia,'#efebdb'):dress.meiaCalca?mixHex(ink,safe(dress.meiaCalca,'#302a32'),.53):ink;
        elem('ajuste',key+'-pe-'+shoeType,...instepFit,color);
      }
    }
    const overLeggings=bottom?.tipo==='legging'&&['bota','botaCano','galocha','botaNeve','coturno'].includes(shoeType);
    if(!overLeggings)footwear();
    if(bottom){if(bottom.tipo==='saia')skirt(bottom);else{
      const w=d.seat*2.40,y=d.waist-4,end={shortinho:d.crotch+3,short:d.crotch+13,bermuda:d.crotch+44,capri:335}[bottom.tipo]||387;
      garment(bottom.tipo||'calca',bottom,cx-w/2,y,w,end-y);
    }}
    if(overLeggings)footwear();
    if(gown){skirt(gown);shirt(Object.assign({},gown,{tipo:({tomara:'tomara',alcinha:'alcinha',regata:'regata',curtinha:'blusa',longa:'longa',curta:'curta'}[gown.alca]||'blusa')}),d.waist+8);}
    shirt(dress.sob);shirt(dress.top);if(dress.colete)shirt(Object.assign({tipo:'colete'},dress.colete));shirt(dress.sobre);
    const path=(line,fill,stroke='none',width=1)=>'<path d="'+line+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linejoin="round"/>';
    function detail(k,col){const fit=NL_AJUSTES[key][k];if(fit)elem('ajuste',key+'-'+k,...fit,col);}
    if(dress.jardineira)detail('jardineira',bottom?.cor);
    if(dress.suspensorio)detail('suspensorio',dress.suspensorio);
    if(dress.avental){const av=typeof dress.avental==='string'?{cor:dress.avental}:dress.avental;const k=av.curto?'aventalCurto':'avental';garment(k,av,...NL_AJUSTES[key][k]);}
    if(dress.dragonas)detail('dragonas',dress.dragonas);
    if(dress.top?.distintivo)layers.push(circ(cx+d.bust*.48,d.chest-6,3.4,'#d5ae5c'));
    if(dress.cinto){const w=d.belt*2;layers.push('<rect x="'+(cx-w/2)+'" y="'+d.waist+'" width="'+w+'" height="5" rx="2" fill="'+safe(dress.cinto,'#594639')+'"/><rect x="'+(cx-3)+'" y="'+d.waist+'" width="6" height="5" rx="1" fill="#c9a365"/>');}
    if(dress.lenco) layers.push(path('M'+(cx-s*.21)+' '+(n+5)+'q'+(s*.23)+' 9 '+(s*.42)+' 0l-'+s*.16+' 20Z',safe(dress.lenco,'#b15a51')));
    if(dress.cintoFerramentas)detail('cintoFerramentas',typeof dress.cinto==='string'?dress.cinto:null);
    const mochila=accessories.find(a=>a.k==='mochila');
    if(mochila){for(const side of [-1,1]){
      const x=cx+side*d.armTop*.68,y=d.shoulder-2;
      const linha='M'+x+' '+y+' Q'+(x+side*d.bust*.24)+' '+d.chest+' '+(cx+side*d.bust*.88)+' '+(d.chest+12);
      layers.push(path(linha,'none','#4d4437',4.2),path(linha,'none',safe(mochila.cor,'#897658'),2.5));
    }}
    if(d.maoBox)elem('maos',key,...d.maoBox,ink);
    if(dress.luvas)acc({k:'luvas',cor:dress.luvas.cor||dress.luvas});
    if(dress.gravata){const col=safe(dress.gravata.cor,'#824050');layers.push('<path d="M'+(cx-4)+' '+(n+15)+'l8 0 -2 7 4 30 -6 6 -5 -6 3 -30Z" fill="'+col+'"/>');}
    if(dress.borboleta)layers.push('<path d="M'+(cx-9)+' '+(n+13)+'l18 9v-9l-18 9Z" fill="'+safe(dress.borboleta,'#302c31')+'"/>');
    for(const f of ['olhar','sobrancelha','nariz','boca']){
      if([1,2,3].includes(c[f]))elem('traco',key+'-'+f+c[f],...d.tracos[f],ink);
    }
    const eyeBox=d.eyeBox, eyScale=[1,1.15,.72,1.03][c.olhar||0]||1;
    if(eyeBox){const [l,t,r,b]=eyeBox;elem('olhos',key,l,eyeY+(t-eyeY)*eyScale,r-l,(b-t)*eyScale);}
    for(const [x,y,r] of d.eyes){
      layers.push('<g transform="translate('+x+' '+y+') scale(1 '+eyScale+')">'+circ(0,0,r*.80,(c.criatura==='vampiro'?'#ad333b':c.criatura==='lobisomem'?'#c78830':safe(c.olhos,'#66442e')))+circ(0,.1,r*.48,'#211b1c')+circ(-r*.23,-r*.36,r*.20,'#fff8e6')+'</g>');
    }
    if(c.sardas&&c.sardas!=='nenhuma'){
      const pts=[[-.31,.00],[-.24,-.015],[-.20,.025],[-.27,.05],[.21,.018],[.25,-.02],[.32,.018],[.28,.057],[-.12,-.02],[-.055,-.045],[.066,-.037],[.13,-.012],[-.35,.04],[-.20,.069],[.37,.045],[.17,.066],[-.30,-.052],[.31,-.042]];
      const selected=c.sardas==='nariz'?pts.slice(8,12):pts.slice(0,c.sardas==='densas'?18:9);
      selected.forEach(([x,y],i)=>layers.push(circ(cx+x*s,d.faceY[1]+y*n,s*(c.sardas==='densas'?.014:.011)*(i%3===0?1.18:1),'#653a29',.67)));
    }
    const marks={1:[[-.32,-.01]],2:[[.31,.035]],3:[[.13,.08]],4:[[-.32,-.01],[.13,.08]]};
    (marks[c.pinta]||[]).forEach(([x,y])=>layers.push(circ(cx+x*s,d.faceY[1]+y*n,s*.020,'#503428')));
    if(c.expr==='triste'||c.expr==='sorriso'){
      const y=d.faceY[2], w=s*(c.boca===1?.085:c.boca===2?.143:.11);
      const line=c.expr==='triste'?-1:1;
      layers.push('<path d="M'+(cx-w)+' '+(y-1)+'q'+w+' '+(line*n*.046)+' '+2*w+' 0" fill="none" stroke="#643d32" stroke-width="1.2" stroke-linecap="round"/>');
    }
    if(c.criatura==='vampiro')for(const side of [-1,1])layers.push('<path d="M'+(cx+side*s*.084-1.1)+' '+d.faceY[2]+'l2.5 0 -1.1 3Z" fill="#fff3df"/>');
    if(c.maquiagem) for(const [x,y,r] of d.eyes)layers.push('<path d="M'+(x-r*1.28)+' '+(y-r*.55)+'q'+r+' -'+r+' '+r*2.55+' 0" fill="none" stroke="'+safe(c.maquiagem,'#67475a')+'" stroke-width="1.1"/>');
    if(c.batom)layers.push('<path d="M'+(cx-s*.095)+' '+d.faceY[2]+'q'+s*.09+' '+n*.043+' '+s*.19+' 0" fill="none" stroke="'+safe(c.batom,'#994f52')+'" stroke-linecap="round" stroke-width="2"/>');
    if(c.barba){const y=d.faceY[2];if(/bigode|lenhador/.test(c.barba))layers.push('<path d="M'+(cx-s*.155)+' '+(y-1)+'q'+s*.11+' -8 '+s*.155+' -4q'+s*.06+' -4 '+s*.155+' 4q-6 2 -12 -1q-6 4 -12 1Z" fill="'+hairTint+'"/>');if(!/bigode/.test(c.barba)){const w=s*(c.barba==='cavanhaque'?.13:.32);layers.push('<path d="M'+(cx-w)+' '+(y-2)+'q'+w+' '+n*.25+' '+2*w+' 0q-'+w*.32+' '+n*.29+' -'+w+' '+n*.265+'q-'+w*.72+' 0 -'+w+' -'+n*.265+'Z" fill="'+hairTint+'" opacity="'+(c.barba==='por fazer'?.40:.88)+'"/>');}}
    const hair=alias[c.cabelo]||c.cabelo, anchor=NL_ENCAIXES.cabelo[hair];
    if(anchor){const w=Math.min(s*2.15,s*.89/anchor[2]), h=n*.735/anchor[3], x=cx-w*anchor[0], y=n*.93-h*anchor[1];elem('cabelo',hair,x,y,w,h,hairTint);
      if(c.corPontas){const id=uid+'pontas';defs.push('<linearGradient id="'+id+'g" x2="0" y2="1"><stop offset=".5" stop-color="black"/><stop offset=".93" stop-color="white"/></linearGradient><mask id="'+id+'"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="url(#'+id+'g)"/></mask>');layers.push('<g mask="url(#'+id+')">'+sprite('cabelo',hair,x,y,w,h,c.corPontas)+'</g>');}
    }
    const ordem=k=>({costas:0,uniforme:1,pescoço:2,'mão':3,orelha:4,rosto:5,'óculos':6,cabelo:7,'chapéu':8}[catPorItem.get(k)]||0);
    accessories.filter(a=>!['capa','veu','mochila'].includes(a.k)).sort((a,b)=>ordem(a.k)-ordem(b.k)).forEach(acc);
    const rec=c.recorte, portrait=['retrato','rosto','busto'].includes(rec), height=rec==='busto'?n*2.42:rec==='rosto'?n*1.38:n*1.70;
    const topo=Math.min(-n*.36,topoVisual-n*.06), hRetrato=height+(-n*.36-topo);
    const palco=Math.min(-56,topoVisual-6);
    const vb=portrait?[cx-hRetrato/2,topo,hRetrato,hRetrato]:[cx-153,palco,306,407-palco];
    const build=fase==='bebe'||fase==='crianca'?({magro:.92,gordo:1.16,musculoso:1.065}[tipo]||1):1;
    const stretch=build*(1+(Number(c.estrutura)||0)*.40);
    return '<svg xmlns="http://www.w3.org/2000/svg" class="corpo" viewBox="'+vb.map(v=>v.toFixed(2)).join(' ')+'" data-corpo="'+key+'"><defs>'+defs.join('')+'</defs><g transform="translate('+cx+' 0) scale('+stretch+' 1) translate('+(-cx)+' 0)">'+layers.join('')+'</g></svg>';
  };
})();
