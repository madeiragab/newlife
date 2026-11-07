-- Telas do console: escolhe a camada de cima (jogo, painel, modal, minijogo, início, morte), monta as
-- regiões com rolagem, desenha e cuida do foco pelo controle (direcional, A, B, L1/R1, START...).
local L = require("nl_layout")
local Svg = require("nl_svg")
local json = require("nl_json")
local lg = love.graphics
local U = {}
local floor, max, min, abs = math.floor, math.max, math.min, math.abs
local W, H = 640, 480

-- ---------- tema ----------
local function rgb(h) return Svg.color(h) end
local THEMES = {
  dark = { bg = rgb("#0E0C1D"), text = rgb("#F1EEFF"), dim = rgb("#A39DC0"), btn = rgb("#2A2550"), card = rgb("#17142B"), field = rgb("#221E3B"),
    line = rgb("#3A3460"), track = rgb("#2C2748"), accent = rgb("#FFD54A"), focus = rgb("#FFD54A"), panel = rgb("#141127"), shade = { 0, 0, 0, 0.62 } },
  light = { bg = rgb("#F4F6FB"), text = rgb("#19243A"), dim = rgb("#5A6680"), btn = rgb("#E3E9F7"), card = rgb("#FFFFFF"), field = rgb("#FFFFFF"),
    line = rgb("#C9D2E6"), track = rgb("#DCE3F2"), accent = rgb("#2E6BFF"), focus = rgb("#FF5FA2"), panel = rgb("#EEF2FA"), shade = { 0, 0, 0, 0.45 } },
}
local Theme = THEMES.dark
U.theme = function() return Theme end

-- ---------- fontes ----------
local Fonts = { cache = {} }
local FONT_R, FONT_B, FONT_E
function Fonts.get(sz, bold)
  local k = sz * 2 + (bold and 1 or 0)
  local f = Fonts.cache[k]
  if f then return f end
  local ok
  ok, f = pcall(lg.newFont, bold and FONT_B or FONT_R, sz)
  if not ok then f = lg.newFont(sz) end
  if FONT_E then
    local okE, e = pcall(lg.newFont, FONT_E, sz)
    if okE then f:setFallbacks(e) end
  end
  Fonts.cache[k] = f
  return f
end
U.fonts = Fonts

-- ---------- SVG: textos, árvores e imagens em cache ----------
local svgStr, svgTree, svgImg = {}, {}, {}
local svgUse, svgClock = {}, 0
local svgNeed = {}
local rasterBudget = 0
local function svgAspect(id)
  local t = svgTree[id]
  if t == nil then
    local s = svgStr[id]
    if not s then return nil end
    local ok, tr = pcall(Svg.load, s)
    t = ok and tr or false
    svgTree[id] = t
  end
  if not t then return 1 end
  return Svg.aspect(t)
end
function U.addSvg(id, s)
  id = tonumber(id); svgStr[id] = s; svgTree[id] = nil
