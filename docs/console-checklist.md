# Lista de aceitação do NewLife para console

Gerada por `node console/tools/checklist.cjs --md` a partir do JavaScript atual (`src/`, mesma lista do `build.ps1`).
Cada item abaixo foi aberto no navegador mínimo do console (`console/game/dom.js`), o mesmo que roda dentro do LÖVE, e a vista que o LÖVE desenha saiu sem erro.
Os testes no LÖVE (tela 640x480, controle, vida inteira e atualizador) estão em [console.md](console.md#testes).

**150 de 150 itens ok.**

## Modos fictícios (SCEN)

| | Item | Detalhe |
|---|---|---|
| ✅ | `zumbi · Pesadelo zumbi` | ok · 177 nós |
| ✅ | `ilha · Sobrevivência na ilha` | ok · 169 nós |
| ✅ | `isekai · Isekai` | ok · 172 nós |
| ✅ | `heroi · Superpoderes` | ok · 169 nós |
| ✅ | `marte · Colônia em Marte` | ok · 169 nós |

## Minijogos

| | Item | Detalhe |
|---|---|---|
| ✅ | `mgEscape` | aberto · 368 nós |
| ✅ | `mgBurglary` | aberto · 195 nós |
| ✅ | `mgVault` | aberto · 185 nós |
| ✅ | `mgCorpo` | aberto · 138 nós |

## Eventos

| | Item | Detalhe |
|---|---|---|
| ✅ | `todos os 6302 eventos` | 6 mostrados no modal, 6296 sem condição agora (prep), 0 falhas |

## Idiomas

| | Item | Detalhe |
|---|---|---|
| ✅ | `inglês (nlLang=en)` | barra traduzida |
| ✅ | `português (padrão do console)` | pt-BR |

## Som e música

| | Item | Detalhe |
|---|---|---|
| ✅ | `grafo WebAudio enviado ao LÖVE` | 294 operações; nós: gain, biq, delay, osc, conv, src; 29 trilhas |

## Telas (V.*)

| | Item | Detalhe |
|---|---|---|
| ✅ | `career` | navegando: Carreira |
| ✅ | `bizList` | aberta direto: Abrir empresa |
| ✅ | `jobMenu` | aberta direto: Emprego |
| ✅ | `clubs` | aberta direto: Clubes e times |
| ✅ | `uniList` | aberta direto: Faculdade |
| ✅ | `techList` | aberta direto: Curso técnico |
| ✅ | `postList` | aberta direto: Pós-graduação |
| ✅ | `jobs` | aberta direto: Vagas |
| ✅ | `special` | aberta direto: Carreiras especiais |
| ✅ | `politics` | aberta direto: Política |
| ✅ | `assets` | navegando: Bens |
| ✅ | `asset` | aberta direto: Política |
| ✅ | `houses` | aberta direto: Imóveis à venda |
| ✅ | `cars` | aberta direto: Concessionária |
| ✅ | `shop` | aberta direto: Loja |
| ✅ | `invest` | aberta direto: Investimentos |
| ✅ | `relations` | navegando: Relações |
| ✅ | `me` | navegando: Eu |
| ✅ | `style` | navegando: Visual |
| ✅ | `styleOpt` | com parâmetro: Brincos |
| ✅ | `styleHair` | aberta direto: Corte de cabelo |
| ✅ | `styleDye` | aberta direto: Pintar o cabelo |
| ✅ | `styleBeard` | aberta direto: Barbearia |
| ✅ | `styleTop` | aberta direto: Roupas |
| ✅ | `styleShirt` | aberta direto: Roupa nova |
| ✅ | `person` | com parâmetro: Agnese |
| ✅ | `activities` | navegando: Atividades |
| ✅ | `mind` | aberta direto: Mente e corpo |
| ✅ | `health` | aberta direto: Saúde |
| ✅ | `surgery` | aberta direto: Cirurgia plástica |
| ✅ | `love` | aberta direto: Amor |
| ✅ | `fun` | aberta direto: Diversão |
| ✅ | `blackjack` | com parâmetro: Vinte e um |
| ✅ | `roulette` | aberta direto: Roleta |
| ✅ | `slots` | aberta direto: Caça-níquel |
| ✅ | `horses` | com parâmetro: Corrida de cavalos |
| ✅ | `trips` | aberta direto: Viagens |
| ✅ | `crimes` | aberta direto: Crimes |
| ✅ | `pets` | aberta direto: Bichos de estimação |
| ✅ | `social` | aberta direto: Redes sociais |
| ✅ | `emigrate` | aberta direto: Emigrar |
| ✅ | `menu` | navegando: Menu |
| ✅ | `god` | aberta direto: Modo Deus |
| ✅ | `time` | aberta direto: Máquina do tempo |
| ✅ | `challenges` | aberta direto: Desafios |
| ✅ | `ribbons` | aberta direto: Selos |
| ✅ | `grave` | aberta direto: Cemitério |
| ✅ | `music` | aberta direto: Aulas de música |
| ✅ | `sport` | aberta direto: Treino esportivo |
| ✅ | `bicos` | aberta direto: Bicos |
| ✅ | `clubMenu` | aberta direto: Clubes e times |
| ✅ | `lessons` | aberta direto: Aulas |
| ✅ | `martial` | aberta direto: Artes marciais |
| ✅ | `martialStyle` | com parâmetro: Judô |
| ✅ | `careerTree` | aberta direto: Plano de carreira |
| ✅ | `careerBook` | aberta direto: Guia de carreiras |
| ✅ | `faccao` | aberta direto: Facção |
| ✅ | `hitman` | aberta direto: Assassino de aluguel |
| ✅ | `code` | aberta direto: Resgatar código |
| ✅ | `seita` | aberta direto: Religião |
| ✅ | `caso` | com parâmetro: Roubo de joias |
| ✅ | `rev` | aberta direto: Revolução |
| ✅ | `paranormal` | aberta direto: Paranormal |
| ✅ | `scLocal` | navegando: zumbi |
| ✅ | `scActs` | navegando: zumbi |
| ✅ | `scCrew` | navegando: zumbi |
| ✅ | `scMe` | navegando: zumbi |
| ✅ | `scMember` | navegando: zumbi |
| ✅ | `scItems` | navegando: zumbi |
| ✅ | `scenPick` | aberta direto: Modos fictícios |
| ✅ | `scenClass` | aberta direto: Escolha sua classe |
| ✅ | `iskMe` | navegando: zumbi |
| ✅ | `iskMagic` | navegando: isekai |
| ✅ | `iskLar` | navegando: zumbi |
| ✅ | `iskVila` | navegando: zumbi |
| ✅ | `zMe` | navegando: zumbi |
| ✅ | `zScav` | navegando: zumbi |
| ✅ | `zExp` | navegando: zumbi |
| ✅ | `zCraft` | navegando: zumbi |
| ✅ | `zFac` | navegando: zumbi |
| ✅ | `zFacOne` | com parâmetro: Mercadores do Viaduto |
| ✅ | `zBase` | navegando: zumbi |
| ✅ | `hTeams` | navegando: zumbi |
| ✅ | `hTeam` | navegando: zumbi |
| ✅ | `hPessoa` | navegando: zumbi |
| ✅ | `relReal` | aberta direto: Relações |
| ✅ | `poly` | aberta direto: Relação com mais pessoas |
| ✅ | `grp` | com parâmetro: Equipe |
| ✅ | `turma` | aberta direto: Turma |
| ✅ | `trabalho` | aberta direto: Equipe |
| ✅ | `scGente` | com parâmetro: Vila |
| ✅ | `novidades` | aberta direto: Novidades de todas as versões |
| ✅ | `conquistas` | aberta direto: Conquistas |
| ✅ | `paraProf` | aberta direto: Investigação profissional |
| ✅ | `paraBest` | aberta direto: Bestiário paranormal |
| ✅ | `paraCaso` | aberta direto: Contrato encerrado |
| ✅ | `paraSaude` | aberta direto: Clínica sobrenatural |
| ✅ | `buscarPessoas` | com parâmetro: Encontrar pessoas |
| ✅ | `mundo` | aberta direto: O mundo ao redor |
| ✅ | `economiaMundial` | aberta direto: Economia mundial · simulação fictícia |
| ✅ | `jornal` | aberta direto: Jornal · 2001 |
| ✅ | `justica` | aberta direto: Investigações e processos |
| ✅ | `origem` | aberta direto: Origem do patrimônio |
| ✅ | `sucessao` | aberta direto: Sucessão e poder |
| ✅ | `empresaContas` | aberta direto: Empresa |
| ✅ | `pais` | aberta direto: Brasil · mundo simulado |
| ✅ | `feedback` | aberta direto: Relatar problema |
| ✅ | `biblioteca` | aberta direto: Biblioteca |
| ✅ | `configuracoes` | aberta direto: Configurações |
| ✅ | `historico` | com parâmetro: Novidades de todas as versões |
| ✅ | `armas` | aberta direto: Armas |
| ✅ | `drogas` | aberta direto: Drogas |
| ✅ | `vidaAdulta` | aberta direto: Vida adulta |
| ✅ | `gastos` | aberta direto: Gastos e contas |
| ✅ | `ilegais` | aberta direto: Serviços ilegais |
| ✅ | `anexar` | aberta direto: Serviços ilegais |
| ✅ | `seitaMundo` | aberta direto: Fé no mundo |
| ✅ | `smPais` | aberta direto: País |
| ✅ | `imperio` | aberta direto: Domínio mundial |
| ✅ | `impPais` | aberta direto: País |
| ✅ | `nkAlvos` | aberta direto: Ataque nuclear |
| ✅ | `criatura` | aberta direto: Vida de criatura |
| ✅ | `cab3` | aberta direto: Corte de cabelo |
| ✅ | `corCab3` | aberta direto: Cor do cabelo |
| ✅ | `roupas3` | aberta direto: Guarda-roupa |
| ✅ | `roupas3outro` | aberta direto: Roupas masculinas |
| ✅ | `acess3` | aberta direto: Acessórios |
| ✅ | `corpo3` | aberta direto: Tipo de corpo |
| ✅ | `abrigo` | aberta direto: Abrigo de animais |
| ✅ | `criador4` | com parâmetro: Vira-lata caramelo |
| ✅ | `racas4` | com parâmetro: Cachorro |
| ✅ | `financas39` | aberta direto: Meu dinheiro no ano |
| ✅ | `feedback39` | aberta direto: Enviar feedback |
| ✅ | `exportar39` | aberta direto: Diagnóstico e save |
| ✅ | `projetos40` | aberta direto: Projetos e legado |
| ✅ | `historia40` | aberta direto: Minha história em andamento |
| ✅ | `ano41` | aberta direto: Resumo do ano |
