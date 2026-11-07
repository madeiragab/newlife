-- Jogo do console: liga o QuickJS (jogo em JS), a tela (nl_ui), o som (nl_audio) e o controle.
-- O boot (main.lua) escolhe a pasta do jogo (a que veio no .love ou a atualização baixada) e chama G.start(root, info).
local json = require("nl_json")
local H = require("nl_host")
local UI = require("nl_ui")
local Wd = require("nl_widgets")
local Audio = require("nl_audio")
local Store = require("nl_store")
local lg = love.graphics
local G = {}

local root, info
local state = "boot" -- boot -> loading -> run | fail
local failMsg
local t0
local lastTick, nextTimer, raf = 0, 0, 0
local needTick = true
local mgkey = 0
local helpOpen = false
local toast, toastT = nil, 0
local logLines = {}
local scrollSent = {}
local AT = 0

local function now() return (love.timer.getTime() - t0) * 1000 end

local function logf(level, m)
  m = tostring(m)
  print("[" .. level .. "] " .. m)
  if level == "error" or level == "warn" then
    logLines[#logLines + 1] = os.date("%Y-%m-%d %H:%M:%S") .. " [" .. level .. "] " .. m
    if #logLines > 200 then table.remove(logLines, 1) end
    love.filesystem.write("log.txt", table.concat(logLines, "\n"))
  end
  if level == "error" then UI.lastError = m end
end

local function showToast(s, secs) toast = s; toastT = love.timer.getTime() + (secs or 4) end
G.toast = showToast

local function handleOut(o)
  if not o then return end
  if o.svg and type(o.svg) == "table" then for id, s in pairs(o.svg) do UI.addSvg(id, s) end end
  for _, x in ipairs(o.ops or {}) do
    local t = x.t
    if t == "ls" then Store.set(x.k, x.v ~= json.null and x.v or nil)
    elseif t == "a" then Audio.op(x)
    elseif t == "log" then if x.l == "error" or x.l == "warn" then logf(x.l, x.m) end
    elseif t == "focus" then UI.pendingFocus = x.n
    elseif t == "scrollSet" or t == "scrollBy" or t == "scrollTo" then UI.pendingScroll = UI.pendingScroll or {}; table.insert(UI.pendingScroll, x)
    elseif t == "svgdata" then UI.addSvg(x.id, x.s)
    elseif t == "clipboard" then pcall(love.system.setClipboardText, x.v); showToast("Copiado.")
    elseif t == "download" then
      local data = x.data
      if type(data) == "table" and data.s then
        love.filesystem.createDirectory("exportados")
        local name = "exportados/" .. tostring(x.name or "arquivo.txt"):gsub("[^%w%._%-]", "_")
        love.filesystem.write(name, data.s)
        showToast("Salvo em " .. love.filesystem.getSaveDirectory() .. "/" .. name, 7)
      end
    elseif t == "open" then
      local url = tostring(x.url or "")
      if url:find("^mailto:") then
        -- o console não tem e-mail: mostra o destino para mandar de outro aparelho
        local to = url:match("^mailto:([^?]+)") or ""
        showToast("Sem e-mail no console. Envie para " .. to .. " pelo celular ou PC.", 8)
      else showToast("Abra no celular ou PC: " .. url, 8) end
    elseif t == "reload" then love.event.quit("restart")
    end
  end
  if o.theme then UI.themeName = o.theme end
  mgkey = o.mgkey or 0
  if o.view then UI.setView(o.view, o.theme) end
  if UI.pendingScroll then for _, s in ipairs(UI.pendingScroll) do UI.scrollOp(s) end UI.pendingScroll = nil end
  if UI.pendingFocus then UI.focusNid(UI.pendingFocus); UI.pendingFocus = nil end
  nextTimer = o.timers or -1
  raf = o.raf or 0
end

local function send(msg)
  msg.now = now(); msg.at = Audio.time()
  local o = H.send(msg)
  lastTick = love.timer.getTime()
  handleOut(o)
  -- rostos que a tela pediu e o Lua já tinha jogado fora
  local miss = UI.missingSvgs()
  if #miss > 0 then handleOut(H.send({ t = "svg", ids = miss, now = now(), at = Audio.time() })) end
  return o
end
G.send = send

function UI.onFocus(e)
  if e and e.nid and e.nid > 0 and state == "run" then needTick = true; G.pendingFocusMsg = e.nid end
end

-- ---------- boot em etapas (desenha "carregando" entre elas) ----------
local steps
local loadMsg = "Carregando…"
function G.start(r, inf)
  root, info = r, inf or {}
  t0 = love.timer.getTime()
  love.keyboard.setKeyRepeat(true)
  UI.init(root .. "/fonts")
  Wd.init(UI.fonts, UI.theme)
  Audio.init()
  steps = {
    function() loadMsg = "Preparando o motor do jogo…"; H.start(root, logf) end,
    function()
      local dom = assert(love.filesystem.read(root .. "/js/dom.js"))
      local _, err = H.eval(dom, "dom.js"); if err then error(err) end
      local ls = Store.loadAll()
      local o = H.send({ t = "init", ls = ls, lang = "pt-BR", w = 640, h = 480, sr = 22050, now = now(), at = 0 })
      handleOut(o)
      loadMsg = "Carregando a vida…"
    end,
    function()
      local tA = love.timer.getTime()
      -- bytecode guardado no save (compilado no 1º uso de cada versão): abre bem mais rápido no RK3326
      local src = assert(love.filesystem.read(root .. "/js/game.js"))
      local key = love.data.encode("string", "hex", love.data.hash("md5", src)):sub(1, 16)
      local bcName = "cache/game-" .. key .. ".qbc"
      local bc = love.filesystem.read(bcName)
      local err
      if bc then _, err = H.runBytecode(bc); if err then logf("warn", "bytecode: " .. err); bc = nil end end
      if not bc then
        local code
        code, err = H.compile(src, "game.js")
        if code then
          love.filesystem.createDirectory("cache")
          for _, f in ipairs(love.filesystem.getDirectoryItems("cache")) do love.filesystem.remove("cache/" .. f) end
          love.filesystem.write(bcName, code)
          _, err = H.runBytecode(code)
        else
          _, err = H.eval(src, "game.js")
        end
      end
      if err then error(err) end
      logf("info", string.format("game.js em %.2fs", love.timer.getTime() - tA))
    end,
    function() handleOut(H.send({ t = "ready", now = now(), at = 0 })); state = "run" end,
  }
end

function G.update(dt)
  if state == "fail" then return end
  if steps and #steps > 0 then
    local fn = table.remove(steps, 1)
    local ok, e = pcall(fn)
    if not ok then state = "fail"; failMsg = tostring(e); logf("error", failMsg) end
    return
  end
  Audio.update()
  -- avisa o JS da rolagem (scrollTop/scrollHeight), só quando mudou
  for _, s in ipairs(UI.scrollState()) do
    local k = s.id .. ":" .. s.top .. ":" .. s.h .. ":" .. s.ch
    if scrollSent[s.id] ~= k then scrollSent[s.id] = k; H.call("__nl_in", json.encode({ t = "scroll", id = s.id, top = s.top, h = s.h, ch = s.ch, now = now(), at = Audio.time() })) end
  end
  if G.pendingFocusMsg then local n = G.pendingFocusMsg; G.pendingFocusMsg = nil; H.call("__nl_in", json.encode({ t = "focus", n = n, now = now(), at = Audio.time() })) end
  local since = (love.timer.getTime() - lastTick) * 1000
  if needTick or (nextTimer >= 0 and since >= nextTimer) or (raf > 0 and since >= 33) or since > 1000 then
    needTick = false
    send({ t = "tick" })
  end
end

-- ---------- controle ----------
local function click(e)
  if not e or e.pseudo then return end
  local f = e.f
  if f.dis then send({ t = "click", n = f.nid }); return end
  local n = f.n
  if f.ctl == "select" then
    local x = n[8] or {}
    Wd.openSelect(x.opts or {}, x.si or 0, function(i) send({ t = "set", n = f.nid, i = i }) end, x.lab or "")
    return
  end
  if f.ctl == "input" or f.ctl == "textarea" then
    local x = n[8] or {}
    local ty = f.ty
    if ty == "checkbox" or ty == "radio" or ty == "button" or ty == "submit" then send({ t = "click", n = f.nid }); return end
    if ty == "color" then Wd.openColor(x.v, function(c) send({ t = "set", n = f.nid, v = c }) end); return end
    if ty == "range" then return end
    if x.ro then
      -- somente leitura (save/diagnóstico): copia para a área de transferência e salva num arquivo
      pcall(love.system.setClipboardText, x.v or "")
      love.filesystem.createDirectory("exportados")
      local name = "exportados/" .. ((x.id ~= "" and x.id) or "texto") .. ".txt"
      love.filesystem.write(name, x.v or "")
      showToast("Copiado e salvo em " .. love.filesystem.getSaveDirectory() .. "/" .. name, 7)
      return
    end
    send({ t = "focus", n = f.nid })
    Wd.openText(e, x.v or "", function(v) send({ t = "set", n = f.nid, v = v, change = false }) end,
      function(v) send({ t = "set", n = f.nid, v = v }); send({ t = "key", key = "Enter", n = f.nid }) end,
      ty == "number" or ty == "tel", x.ml, x.lab or x.ph or "")
    return
  end
  send({ t = "click", n = f.nid })
end

local function clickId(id)
  local f = UI.findAny(id)
  if f then send({ t = "click", n = f.nid }); return true end
  return false
end

local BACK_WORDS = { "^voltar", "^cancelar", "^fechar", "^agora não", "^não, ", "^desistir", "^sair", "^back", "^cancel", "^close", "^not now" }

local function action(act)
  if state ~= "run" then
    if state == "fail" and act == "start" then love.event.quit("restart") end
    return
  end
  if helpOpen then helpOpen = false; return end
  if Wd.isOpen() then Wd.input(act); return end
  local top = UI.topLayer()
  local kind = top and top.kind
  local e = UI.focusedEntry()
  -- minijogo com teclado (labirinto): o direcional anda
  if kind == "game" and mgkey == 1 then
    local map = { up = "ArrowUp", down = "ArrowDown", left = "ArrowLeft", right = "ArrowRight" }
    if map[act] then send({ t = "key", key = map[act] }); return end
  end
  if act == "up" then UI.move(0, -1)
  elseif act == "down" then UI.move(0, 1)
  elseif act == "left" or act == "right" then
    if e and not e.pseudo and e.f.ty == "range" then
      local x = e.f.n[8] or {}
      local mn, mx, st = tonumber(x.min) or 0, tonumber(x.max) or 100, tonumber(x.step) or 1
      local v = math.max(mn, math.min(mx, (tonumber(x.v) or mn) + (act == "left" and -st or st)))
      send({ t = "set", n = e.f.nid, v = tostring(v) })
      return
    end
    UI.move(act == "left" and -1 or 1, 0)
  elseif act == "a" then
    if e and e.pseudo then UI.scrollBy(e.pseudo.h * 0.8) else click(e) end
  elseif act == "b" then
    if kind == "game" then if not clickId("mgQuit") then clickId("mgOk") end
    elseif kind == "modal" then
      for _, w in ipairs(BACK_WORDS) do local b = UI.findByText(w); if b then click(b); return end end
    elseif kind == "sheet" then clickId("sheetBack")
    elseif kind == "full" then if not clickId("stHome") then clickId("relatoFechar") end
    elseif kind == "app" then local n = UI.findById("nAge"); if n then UI.focusNid(n.nid) end end
  elseif act == "start" then
    if kind == "sheet" then clickId("sheetClose")
    elseif kind == "app" then clickId("menuBtn") end
  elseif act == "y" then
    if kind == "app" then clickId("nAge") end
  elseif act == "x" then
    if kind == "sheet" then
      local f = UI.findAny("sheetSearch")
      if f then click({ f = f }) end
    end
  elseif act == "l1" or act == "r1" then
    local d = act == "l1" and -1 or 1
    if kind == "sheet" then
      local tabs = UI.tabs("sheetNav")
      local cur = 1
      for i, t in ipairs(tabs) do if t.n and t.n[4] % 32 >= 16 then cur = i end end
      local nx = tabs[((cur - 1 + d) % #tabs) + 1]
      if nx then send({ t = "click", n = nx.nid }) end
    elseif kind == "app" then
      local tabs = UI.tabs("nav")
      local cur = 0
      for i, t in ipairs(tabs) do if e and t.nid == e.nid then cur = i end end
      if cur == 0 then cur = 3 end
      local nx = tabs[((cur - 1 + d) % #tabs) + 1]
      if nx then UI.focusNid(nx.nid) end
    end
  elseif act == "l2" then UI.scrollBy(-200)
  elseif act == "r2" then UI.scrollBy(200)
  elseif act == "select" then helpOpen = true
  end
end
G.action = action

-- repetição do direcional no controle
local held = {}
local REPEAT_DELAY, REPEAT_RATE = 0.32, 0.09
function G.press(act)
  held[act] = love.timer.getTime() + REPEAT_DELAY
  action(act)
end
function G.release(act) held[act] = nil end
function G.repeatTick()
  local t = love.timer.getTime()
  for act, at in pairs(held) do
    if (act == "up" or act == "down" or act == "left" or act == "right" or act == "l2" or act == "r2") and t >= at then
      held[act] = t + REPEAT_RATE; action(act)
    end
  end
end
function G.textinput(t) if Wd.textinput(t) then return true end end
function G.key(k) return Wd.key(k) end
function G.visibility(hidden) if state == "run" then send({ t = "hidden", v = hidden }) end end
function G.state() return state end

-- ---------- desenho ----------
local function drawLoading(msg)
  local T = UI.theme()
  lg.clear(0.26, 0.22, 0.79, 1)
  lg.setColor(1, 1, 1, 1)
  lg.setFont(UI.fonts.get(46, true)); lg.printf("NewLife", 0, 170, 640, "center")
  lg.setFont(UI.fonts.get(15, false)); lg.printf(msg, 0, 240, 640, "center")
  local t = love.timer.getTime()
  for i = 0, 7 do
    local a = t * 3 + i * math.pi / 4
    lg.setColor(1, 1, 1, 0.25 + 0.75 * ((i / 8 + t) % 1))
    lg.circle("fill", 320 + math.cos(a) * 18, 300 + math.sin(a) * 18, 3)
  end
end
function G.draw()
  if state == "fail" then
    lg.clear(0.12, 0.05, 0.08, 1); lg.setColor(1, 1, 1, 1)
    lg.setFont(UI.fonts.get(18, true)); lg.printf("O jogo não abriu", 20, 30, 600)
    lg.setFont(UI.fonts.get(12, false)); lg.printf(tostring(failMsg):sub(1, 1500), 20, 64, 600)
    lg.printf("START tenta de novo · SELECT+START sai. Detalhes em log.txt no save do LÖVE.", 20, 450, 600)
    return
  end
  if state ~= "run" then drawLoading(loadMsg); return end
  UI.draw()
  Wd.draw()
  local T = UI.theme()
  if toast and love.timer.getTime() < toastT then
    lg.setFont(UI.fonts.get(13, true))
    local w = math.min(600, UI.fonts.get(13, true):getWidth(toast) + 24)
    local _, lines = UI.fonts.get(13, true):getWrap(toast, w - 24)
    local h = #lines * 18 + 14
    lg.setColor(0, 0, 0, 0.82); lg.rectangle("fill", (640 - w) / 2, 480 - h - 70, w, h, 10, 10)
    lg.setColor(1, 1, 1, 1); lg.printf(toast, (640 - w) / 2 + 12, 480 - h - 63, w - 24, "center")
  end
  if helpOpen then
    lg.setColor(0, 0, 0, 0.85); lg.rectangle("fill", 0, 0, 640, 480)
    lg.setColor(1, 1, 1, 1); lg.setFont(UI.fonts.get(20, true)); lg.printf("Controles", 0, 40, 640, "center")
    lg.setFont(UI.fonts.get(15, false))
    local lines = {
      "Direcional / analógico: mover entre os botões (e ler textos longos)",
      "A: escolher   ·   B: voltar   ·   Y: envelhecer um ano",
      "START: menu   ·   X: buscar no painel",
      "L1 / R1: trocar de aba   ·   L2 / R2: rolar a página",
      "Analógico direito: rolar   ·   SELECT: esta ajuda",
      "SELECT + START: sair do jogo",
      "",
      "Teclado no PC: setas, Enter (A), Esc (B), Espaço (Y), Tab (START),",
      "Q/E (L1/R1), PageUp/PageDown (L2/R2), F (X), F1 (ajuda)",
      "",
      "Versão " .. tostring(info and info.version or "?") .. (info and info.source and (" · " .. info.source) or ""),
    }
    for i, l in ipairs(lines) do lg.printf(l, 30, 90 + i * 26, 580, "center") end
  end
end
return G
