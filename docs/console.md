# NewLife no console (LÖVE 11.5)

Versão para consoles portáteis com ArkOS (K36S, R36T e parecidos: RK3326, tela 640×480, ~1 GB de RAM, sem X11 nem navegador). Também abre em qualquer PC com LÖVE 11.5.

## Decisão de arquitetura

Três caminhos foram avaliados:

| Opção | Por que não |
|---|---|
| (a) Reescrever o jogo em Lua | O jogo tem ~5 MB de JavaScript em `src/`. Cada mudança teria que ser feita duas vezes e o console ficaria sempre atrás. |
| (b) Partir da versão Roblox (Luau) | Ela tem ~236 KB e cobre uma fração do jogo. Faltariam sistemas, eventos, modos e textos. |
| **(c) Rodar o mesmo JavaScript dentro do LÖVE** | **Escolhida.** Nada é cortado, e o console acompanha o jogo sozinho a cada build. |

Como (c) funciona:

- **QuickJS-ng 0.10.1** compilado como biblioteca (`console/native/nl_qjs.c`) e carregado pelo FFI do LuaJIT. A ponte só troca strings: o Lua chama `globalThis[fn](json)` e lê a resposta. Não há callbacks de C para Lua.
- **`console/game/dom.js`** é um navegador mínimo escrito em JS: DOM com parser e serializador de HTML, seletores CSS, eventos com captura e bolha, timers em tempo virtual, `localStorage`, `MutationObserver` (usado pela tradução EN), `Blob`/`URL`, polyfills de `toLocaleString('pt-BR')` e `Intl`, uma cascata CSS pequena (display, cores, grid, variáveis, tema escuro) e um WebAudio que transforma o grafo de áudio em operações.
- **`console/tools/bundle.cjs`** monta `game.js` com as MESMAS listas `$js` e `$css` do `build.ps1`, incluindo `ajustes_2xx.js`. Não há lista separada para manter.
- **Lua** desenha tudo: motor de layout (texto corrido, linhas flex, grades, barras), regiões (app, folha, modal, minijogo, splash, toast), foco espacial, rasterizador de SVG (os rostos são o SVG do próprio jogo, sem `FaceSvg`), sintetizador WebAudio em LuaJIT, teclado na tela, seletor de listas e de cores.

### Protocolo

O Lua chama `__nl_in(json)` com a entrada (`tick`, `click`, `key`, `set`, `scroll`, `focus`...) e depois `__nl_out()`, que devolve `{ops, view, svg, focus, timers, raf, theme, mgkey}`:

- `view`: árvore compacta `[tag, nid, disp, flags, cls, style, id, ...filhos]`. Texto vem como string. `disp` é b/i/k/r/g/n (bloco, inline, inline-block, linha flex, grade, oculto). `flags`: 1 focável, 2 desabilitado, 4 marcado, 8 ativo, 16 atual.
- `svg`: cada SVG é enviado uma vez por id. O Lua pede de novo com `{t:'svg', ids}` se descartou do cache.
- `ops`: `ls` (gravar save), `a` (áudio), `scroll`, `focus`, `clipboard`, `download` (vai para `exportados/`), `open` (links viram aviso), `reload`.

O `game.js` é compilado para bytecode do QuickJS na primeira vez e guardado em `cache/game-<md5>.qbc`. As outras aberturas são bem mais rápidas.

## Saves

Cada chave do `localStorage` vira um arquivo `ls/<hex>.v` no diretório de save do LÖVE (`~/.local/share/love/newlife` no ArkOS, `%APPDATA%\LOVE\newlife` no Windows). A gravação é atômica (`.tmp` e depois renomeia). Atualizações só mexem em `updates/`, por isso o progresso nunca se perde.

## Atualizador

O `.love` que o jogador copia tem um `main.lua` fixo que nunca muda de comportamento:

1. Lê `https://github.com/madeiragab/newlife/releases/latest/download/NewLife-love.json` (`{v, size, sha256, url}`) com `curl` (ou `wget`) numa `love.thread`.
2. Se `v` for maior que a versão instalada, baixa `NewLife.love` para `updates/*.part`. O anel mostra o progresso pelo tamanho do arquivo parcial.
3. Confere tamanho, SHA-256 e se o pacote tem `game/js/game.js`. Só então grava `updates/NewLife-<v>.love` e `updates/current.txt`, apaga versões antigas (guarda duas) e reinicia com `love.event.quit("restart")`.
4. Na volta, monta o pacote novo com `love.filesystem.mount(..., "upd")` e carrega o jogo de lá.
5. O quadro de novidades aparece uma vez, pelo mesmo `nlCheckUpdated` dos outros apps.

Sem internet, ou se o download falhar, abre a última versão boa (a baixada ou a que veio no `.love`). **B** na tela de busca joga na hora. **B** durante o download também, e a versão nova abre na próxima vez.

Para testar: `--offline` ou `NL_NO_UPDATE=1` pulam a busca. `--manifest=<url>` ou `NL_MANIFEST=<url>` apontam para outro manifesto (pode ser `file://`).

## Controles

| Botão | Ação | Teclado no PC |
|---|---|---|
| D-pad / analógico esquerdo | Mover o foco (textos longos rolam antes) | Setas |
| A | Confirmar | Enter, Z |
| B | Voltar / fechar | Esc, Backspace, X |
| Y | Envelhecer | Espaço |
| X | Buscar na folha aberta | F |
| L1 / R1 | Trocar de aba | Q / E |
| L2 / R2 | Rolar página | PageUp / PageDown |
| START | Menu (ou fechar a folha) | Tab, M |
| SELECT | Ajuda | F1, Shift direito |
| Analógico direito | Rolar | |
| SELECT + START | Sair | |

Campos de texto abrem um teclado na tela (duas páginas, com acentos). Listas abrem um seletor e cores abrem uma paleta.

## Build

```powershell
.\console\native\build-native.ps1   # uma vez: compila console\lib\nl_qjs-{win64.dll,aarch64.so,x64.so} com zig cc
.\make-love.ps1                     # gera NewLife.love e NewLife-love.json
.\make-love.ps1 -Tag v4.3           # o manifesto aponta para a release v4.3 e o SHA256SUMS.txt ganha a linha do .love
```

`build-native.ps1` precisa do [zig](https://ziglang.org/) 0.13 e do código do [QuickJS-ng](https://github.com/quickjs-ng/quickjs) 0.10.1 (parâmetros `-Zig` e `-Qjs`).

## Release

Junto com `NewLife.exe` e `NewLife.apk`, anexe à release:

- `NewLife.love`
- `NewLife-love.json` (o manifesto que o atualizador lê; precisa estar em toda release para `latest/download` funcionar)
- `SHA256SUMS.txt` atualizado

## Testes

| Comando | O que faz |
|---|---|
| `node console/tools/node-run.cjs 5` | Joga 5 vidas no Node pelo mesmo protocolo do console (`NL_LANG=en` em inglês, `NL_WARN=1` mostra avisos). |
| `node console/tools/checklist.cjs --md` | Abre cada tela, modo fictício, minijogo e evento em PT e EN e escreve [`console-checklist.md`](console-checklist.md). |
| `node console/tools/dump-view.cjs` | Mostra a árvore enviada ao Lua em algumas telas. |
| `love console\build\stage` ou `love NewLife.love` | Roda no PC em 640×480. |
