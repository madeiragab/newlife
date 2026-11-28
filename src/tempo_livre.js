// Duas escolhas diferentes por ano. O diário e o save usam o fluxo normal de ações.
const PASSATEMPOS = [
  {id:'ritmo', titulo:'Fazer música', atributo:'happy', efeito:'Felicidade', categoria:'Música', relato:'Tirei uma tarde para inventar uma melodia.'},
  {id:'movimento', titulo:'Brincar em movimento', atributo:'health', efeito:'Saúde', categoria:'Esportes', relato:'Reservei um tempo para me mexer no meu ritmo.'},
  {id:'imaginar', titulo:'Inventar uma história', atributo:'smarts', efeito:'Inteligência', categoria:'Infantil', relato:'Inventei uma história e encontrei um final que me surpreendeu.'},
  {id:'desenho', titulo:'Desenhar de observação', atributo:'happy', efeito:'Felicidade', categoria:'Arte', relato:'Parei para desenhar um detalhe que sempre passava despercebido.'}
];
function cabeTempoLivre(){
  return S?.me?.alive && S.me.age>=4 && !S.scen && !S.me.prison;
}
function bonusPassatempo(p){
  return S.me.assets.find(a=>a.k==='item' && item4(a.i4)?.cat===p.categoria);
}
function fazerPassatempo(p){
  if(!cabeTempoLivre()) return 'Esta atividade está indisponível.';
  const feitas=S.me.yr.passatempos||(S.me.yr.passatempos=[]);
  if(feitas.includes(p.id)||feitas.length>=2) return 'Já usei esse tempo neste ano.';
  const bem=bonusPassatempo(p), ganho=bem?3:2, antes=S.me[p.atributo];
  feitas.push(p.id);
  st(p.atributo,ganho);
  return p.relato+(bem?' Usei '+bem.n.toLowerCase()+'.':'')+' '+p.efeito+' +'+(S.me[p.atributo]-antes)+'.';
}
V.tempoLivre=()=>{
  const feitas=S.me.yr.passatempos||[];
  return {title:'Tempo livre',items:[
    {html:`<div class="card"><strong>${Math.max(0,2-feitas.length)} de 2 escolhas disponíveis</strong><p>Escolha dois passatempos diferentes por ano. Um item da categoria indicada dá um ponto extra.</p></div>`},
    ...PASSATEMPOS.map(p=>{
      const bem=bonusPassatempo(p), usada=feitas.includes(p.id);
      return {l:p.titulo,s:bem?'Com '+bem.n:'Bônus com itens de '+p.categoria.toLowerCase(),r:usada?'Feito':p.efeito+' +'+(bem?3:2),
        dis:usada||feitas.length>=2,why:'Disponível de novo no próximo ano.',on:()=>act(()=>fazerPassatempo(p),p.titulo)};
    })
  ]};
};
const atividadesSemPassatempos=V.activities;
V.activities=function(){
  const tela=atividadesSemPassatempos.apply(this,arguments);
  if(cabeTempoLivre()) tela.items.unshift({l:'Tempo livre',ic:'☀',s:'Música, movimento, histórias e desenho',r:(S.me.yr.passatempos||[]).length+'/2',on:()=>UI.push(V.tempoLivre)});
  return tela;
};
