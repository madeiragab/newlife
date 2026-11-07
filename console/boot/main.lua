-- NewLife para console (LÖVE 11.x): inicialização fixa + atualizador.
-- Este arquivo fica no NewLife.love instalado e nunca muda com as atualizações. Ele:
--   1. escolhe a versão mais nova que tem: a do próprio .love ou a última baixada (updates/NewLife-<v>.love no save);
--   2. procura uma versão nova no GitHub (manifesto NewLife-love.json da última release) usando curl ou wget;
--   3. se houver, baixa com anel de progresso, confere tamanho e SHA-256, e reinicia já na versão nova;
--   4. sem internet ou com download falho, segue com a última versão boa. O save (localStorage) nunca é tocado.
local MANIFEST = "https://github.com/madeiragab/newlife/releases/latest/download/NewLife-love.json"
local lg = love.graphics
local B = { phase = "check", prog = 0, msg = "Procurando atualização…", t0 = 0 }
local game, gameRoot, gameInfo

local function readVersion(path)
  local s = love.filesystem.read(path)
  return s and s:match("(%d+)") or nil
end
local function vnum(v) return tonumber(v or "0") or 0 end

-- versão embutida e versão baixada
local function pickRoot()
  local builtin = readVersion("version.txt") or "0"
  local best, root, src = builtin, "game", "instalada"
  local cur = readVersion("updates/current.txt")
  if cur and vnum(cur) > vnum(builtin) then
    local file = "updates/NewLife-" .. cur .. ".love"
    local okInfo = love.filesystem.getInfo(file)
    local want = tonumber(love.filesystem.read("updates/NewLife-" .. cur .. ".size") or "")
    if okInfo and (not want or okInfo.size == want) and love.filesystem.mount(file, "upd") then
      if love.filesystem.getInfo("upd/game/nl_game.lua") then best, root, src = cur, "upd/game", "atualizada"
      else love.filesystem.unmount(file) end
    end
  end
  return root, { version = best, builtin = builtin, source = src }
end

-- ---------- rede (numa thread: o jogo não trava esperando) ----------
local NET = [[
local cmd, out = ...
local ch = love.thread.getChannel("nl_net")
local ok = os.execute(cmd)
ch:push({ ok = (ok == true or ok == 0), out = out })
]]
local isWin = love.system.getOS() == "Windows"
local function q(s) return '"' .. s .. '"' end
local function fetchCmd(url, file, maxTime)
  local null = isWin and "NUL" or "/dev/null"
  local curl = "curl -L -f -s -S --connect-timeout 6 --max-time " .. maxTime .. " -o " .. q(file) .. " " .. q(url)
  if isWin then return curl .. " 2>" .. null end
  local wget = "wget -q -T 8 -O " .. q(file) .. " " .. q(url)
  return "(" .. curl .. " 2>" .. null .. ") || (" .. wget .. " 2>" .. null .. ")"
end
local thread
local function startFetch(url, rel, maxTime)
  local full = love.filesystem.getSaveDirectory() .. "/" .. rel
  if isWin then full = full:gsub("/", "\\") end
  love.thread.getChannel("nl_net"):clear()
  thread = love.thread.newThread(NET)
  thread:start(fetchCmd(url, full, maxTime), rel)
end
local function fetchDone()
  local r = love.thread.getChannel("nl_net"):pop()
  if r then return r end
  if thread and not thread:isRunning() and thread:getError() then return { ok = false, err = thread:getError() } end
end

-- JSON mínimo do manifesto: {"v":"...","size":N,"sha256":"...","url":"..."}
local function manifest(s)
  if not s then return nil end
  local m = { v = s:match('"v"%s*:%s*"?(%d+)'), size = tonumber(s:match('"size"%s*:%s*(%d+)')), sha256 = s:match('"sha256"%s*:%s*"(%x+)"'), url = s:match('"url"%s*:%s*"([^"]+)"') }
  if not m.v or not m.size or not m.sha256 then return nil end
  return m
end