end
function U.missingSvgs()
  local ids = {}
  for id in pairs(svgNeed) do ids[#ids + 1] = id end
  svgNeed = {}
  return ids
end
local function evict()
  -- mantém no máximo ~260 imagens e ~700 textos (o console tem 1 GB de RAM)
  local n = 0
  for _ in pairs(svgImg) do n = n + 1 end
  if n > 260 then
    local list = {}
    for k in pairs(svgImg) do list[#list + 1] = k end
    table.sort(list, function(a, b) return (svgUse[a] or 0) < (svgUse[b] or 0) end)
    for i = 1, n - 200 do local k = list[i]; svgImg[k]:release(); svgImg[k] = nil; svgUse[k] = nil end
  end
  local m = 0
  for _ in pairs(svgStr) do m = m + 1 end
  if m > 700 then
    local used = {}
    for k in pairs(svgImg) do used[tonumber(k:match("^(%d+)"))] = true end
    local list = {}
    for id in pairs(svgStr) do if not used[id] then list[#list + 1] = id end end
    table.sort(list)
    for i = 1, m - 560 do local id = list[i]; if id then svgStr[id] = nil; svgTree[id] = nil end end
  end
end
local function svgImage(id, w, h)
  local key = id .. "@" .. w .. "x" .. h
  local img = svgImg[key]
  svgClock = svgClock + 1
  if img then svgUse[key] = svgClock; return img end
  if not svgStr[id] then svgNeed[id] = true; return nil end
  if rasterBudget <= 0 then return nil end
  local t0 = love.timer.getTime()
  svgAspect(id)
  local t = svgTree[id]
  if not t then return nil end
  local ok, c = pcall(Svg.rasterize, t, w, h, Theme.text)
  rasterBudget = rasterBudget - (love.timer.getTime() - t0)
  if not ok then print("svg " .. id .. ": " .. tostring(c)); svgTree[id] = false; return nil end
  svgImg[key] = c; svgUse[key] = svgClock
  return c
end

function U.init(fontDir)
  FONT_R = fontDir .. "/Nunito-Regular.ttf"
  FONT_B = fontDir .. "/Nunito-Bold.ttf"
  FONT_E = fontDir .. "/NotoEmoji-Regular.ttf"
  if not love.filesystem.getInfo(FONT_B) then FONT_B = FONT_R end
  if not love.filesystem.getInfo(FONT_E) then FONT_E = nil end
  Svg.setFontProvider(function(sz, bold) return Fonts.get(min(40, sz), bold) end)
  L.init(Fonts, Theme, svgAspect)
end

-- ---------- vista -> camadas ----------
local view
local layers = {}     -- {id, kind, regions = {...}}
local focusNid = 0    -- nid focado (do JS)
local focusPseudo = nil -- região de leitura focada (sem botões)
local lastTop = nil
U.toast = nil

local function byId(n, id)
  if type(n) ~= "table" or n[1] == "svg" then return nil end
  if n[7] == id then return n end
  for i = 8, #n do local r = byId(n[i], id); if r then return r end end
  return nil
end
U.byId = function(id) return view and byId(view, id) end
local function firstWithClass(n, c)
  if type(n) ~= "table" or n[1] == "svg" then return nil end
  if L.cls(n, c) then return n end
  for i = 8, #n do local r = firstWithClass(n[i], c); if r then return r end end
  return nil
end

-- região: {x,y,w,h, scroll, contentH, ops, foc, id, scrollable}
local regionScroll = {} -- rolagem guardada por id de região
local function region(id, x, y, w, h, node, opts)
  opts = opts or {}
  local out = { ops = {}, foc = {} }
  local st = L.rootStyle()
  if node then
    st = L.childStyle(node, opts.parentSt or st)
    st.align = opts.align or st.align
    local pad = opts.pad or 8
    local _, ch = 0, 0
    if opts.asChildren then
      -- desenha os filhos sem a decoração do próprio nó
      local tmp = { node[1], node[2], node[3] == "i" and "b" or node[3], 0, "", json.null, node[7] }
      for i = 8, #node do tmp[#tmp + 1] = node[i] end
      _, ch = L.block(tmp, st, pad, pad, w - pad * 2, out)
    else
      _, ch = L.block(node, st, pad, pad, w - pad * 2, out)
    end
    out.contentH = ch + pad * 2
  else out.contentH = 0 end
  local r = { id = id, x = x, y = y, w = w, h = h, ops = out.ops, foc = out.foc, contentH = out.contentH, scrollable = opts.scroll ~= false, bg = opts.bg, box = opts.box }
  r.maxScroll = r.scrollable and max(0, r.contentH - h) or 0
  if opts.fitH then r.h = min(h, r.contentH); r.maxScroll = r.scrollable and max(0, r.contentH - r.h) or 0 end
  r.scroll = min(regionScroll[id] or 0, r.maxScroll)
  return r
end

-- monta as camadas a partir da vista
local function build()
  layers = {}
  if not view then return end
  local body = view
  local bst = type(body[6]) == "table" and body[6] or {}
  local tname = U.themeName or ""
  if tname:find("light") or tname:find("claro") then Theme = THEMES.light else Theme = THEMES.dark end
  local bg = L.color(bst.bg)
  if bg then Theme.bg = bg end
  L.setTheme(Theme)
  for i = 8, #body do
    local n = body[i]
    if type(n) == "table" and n[1] ~= "svg" then
      local id = n[7]
      if id == "app" then
        local lay = { id = "app", kind = "app", regions = {} }
        local y = 0
        local news = byId(n, "newsBar")
        if news then lay.regions[#lay.regions + 1] = region("newsBar", 0, 0, W, 24, news, { scroll = false, pad = 2 }); y = 24 end
        local hdr = byId(n, "hdr")
        if hdr then
          local r = region("hdr", 0, y, W, 60, hdr, { scroll = false, pad = 4, fitH = true })
          lay.regions[#lay.regions + 1] = r; y = y + r.h
        end
        local nav = byId(n, "nav")
        local navR
        if nav then
          navR = region("nav", 0, 0, W, 70, nav, { scroll = false, pad = 4, fitH = true })
          navR.y = H - navR.h
        end
        local bottom = navR and navR.y or H
        local palco = byId(n, "palco")
        local colW = 236
        if palco then
          local pal = { id = "palco", kind = "palco", x = 0, y = y, w = colW, h = bottom - y, node = palco }
          -- cena de fundo e figura
          local cena = byId(palco, "cena")
          local fig = byId(palco, "fig")
          local ops, foc = {}, {}
          local figH = min(170, pal.h - 120)
          local function svgIn(node)
            if not node then return nil end
            for k = 8, #node do local c = node[k]; if type(c) == "table" and c[1] == "svg" then return c end end
          end
          local sc = svgIn(cena)
          if sc then ops[#ops + 1] = { k = "svg", x = 0, y = 0, w = colW, h = figH, id = sc[7], cover = true } end
          local sf = svgIn(fig)
          if sf then
            local asp = svgAspect(sf[7]) or 0.8
            local fh = figH - 6
            local fw = floor(fh * asp)
            ops[#ops + 1] = { k = "svg", x = floor((colW - fw) / 2), y = 3, w = fw, h = fh, id = sf[7] }
            if fig[2] ~= 0 then foc[#foc + 1] = { x = floor((colW - fw) / 2), y = 3, w = fw, h = fh, nid = fig[2], n = fig } end
          end
          local dir = firstWithClass(palco, "palco-dir")
          local r = region("palcoDir", 0, y + figH, colW, bottom - y - figH, dir, { pad = 4 })
          lay.regions[#lay.regions + 1] = { id = "palcoTop", x = 0, y = y, w = colW, h = figH, ops = ops, foc = foc, contentH = figH, scroll = 0, maxScroll = 0, bg = Theme.panel }
          lay.regions[#lay.regions + 1] = r
        end
        local log = byId(n, "log")
        if log then
          local x0 = palco and colW + 2 or 0
          local r = region("log", x0, y, W - x0, bottom - y, log, { pad = 6, asChildren = true })
          r.reader = true
          lay.regions[#lay.regions + 1] = r
        end
        if navR then lay.regions[#lay.regions + 1] = navR end
        layers[#layers + 1] = lay
      elseif id == "sheetWrap" then
        local lay = { id = id, kind = "sheet", regions = {}, modal = true }
        local sheet = firstWithClass(n, "sheet") or n
        local head = firstWithClass(sheet, "sheet-head")
        local y = 0
        if head then local r = region("sheetHead", 0, 0, W, 64, head, { scroll = false, pad = 4, fitH = true }); r.bg = Theme.panel; lay.regions[#lay.regions + 1] = r; y = r.h end
        local tools = byId(sheet, "sheetTools")
        if tools then local r = region("sheetTools", 0, y, W, 90, tools, { scroll = false, pad = 4, fitH = true }); lay.regions[#lay.regions + 1] = r; y = y + r.h end
        local nav = byId(sheet, "sheetNav")
        local navR
        if nav then navR = region("sheetNav", 0, 0, W, 64, nav, { scroll = false, pad = 3, fitH = true }); navR.y = H - navR.h; navR.bg = Theme.panel end
        local body2 = byId(sheet, "sheetBody")
        if body2 then local r = region("sheetBody", 0, y, W, (navR and navR.y or H) - y, body2, { pad = 8 }); r.reader = true; lay.regions[#lay.regions + 1] = r end
        if navR then lay.regions[#lay.regions + 1] = navR end
        layers[#layers + 1] = lay
      elseif id == "modalWrap" or id == "gameWrap" then
        local inner = byId(n, id == "modalWrap" and "modal" or "game") or n
        local bw = id == "gameWrap" and 624 or 580
        local r = region(inner[7] ~= "" and inner[7] or id, floor((W - bw) / 2), 0, bw, H - 24, inner, { pad = 12, fitH = true, asChildren = true })
        r.y = floor((H - r.h) / 2); r.box = Theme.card; r.reader = true
        layers[#layers + 1] = { id = id, kind = id == "gameWrap" and "game" or "modal", regions = { r }, modal = true, shade = true }
      elseif id == "err" then
        U.errText = L.textOf(n)
      elseif id == "splash" then
        local r = region("splash", 0, 0, W, H, n, { scroll = false, pad = 0, align = "center" })
        r.bg = L.color(type(n[6]) == "table" and n[6].bg) or Theme.bg
        -- centraliza na vertical
        local off = max(0, floor((H - r.contentH) / 2))
        for _, op in ipairs(r.ops) do op.y = op.y + off end
        layers[#layers + 1] = { id = id, kind = "splash", regions = { r }, modal = true }
      else
        -- telas cheias (início, morte, atualização) e qualquer camada nova que o jogo criar
        local r = region(id ~= "" and id or ("layer" .. i), 0, 0, W, H, n, { pad = 10 })
        r.bg = L.color(type(n[6]) == "table" and n[6].bg) or Theme.bg
        r.reader = true
        local small = r.contentH < 140 and #r.foc == 0
        if small then
          -- aviso pequeno (toast): fica em cima, sem pegar o foco
          r.h = r.contentH; r.y = 6; r.x = 40; r.w = W - 80; r.box = Theme.card; r.bg = nil
          layers[#layers + 1] = { id = id, kind = "toast", regions = { r } }
        else
          layers[#layers + 1] = { id = id, kind = "full", regions = { r }, modal = true }
        end
      end
    end
  end
end

-- camada que recebe o controle
local function topLayer()
  for i = #layers, 1, -1 do
    local l = layers[i]
    if l.kind ~= "toast" then return l end
  end
end
U.topLayer = topLayer

-- todos os focáveis da camada, em coordenadas de tela
local function focusList(lay)
  local list = {}
  if not lay then return list end
  for _, r in ipairs(lay.regions) do
    for _, f in ipairs(r.foc) do
      list[#list + 1] = { f = f, r = r, x = r.x + f.x, y = r.y + f.y - (r.scroll or 0), w = f.w, h = f.h, nid = f.nid }
    end
    if r.reader and r.maxScroll > 0 and #r.foc == 0 then
      list[#list + 1] = { pseudo = r, r = r, x = r.x, y = r.y, w = r.w, h = r.h, nid = -1 }
    end
  end
  return list
end
local function current(list)
  for _, e in ipairs(list) do
    if focusPseudo and e.pseudo == focusPseudo then return e end
    if not focusPseudo and e.nid == focusNid and e.nid > 0 then return e end
  end
end
U.current = function() return current(focusList(topLayer())) end

local function ensureVisible(e)
  local r = e.r
  if not r or r.maxScroll <= 0 or e.pseudo then return end
  local top = e.f.y
  local bot = e.f.y + e.f.h
  if top - r.scroll < 4 then r.scroll = max(0, top - 8)
  elseif bot - r.scroll > r.h - 4 then r.scroll = min(r.maxScroll, bot - r.h + 8) end
  regionScroll[r.id] = r.scroll
end

local function setFocus(e)
  if not e then return end
  if e.pseudo then focusPseudo = e.pseudo; focusNid = 0 else focusPseudo = nil; focusNid = e.nid; ensureVisible(e) end
  U.onFocus(e)
end

-- primeiro foco de uma camada nova: o botão principal
local PREF = { "nAge", "stRand", "stCont", "mgOk", "dNew" }
local function defaultFocus(lay, list)
  if #list == 0 then return nil end
  if lay.kind == "app" then
    for _, e in ipairs(list) do if e.f.n and e.f.n[7] == "nAge" then return e end end
  end
  if lay.kind == "modal" then
    -- primeira escolha do modal
    for _, e in ipairs(list) do if e.f.n and not e.f.dis and (L.cls(e.f.n, "btn")) then return e end end
  end
  if lay.kind == "sheet" then
    for _, e in ipairs(list) do if e.r.id == "sheetBody" and not e.pseudo then return e end end
  end
  for _, id in ipairs(PREF) do for _, e in ipairs(list) do if e.f.n and e.f.n[7] == id then return e end end end
  for _, e in ipairs(list) do if not e.pseudo and not e.f.dis then return e end end
  return list[1]
end

function U.setView(v, theme)
  view = v
  U.themeName = theme
  local prevTop = lastTop
  build()
  local lay = topLayer()
  lastTop = lay and (lay.id .. ":" .. lay.kind) or nil
  local list = focusList(lay)
  local cur = current(list)
  if lastTop ~= prevTop or not cur then
    if lastTop ~= prevTop then focusPseudo = nil end
    -- tenta manter o mesmo nid; senão o foco padrão
    if not cur then
      local d = defaultFocus(lay or {}, list)
      if d then setFocus(d) end
    end
  else
    ensureVisible(cur)
  end
end

-- foco pedido pelo JS (el.focus())
function U.focusNid(n)
  local list = focusList(topLayer())
  for _, e in ipairs(list) do if e.nid == n then setFocus(e); return true end end
  focusNid = n
end

-- rolagem pedida pelo JS
function U.scrollOp(o)
  for _, lay in ipairs(layers) do
    for _, r in ipairs(lay.regions) do
      if o.t == "scrollSet" and (r.id == o.id or (o.id == "" and false)) then
        r.scroll = min(r.maxScroll, max(0, o.v or 0)); regionScroll[r.id] = r.scroll
      elseif o.t == "scrollBy" and r.id == o.id then
        r.scroll = min(r.maxScroll, max(0, r.scroll + (o.d or 0))); regionScroll[r.id] = r.scroll
      elseif o.t == "scrollTo" then
        if r.id == o.id then
          r.scroll = 0; regionScroll[r.id] = 0
        else
          for _, f in ipairs(r.foc) do if f.nid == o.n then
            local want = o.start and f.y - 4 or f.y - floor(r.h / 3)
            r.scroll = min(r.maxScroll, max(0, want)); regionScroll[r.id] = r.scroll
          end end
          -- seções (sheetSec*) não são focáveis: procura pelo id no layout não dá; usa o próximo foco depois
        end
      end
    end
  end
  if o.t == "scrollSet" and not next(layers) then regionScroll[o.id] = o.v end
  if o.t == "scrollSet" then regionScroll[o.id] = o.v end
end

-- estado de rolagem para o JS (scrollTop / scrollHeight)
function U.scrollState()
  local t = {}
  for _, lay in ipairs(layers) do
    for _, r in ipairs(lay.regions) do
      if r.id == "log" or r.id == "sheetBody" or r.id == "modal" or r.id == "game" then
        t[#t + 1] = { id = r.id, top = floor(r.scroll), h = floor(r.contentH), ch = floor(r.h) }
      end
    end
  end
  return t
end

-- ---------- navegação ----------
function U.move(dx, dy)
  local lay = topLayer()
  local list = focusList(lay)
  local cur = current(list)
  if not cur then local d = defaultFocus(lay or {}, list); if d then setFocus(d) end return end
  -- região de leitura focada: cima/baixo rolam até a borda
  if cur.pseudo and dy ~= 0 then
    local r = cur.pseudo
    local before = r.scroll
    r.scroll = min(r.maxScroll, max(0, r.scroll + dy * 60)); regionScroll[r.id] = r.scroll
    if r.scroll ~= before then return end
  end
  -- dentro de uma região com rolagem: se o próximo foco está longe, rola primeiro (lê textos longos)
  local cx, cy = cur.x + cur.w / 2, cur.y + cur.h / 2
  local best, bestScore
  for _, e in ipairs(list) do
    if e ~= cur then
      local ex, ey = e.x + e.w / 2, e.y + e.h / 2
      local ok, main, side
      if dy > 0 then ok = e.y >= cur.y + cur.h - 4 or (ey > cy + 4 and e.y > cur.y); main = e.y - (cur.y + cur.h); side = abs(ex - cx)
      elseif dy < 0 then ok = e.y + e.h <= cur.y + 4 or (ey < cy - 4 and e.y + e.h < cur.y + cur.h); main = cur.y - (e.y + e.h); side = abs(ex - cx)
      elseif dx > 0 then ok = e.x >= cur.x + cur.w - 4 or (ex > cx + 4 and abs(ey - cy) < max(cur.h, e.h)); main = e.x - (cur.x + cur.w); side = abs(ey - cy)
      else ok = e.x + e.w <= cur.x + 4 or (ex < cx - 4 and abs(ey - cy) < max(cur.h, e.h)); main = cur.x - (e.x + e.w); side = abs(ey - cy) end
      if ok then
        -- sobreposição no eixo de lado conta como alinhado
        local overlap
        if dy ~= 0 then overlap = min(cur.x + cur.w, e.x + e.w) - max(cur.x, e.x) else overlap = min(cur.y + cur.h, e.y + e.h) - max(cur.y, e.y) end
        if overlap > 0 then side = 0 end
        local score = max(0, main) + side * (dy ~= 0 and 1.6 or 2.5)
        if e.r ~= cur.r then score = score + 30 end
        if not bestScore or score < bestScore then best, bestScore = e, score end
      end
    end
  end
  local r = cur.r
  if dy ~= 0 and r and r.maxScroll > 0 and not cur.pseudo then
    -- o próximo está fora da vista? então rola um pedaço
    local nextVisible = best and best.r == r and best.y >= r.y - 2 and best.y + best.h <= r.y + r.h + 2
    local canScroll = (dy > 0 and r.scroll < r.maxScroll) or (dy < 0 and r.scroll > 0)
    if canScroll and (not best or (best.r == r and not nextVisible and abs(best.y - cur.y) > r.h * 0.6) or best.r ~= r) then
      local step = floor(r.h * 0.55)
      if best and best.r == r then
        local dist = dy > 0 and (best.y + best.h - (r.y + r.h)) or (r.y - best.y)
        step = min(step, max(24, dist + 8))
      end
      r.scroll = min(r.maxScroll, max(0, r.scroll + dy * step)); regionScroll[r.id] = r.scroll
      -- o foco atual saiu da tela: passa para o primeiro visível na direção
      local top, bot = cur.f.y - r.scroll, cur.f.y + cur.f.h - r.scroll
      if bot < 0 or top > r.h then
        local pick
        for _, e in ipairs(focusList(lay)) do
          if e.r == r and not e.pseudo and e.y >= r.y and e.y + e.h <= r.y + r.h then
            if not pick or (dy > 0 and e.y < pick.y) or (dy < 0 and e.y > pick.y) then pick = e end
          end
        end
        if pick then focusNid = pick.nid; focusPseudo = nil; U.onFocus(pick) end
      end
      return
    end
  end
  if best then setFocus(best) end
end

function U.scrollBy(d)
  -- L2/R2 e analógico direito: rola a região focada (ou a principal)
  local lay = topLayer()
  local list = focusList(lay)
  local cur = current(list)
  local r = cur and cur.r
  if not r or r.maxScroll <= 0 then
    for _, rr in ipairs(lay and lay.regions or {}) do if rr.maxScroll > 0 then r = rr end end
  end
  if not r or r.maxScroll <= 0 then return end
  r.scroll = min(r.maxScroll, max(0, r.scroll + d)); regionScroll[r.id] = r.scroll
  if cur and cur.r == r and not cur.pseudo then
    local top, bot = cur.f.y - r.scroll, cur.f.y + cur.f.h - r.scroll
    if bot < 0 or top > r.h then
      for _, e in ipairs(focusList(lay)) do
        if e.r == r and not e.pseudo and e.y >= r.y and e.y + e.h <= r.y + r.h then focusNid = e.nid; break end
      end
    end
  end
end

function U.focusedEntry() return current(focusList(topLayer())) end
function U.findById(id)
  for _, e in ipairs(focusList(topLayer())) do if e.f.n and e.f.n[7] == id then return e end end
end
function U.findAny(id)
  for _, lay in ipairs(layers) do
    for _, r in ipairs(lay.regions) do for _, f in ipairs(r.foc) do if f.n and f.n[7] == id then return f end end end
  end
end
-- botões cujo texto bate com um padrão (para B = "Voltar/Cancelar" num modal)
function U.findByText(pat)
  for _, e in ipairs(focusList(topLayer())) do
    if e.f.n and not e.pseudo then
      local t = L.textOf(e.f.n):gsub("^%s+", ""):gsub("%s+$", "")
      if t:lower():find(pat) then return e end
    end
  end
end
function U.tabs(id)
  local list = {}
  for _, lay in ipairs(layers) do for _, r in ipairs(lay.regions) do if r.id == id then for _, f in ipairs(r.foc) do list[#list + 1] = f end end end end
  table.sort(list, function(a, b) return a.y < b.y or (a.y == b.y and a.x < b.x) end)
  return list
end

-- ---------- desenho ----------
local function setC(c, a) if c then lg.setColor(c[1], c[2], c[3], (c[4] or 1) * (a or 1)) end end
local function drawOps(r, alpha)
  local sc = r.scroll or 0
  local top, bot = sc - 40, sc + r.h + 40
  for _, op in ipairs(r.ops) do
    local oy = op.y
    local oh = op.h or 24
    if oy + oh >= top and oy <= bot then
      local k = op.k
      if k == "rect" then
        if op.c then setC(op.c, alpha); lg.rectangle("fill", op.x, op.y, op.w, op.h, op.r or 0, op.r or 0) end
        if op.bc then setC(op.bc, alpha); lg.setLineWidth(1); lg.rectangle("line", op.x + 0.5, op.y + 0.5, op.w - 1, op.h - 1, op.r or 0, op.r or 0) end
      elseif k == "text" then
        setC(op.c or Theme.text, alpha); lg.setFont(op.font)
        if op.clip then
          local sx, sy, sw, sh = lg.getScissor()
          lg.intersectScissor(r.x + op.x, r.y + op.y - sc, op.clip, op.font:getHeight() + 2)
          lg.print(op.s, op.x, op.y)
          lg.setScissor(sx, sy, sw, sh)
        else lg.print(op.s, op.x, op.y) end
      elseif k == "svg" then
        local img = svgImage(op.id, op.w, op.h)
        if img then lg.setColor(1, 1, 1, alpha or 1); lg.draw(img, op.x, op.y)
        else lg.setColor(1, 1, 1, 0.06); lg.rectangle("fill", op.x, op.y, op.w, op.h, 4, 4) end
      elseif k == "dim" then
        lg.setColor(Theme.bg[1], Theme.bg[2], Theme.bg[3], 0.5); lg.rectangle("fill", op.x, op.y, op.w, op.h, op.r or 0, op.r or 0)
      end
    end
  end
end

local function drawRegion(r, focus, alpha)
  lg.push()
  if r.box then
    setC(r.box, alpha); lg.rectangle("fill", r.x - 2, r.y - 2, r.w + 4, r.h + 4, 14, 14)
    setC(Theme.line, alpha); lg.setLineWidth(1); lg.rectangle("line", r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5, 14, 14)
  elseif r.bg then setC(r.bg, alpha); lg.rectangle("fill", r.x, r.y, r.w, r.h) end
  lg.setScissor(r.x, r.y, r.w, r.h)
  lg.translate(r.x, r.y - floor(r.scroll or 0))
  drawOps(r, alpha)
  if focus and focus.r == r and not focus.pseudo then
    local f = focus.f
    local t = love.timer.getTime()
    local a = 0.75 + 0.25 * math.sin(t * 5)
    setC(Theme.focus, a); lg.setLineWidth(3)
    lg.rectangle("line", f.x - 2, f.y - 2, f.w + 4, f.h + 4, 9, 9)
  end
  lg.pop()
  lg.setScissor()
  -- barra de rolagem
  if r.maxScroll > 0 then
    local trackH = r.h - 8
    local th = max(18, trackH * r.h / r.contentH)
    local ty = r.y + 4 + (trackH - th) * (r.scroll / r.maxScroll)
    setC(Theme.dim, 0.35 * (alpha or 1)); lg.rectangle("fill", r.x + r.w - 5, ty, 3, th, 2, 2)
    if focus and focus.pseudo == r then
      setC(Theme.focus, 0.9); lg.setLineWidth(2); lg.rectangle("line", r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6, 6)
    end
  end
end

function U.draw()
  rasterBudget = 0.012 -- até 12 ms por quadro desenhando rostos novos
  lg.clear(Theme.bg[1], Theme.bg[2], Theme.bg[3], 1)
  local top = topLayer()
  local focus = current(focusList(top))
  -- só desenha a partir da última camada que cobre a tela inteira
  local start = 1
  for i = #layers, 1, -1 do local k = layers[i].kind; if k == "app" or k == "full" or k == "sheet" or k == "splash" then start = i; break end end
  for i = start, #layers do
    local lay = layers[i]
    if lay.shade then lg.setColor(Theme.shade); lg.rectangle("fill", 0, 0, W, H) end
    for _, r in ipairs(lay.regions) do drawRegion(r, lay == top and focus or nil, 1) end
  end
  if U.errText and U.errText ~= "" and U.showErr then
    lg.setColor(0.5, 0.05, 0.1, 0.92); lg.rectangle("fill", 8, H - 70, W - 16, 62, 8, 8)
    lg.setColor(1, 1, 1, 1); lg.setFont(Fonts.get(12, false)); lg.printf(U.errText:sub(1, 300), 14, H - 66, W - 28)
  end
  evict()
end

return U
