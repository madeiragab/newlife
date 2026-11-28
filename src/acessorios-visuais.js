// A posição é compartilhada pelo provador, pelas lojas e pelos retratos.
const AC_POR_ID=new Map(ACESSORIOS.map(a=>[a.id,a]));
const AC_POR_MODELO=new Map();
for(const a of ACESSORIOS){
  if(!AC_POR_MODELO.has(a.item.k))AC_POR_MODELO.set(a.item.k,[]);
  AC_POR_MODELO.get(a.item.k).push(a);
}
const AC_POSICAO={
  fones:'fone',headset:'fone',luvas:'luvas',mochila:'mochila',capuz:'chapéu',
  tiara:'faixa',faixaCabelo:'faixa',bandana:'faixa',coroaFlores:'faixa',oculosCabeca:'faixa',
  piercingNariz:'nariz',septo:'nariz',piercingSobrancelha:'sobrancelha',piercingLabio:'lábio',
  mascara:'máscara',cachecol:'gola',lenco:'gola',gravata:'gravata',borboleta:'gravata',
  estetoscopio:'cordão',cracha:'cordão',apito:'cordão',cinto:'cinto',cintoFerramentas:'cinto',
  suspensorio:'suspensório',dragonas:'dragonas',medalhas:'medalhas',faixaPresidencial:'faixa de peito'
};
function acPosicao(k){
  if(AC_POSICAO[k])return AC_POSICAO[k];
  const cat=AC_POR_MODELO.get(k)?.[0]?.cat;
  if(cat==='bolsa'||cat==='objeto')return 'objeto na mão';
  return cat||k;
}
function acOpcao(item){
  const op=AC_POR_MODELO.get(item.k)||[];
  return op.find(a=>a.item.cor===item.cor)||op[0];
}
function acEmUso(p,over){
  return v3Ficha(p,over).acess.map(a=>acOpcao(a)).filter(Boolean);
}
function acResolver(automaticos,L,preview){
  const slots=new Map(), ocultos=new Set(L.acessOcultos||[]);
  function colocar(raw,automatico){
    const item=typeof raw==='string'?{k:raw}:raw;
    if(!item||!AC_POR_MODELO.has(item.k))return;
    const pos=acPosicao(item.k);
    if(!automatico||!ocultos.has(pos))slots.set(pos,item);
  }
  automaticos.forEach(a=>colocar(a,true));
  for(const id of [...(L.acess3||[]),preview])colocar(AC_POR_ID.get(id)?.item,false);
  return [...slots.values()];
}
// Remover uma peça também impede que a versão do uniforme ou de grau reapareça por baixo.
function acEscolha(p,over,op,retirar){
  const L=Object.assign({},ensureLook(p),over),pos=acPosicao(op.item.k);
  const ids=(L.acess3||[]).filter(id=>{const it=AC_POR_ID.get(id);return it&&acPosicao(it.item.k)!==pos;});
  const ocultos=new Set(L.acessOcultos||[]);
  if(retirar){
    const auto=v3Ficha(p,Object.assign({},over,{acess3:ids,acessOcultos:[]}));
    if(auto.acess.some(a=>acPosicao(a.k)===pos))ocultos.add(pos);
  }else ids.push(op.id);
  return {acess3:ids,acessOcultos:[...ocultos]};
}
const AC_ANTIGOS={glasses:V3_OCULOS,hat:V3_CHAPEU,ear:V3_BRINCO,pierce:V3_PIER};
function acLegado(k,val,L){
  const mapa=AC_ANTIGOS[k];
  if(!mapa)return {[k]:val};
  const posicoes=new Set(Object.values(mapa).map(a=>acPosicao(a.k||a)));
  const ocultos=new Set(L.acessOcultos||[]);
  for(const pos of posicoes)ocultos.add(pos);
  const ativo=mapa[val];if(ativo)ocultos.delete(acPosicao(ativo.k||ativo));
  const ids=(L.acess3||[]).filter(id=>{const a=AC_POR_ID.get(id);return a&&!posicoes.has(acPosicao(a.item.k));});
  const delta={[k]:val,acess3:ids,acessOcultos:[...ocultos]};
  if(k==='glasses')delta.semOculos=val==='none';
  return delta;
}
function acLegadoAtual(p,k,v){
  const slot=AC_ANTIGOS[k];if(!slot)return ensureLook(p)[k]===v;
  const atuais=v3Ficha(p).acess;
  const modelo=slot[v], todos=new Set(Object.values(slot).map(a=>acPosicao(a.k||a)));
  if(!modelo)return !atuais.some(a=>todos.has(acPosicao(a.k)));
  return ensureLook(p)[k]===v&&atuais.some(a=>a.k===(modelo.k||modelo)&&(!modelo.cor||a.cor===modelo.cor))
    &&!(ensureLook(p).acess3||[]).some(id=>{const a=AC_POR_ID.get(id);return a&&todos.has(acPosicao(a.item.k));});
}