local function cleanOld(keep)
  -- guarda a versão nova e a anterior; o resto sai
  local items = love.filesystem.getDirectoryItems("updates")
  local vers = {}
  for _, f in ipairs(items) do local v = f:match("^NewLife%-(%d+)%.love$"); if v then vers[#vers + 1] = v end end
  table.sort(vers, function(a, b) return vnum(a) > vnum(b) end)
  for i, v in ipairs(vers) do
    if i > 2 and v ~= keep then love.filesystem.remove("updates/NewLife-" .. v .. ".love"); love.filesystem.remove("updates/NewLife-" .. v .. ".size") end
  end
  for _, f in ipairs(items) do if f:find("%.part$") or f == "manifest.json" then love.filesystem.remove("updates/" .. f) end end
end

-- ---------- jogo ----------
local function startGame()
  love.filesystem.setRequirePath(gameRoot .. "/?.lua;" .. gameRoot .. "/?/init.lua")
  for k in pairs(package.loaded) do if k:find("^nl_") then package.loaded[k] = nil end end
  game = require("nl_game")
  game.start(gameRoot, gameInfo)
  B.phase = "game"
end

local pending -- manifesto da versão nova
function love.load(args)
  love.filesystem.createDirectory("updates")
  gameRoot, gameInfo = pickRoot()
  B.t0 = love.timer.getTime()
  local offline = false
  for _, a in ipairs(args or {}) do if a == "--offline" then offline = true end if a:find("^%-%-manifest=") then MANIFEST = a:sub(12) end end
  if os.getenv("NL_MANIFEST") then MANIFEST = os.getenv("NL_MANIFEST") end
  if offline or os.getenv("NL_NO_UPDATE") then startGame(); return end
  love.filesystem.remove("updates/manifest.json")
  startFetch(MANIFEST, "updates/manifest.json", 10)
end

local function finishDownload(m)
  local part = "updates/NewLife-" .. m.v .. ".love.part"
  local data = love.filesystem.read(part)
  if not data or #data ~= m.size then return false, "tamanho diferente" end
  local h = love.data.encode("string", "hex", love.data.hash("sha256", data))
  if h:lower() ~= m.sha256:lower() then return false, "SHA-256 diferente" end
  -- confere se é um .love com o jogo dentro antes de trocar
  local final = "updates/NewLife-" .. m.v .. ".love"
  love.filesystem.write(final, data)
  love.filesystem.remove(part)
  if not love.filesystem.mount(final, "chk") then love.filesystem.remove(final); return false, "arquivo inválido" end
  local good = love.filesystem.getInfo("chk/game/nl_game.lua") ~= nil and love.filesystem.getInfo("chk/main.lua") ~= nil
  love.filesystem.unmount(final)
  if not good then love.filesystem.remove(final); return false, "pacote incompleto" end
  love.filesystem.write("updates/NewLife-" .. m.v .. ".size", tostring(m.size))
  love.filesystem.write("updates/current.txt", m.v)
  cleanOld(m.v)
  return true
end

function love.update(dt)
  if B.phase == "game" then
    if game then
      game.repeatTick()
      game.update(dt)
    end
    -- download que continuou em segundo plano
    if B.bg then
      local r = fetchDone()
      if r then
        local ok = r.ok and finishDownload(B.bg)
        if ok then game.toast("Versão nova baixada. Ela abre na próxima vez que você entrar no jogo.", 6) end
        B.bg = nil
      end
    end
    return
  end
  if B.phase == "check" then
    local r = fetchDone()
    if r then
      local m = r.ok and manifest(love.filesystem.read("updates/manifest.json"))
      if m and vnum(m.v) > vnum(gameInfo.version) then
        pending = m
        B.phase = "download"; B.msg = "Baixando a versão nova…"; B.prog = 0
        love.filesystem.remove("updates/NewLife-" .. m.v .. ".love.part")
        local url = m.url or MANIFEST:gsub("NewLife%-love%.json$", "NewLife.love")
        startFetch(url, "updates/NewLife-" .. m.v .. ".love.part", 600)
      else startGame() end
    elseif love.timer.getTime() - B.t0 > 12 then startGame() end -- sem resposta: joga offline
  elseif B.phase == "download" then
    local info = love.filesystem.getInfo("updates/NewLife-" .. pending.v .. ".love.part")
    if info then B.prog = math.min(0.99, info.size / pending.size) end
    local r = fetchDone()
    if r then
      local ok, why = false, "sem conexão"
      if r.ok then ok, why = finishDownload(pending) end
      if ok then
        B.phase = "done"; B.prog = 1; B.msg = "Pronto! Abrindo a versão nova…"; B.doneT = love.timer.getTime()
      else
        love.filesystem.remove("updates/NewLife-" .. pending.v .. ".love.part")
        B.phase = "failed"; B.msg = "Não deu para baixar (" .. tostring(why) .. "). Abrindo a versão que você já tem."; B.doneT = love.timer.getTime()
      end
    end
  elseif B.phase == "done" then
    if love.timer.getTime() - B.doneT > 1.2 then love.event.quit("restart") end
  elseif B.phase == "failed" then
    if love.timer.getTime() - B.doneT > 2.5 then startGame() end
  end
end

-- anel de progresso (mesmo visual da tela de atualização do site e dos apps)
local function ring(cx, cy, r, p)
  lg.setLineWidth(11)
  lg.setColor(1, 1, 1, 0.14); lg.circle("line", cx, cy, r, 96)
  if p > 0 then
    local segs = math.max(2, math.floor(96 * p))
    local pts = {}
    for i = 0, segs do
      local a = -math.pi / 2 + 2 * math.pi * p * i / segs
      pts[#pts + 1] = cx + math.cos(a) * r; pts[#pts + 1] = cy + math.sin(a) * r
    end
    local t = p
    lg.setColor(1, 0.84 - 0.47 * t, 0.29 + 0.35 * t, 1)
    if B.phase == "done" then lg.setColor(0.23, 0.82, 0.54, 1) end
    lg.line(pts)
  end
  -- bolinha girando
  local a = love.timer.getTime() * 2
  lg.setColor(1, 1, 1, 1); lg.circle("fill", cx + math.cos(a) * r, cy + math.sin(a) * r, 5)
end
local fonts = {}
local function font(sz)
  if not fonts[sz] then
    local ok, f = pcall(lg.newFont, "game/fonts/Nunito-Bold.ttf", sz)
    fonts[sz] = ok and f or lg.newFont(sz)
  end
  return fonts[sz]
end
function love.draw()
  if B.phase == "game" then if game then game.draw() end return end
  lg.clear(0.13, 0.19, 0.37, 1)
  lg.setColor(1, 1, 1, 1)
  if B.phase == "check" then
    lg.setFont(font(44)); lg.printf("NewLife", 0, 170, 640, "center")
    lg.setFont(font(15)); lg.printf(B.msg, 0, 240, 640, "center")
    lg.setColor(1, 1, 1, 0.6); lg.printf("B: jogar sem esperar", 0, 440, 640, "center")
    return
  end
  ring(320, 175, 80, B.prog)
  lg.setColor(1, 1, 1, 1)
  lg.setFont(font(40)); lg.printf(math.floor(B.prog * 100 + 0.5) .. "%", 0, 152, 640, "center")
  lg.setFont(font(22)); lg.printf("Atualizando o NewLife", 0, 290, 640, "center")
  lg.setFont(font(14))
  lg.setColor(1, 1, 1, 0.85)
  lg.printf("Versão " .. tostring(pending and pending.v or "") .. " · seu progresso está salvo", 0, 324, 640, "center")
  lg.printf(B.msg, 40, 352, 560, "center")
  if B.phase == "download" then lg.setColor(1, 1, 1, 0.6); lg.printf("B: jogar agora (a versão nova abre na próxima vez)", 0, 440, 640, "center") end
end

-- ---------- entrada ----------
local GP = { dpup = "up", dpdown = "down", dpleft = "left", dpright = "right", a = "a", b = "b", x = "x", y = "y", start = "start", back = "select", leftshoulder = "l1", rightshoulder = "r1", guide = "select" }
-- botões que o ArkOS manda como teclas (gptokeyb) ou teclado do PC
local KEYS = { up = "up", down = "down", left = "left", right = "right", ["return"] = "a", kpenter = "a", z = "a", space = "y", escape = "b", backspace = "b", x = "b", tab = "start", m = "start", f = "x", q = "l1", e = "r1", pageup = "l2", pagedown = "r2", f1 = "select", rshift = "select" }
local selectDown, startDown = false, false
local function skip()
  -- B na tela de busca/baixa: joga já (a baixa continua e vale na próxima vez)
  if B.phase == "check" then startGame()
  elseif B.phase == "download" then B.bg = pending; startGame() end
end
local function act(a, down)
  if a == "select" then selectDown = down end
  if a == "start" then startDown = down end
  if selectDown and startDown then love.event.quit(); return end
  if B.phase ~= "game" then if down and a == "b" then skip() end return end
  if not game then return end
  if down then game.press(a) else game.release(a) end
end
function love.gamepadpressed(_, b) local a = GP[b]; if a then act(a, true) end end
function love.gamepadreleased(_, b) local a = GP[b]; if a then act(a, false) end end
-- gatilhos e analógicos
local axisState = {}
function love.gamepadaxis(_, axis, v)
  local function edge(name, on, a)
    if on and not axisState[name] then axisState[name] = true; act(a, true)
    elseif not on and axisState[name] then axisState[name] = false; act(a, false) end
  end
  if axis == "triggerleft" then edge("tl", v > 0.5, "l2")
  elseif axis == "triggerright" then edge("tr", v > 0.5, "r2")
  elseif axis == "lefty" then edge("ly-", v < -0.6, "up"); edge("ly+", v > 0.6, "down")
  elseif axis == "leftx" then edge("lx-", v < -0.6, "left"); edge("lx+", v > 0.6, "right")
  elseif axis == "righty" then B.rightY = v end
end
-- controles sem mapeamento de gamepad (joystick cru do RK3326)
function love.joystickpressed(j, b)
  if j:isGamepad() then return end
  local map = { [1] = "a", [2] = "b", [3] = "x", [4] = "y", [5] = "l1", [6] = "r1", [7] = "l2", [8] = "r2", [9] = "select", [10] = "start" }
  local a = map[b]; if a then act(a, true) end
end
function love.joystickreleased(j, b)
  if j:isGamepad() then return end
  local map = { [1] = "a", [2] = "b", [3] = "x", [4] = "y", [5] = "l1", [6] = "r1", [7] = "l2", [8] = "r2", [9] = "select", [10] = "start" }
  local a = map[b]; if a then act(a, false) end
end
function love.joystickhat(j, hat, d)
  if j:isGamepad() then return end
  for _, k in ipairs({ "up", "down", "left", "right" }) do act(k, false) end
  if d:find("u") then act("up", true) end
  if d:find("d") then act("down", true) end
  if d:find("l") then act("left", true) end
  if d:find("r") then act("right", true) end
end
function love.keypressed(k)
  if B.phase == "game" and game and game.key(k) then return end
  local a = KEYS[k]; if a then act(a, true) end
end
function love.keyreleased(k) local a = KEYS[k]; if a then act(a, false) end end
function love.textinput(t) if B.phase == "game" and game then game.textinput(t) end end
function love.visible(v) if game and B.phase == "game" then game.visibility(not v) end end
function love.focus(f) if game and B.phase == "game" then game.visibility(not f) end end
function love.quit() if game and B.phase == "game" then pcall(game.visibility, true) end return false end

-- rolagem contínua pelo analógico direito
local oldUpdate = love.update
love.update = function(dt)
  oldUpdate(dt)
  if B.rightY and math.abs(B.rightY) > 0.25 and game and B.phase == "game" then
    require("nl_ui").scrollBy(B.rightY * 900 * dt)
  end
end

-- ---------- teste automático (só no PC): NL_AUTOTEST=roteiro.lua ----------
-- o roteiro usa wait(s), press(botão, n), shot(nome), phase(), game() e quit(); os prints vão para o diretório de save
do
  local path = os.getenv("NL_AUTOTEST")
  if path then
    local f = assert(io.open(path, "rb")); local src = f:read("*a"); f:close()
    local waitT = 0
    local env = setmetatable({}, { __index = _G })
    env.wait = function(s) waitT = s or 0; coroutine.yield() end
    env.press = function(a, n) for _ = 1, (n or 1) do act(a, true); env.wait(0.05); act(a, false); env.wait(0.15) end end
    env.shot = function(name) love.graphics.captureScreenshot(name .. ".png"); env.wait(0.3) end
    env.phase = function() return B.phase end
    env.game = function() return game end
    env.quit = function(c) love.event.quit(c or 0); coroutine.yield() end
    local co = coroutine.create(setfenv(assert(loadstring(src, "autotest")), env))
    local up = love.update
    love.update = function(dt)
      up(dt)
      if coroutine.status(co) ~= "dead" then
        waitT = waitT - dt
        if waitT <= 0 then
          local ok, e = coroutine.resume(co)
          if not ok then print("AUTOTEST: " .. tostring(e)); love.event.quit(1) end
        end
      end
    end
  end
end
