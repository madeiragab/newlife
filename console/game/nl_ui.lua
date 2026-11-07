-- Pinta a lista de desenho que o layout.js monta (o CSS do jogo já foi resolvido lá) e cuida do foco e da rolagem
-- pelo controle. Itens: retângulos, gradientes, bordas, sombras, textos, SVGs, campos, recortes ('c') e rolagens ('sc').
local Svg = require("nl_svg")
local utf8 = require("utf8")
local lg = love.graphics
local U = {}
local floor, max, min, abs, sqrt, sin, cos, pi = math.floor, math.max, math.min, math.abs, math.sqrt, math.sin, math.cos, math.pi
local W, H = 640, 480

-- ---------- tema (só para as telas do próprio console: carregando, erro, teclado) ----------
local function rgb(h) return Svg.color(h) end
local THEMES = {
  dark = { bg = rgb("#0E0C1D"), text = rgb("#F1EEFF"), dim = rgb("#A39DC0"), btn = rgb("#2A2550"), card = rgb("#17142B"), field = rgb("#221E3B"),
    line = rgb("#3A3460"), track = rgb("#2C2748"), accent = rgb("#FFD54A"), focus = rgb("#FFD54A"), panel = rgb("#141127"), shade = { 0, 0, 0, 0.62 } },
}
local Theme = THEMES.dark
U.theme = function() return Theme end

-- ---------- fontes: as mesmas do metrics.json que o layout.js usou para medir ----------
local FONTDIR
local loadEmoji
local FILES = { n400 = "Nunito-400", n600 = "Nunito-600", n700 = "Nunito-700", n800 = "Nunito-800", f500 = "Fredoka-500", f600 = "Fredoka-600" }
local fcache = {}
local function rawFont(key, sz)
  local k = key .. "@" .. sz
  local f = fcache[k]
  if f then return f end
  local ok, nf = pcall(lg.newFont, FONTDIR .. "/" .. (FILES[key] or "Nunito-400") .. ".ttf", sz)
  f = ok and nf or lg.newFont(sz)
  fcache[k] = f
  return f
end
local function font(key, sz)
  sz = floor(sz * 2 + 0.5) / 2
  if sz < 4 then sz = 4 end
  local k = "F" .. key .. "@" .. sz
  local f = fcache[k]
  if f then return f end
  f = rawFont(key, sz)
  local fb = {}
  if key:sub(1, 1) == "f" then fb[#fb + 1] = rawFont(key == "f600" and "n600" or "n400", sz) end
  fb[#fb + 1] = rawFont("emo", sz)
  fb[#fb + 1] = rawFont("sym", sz)
  pcall(f.setFallbacks, f, unpack(fb))
  fcache[k] = f
  return f
end
FILES.emo = "NotoEmoji-Regular"
FILES.sym = "Symbols"
local Fonts = { get = function(sz, bold) return font(bold and "n800" or "n400", sz) end }
U.fonts = Fonts
U.font = font

-- ---------- SVG em cache ----------
local dirty = true
local svgStr, svgTree, svgImg, svgUse, svgClock, svgNeed = {}, {}, {}, {}, 0, {}
local rasterBudget = 0
local pendingRaster = false
function U.addSvg(id, s) id = tonumber(id); svgStr[id] = s; svgTree[id] = nil; dirty = true end
function U.missingSvgs() local ids = {}; for id in pairs(svgNeed) do ids[#ids + 1] = id end; svgNeed = {}; return ids end
local function evict()
  local n = 0
  for _ in pairs(svgImg) do n = n + 1 end
  if n > 300 then
    local list = {}
    for k in pairs(svgImg) do list[#list + 1] = k end
    table.sort(list, function(a, b) return (svgUse[a] or 0) < (svgUse[b] or 0) end)
    for i = 1, n - 220 do local k = list[i]; svgImg[k]:release(); svgImg[k] = nil; svgUse[k] = nil end
  end
  local m = 0
  for _ in pairs(svgStr) do m = m + 1 end
  if m > 900 then
    local used = {}
    for k in pairs(svgImg) do used[tonumber(k:match("^(%d+)"))] = true end
    local list = {}
    for id in pairs(svgStr) do if not used[id] then list[#list + 1] = id end end
    table.sort(list)
    for i = 1, m - 700 do local id = list[i]; if id then svgStr[id] = nil; svgTree[id] = nil end end
  end
end
local function svgImage(id, w, h, fit)
  w, h = max(1, floor(w + 0.5)), max(1, floor(h + 0.5))
  local key = id .. "@" .. w .. "x" .. h .. "f" .. (fit or 0)
  local img = svgImg[key]
  svgClock = svgClock + 1
  if img then svgUse[key] = svgClock; return img end
  if not svgStr[id] then if os.getenv('NL_DBG') then print('svg falta', id, type(id)) end svgNeed[id] = true; return nil end
  if rasterBudget <= 0 then pendingRaster = true; return nil end
  local t0 = love.timer.getTime()
  local t = svgTree[id]
  if t == nil then
    local ok, tr = pcall(Svg.load, svgStr[id])
    t = ok and tr or false
    if not ok then print("svg load " .. id .. ": " .. tostring(tr)) end
    svgTree[id] = t
  end
  if not t then return nil end
  local par = t.par
  if fit == 2 then t.par = "xMidYMid slice" elseif fit == 1 then t.par = "none" end
  local ok, c = pcall(Svg.rasterize, t, w, h, { 0, 0, 0, 1 })
  if os.getenv('NL_DBG') then print('svg rast', id, w, h, ok, c) end
  t.par = par
  rasterBudget = rasterBudget - (love.timer.getTime() - t0)
  if not ok then print("svg " .. id .. ": " .. tostring(c)); svgTree[id] = false; return nil end
  svgImg[key] = c; svgUse[key] = svgClock
  return c
end

function U.init(fontDir)
  FONTDIR = fontDir
  loadEmoji()
  Svg.setFontProvider(function(sz, bold) return font(bold and "n800" or "n400", min(40, sz)) end)
end

-- ---------- estado da vista ----------
local view               -- {d = itens, f = focáveis, L = camadas, r = retângulos}
local scroll = {}        -- [id] = {x, y}  (posição de rolagem de cada contêiner, guardada entre vistas)
local scInfo = {}        -- [id] = {x,y,w,h,sw,sh,vy,vx,parent,layer}
local focus = 0          -- nid focado
local entries = {}       -- focáveis da vista atual
local byNid = {}
local topLayer = 0       -- índice (0 = app) da camada que recebe o controle
U.lastError = nil

local function scrollOf(id) local s = scroll[id]; if not s then s = { x = 0, y = 0 }; scroll[id] = s end return s end
-- deslocamento de tela do conteúdo de um contêiner (soma das rolagens até a raiz)
local function offset(id)
  local ox, oy, n = 0, 0, 0
  while id and id >= 0 and n < 40 do
    local s = scroll[id]; if s then ox = ox - s.x; oy = oy - s.y end
    local i = scInfo[id]; id = i and i.parent or nil; n = n + 1
  end
  return ox, oy
end
local function clampScroll(id)
  local i, s = scInfo[id], scroll[id]
  if not i or not s then return end
  s.y = max(0, min(s.y, i.sh - i.h)); s.x = max(0, min(s.x, i.sw - i.w))
end
-- retângulo de tela de um focável e se ele está visível dentro dos contêineres
local function screenRect(e)
  local ox, oy = offset(e.sc)
  return e.x + ox, e.y + oy, e.w, e.h
end
local function visibleIn(e)
  local x, y, w, h = screenRect(e)
  local id = e.sc
  local n = 0
  while id and id >= 0 and n < 40 do
    local i = scInfo[id]; if not i then break end
    local px, py = offset(i.parent)
    local cx, cy = i.x + px, i.y + py
    if y + h <= cy + 1 or y >= cy + i.h - 1 or x + w <= cx + 1 or x >= cx + i.w - 1 then return false end
    id = i.parent; n = n + 1
  end
  return y < H and y + h > 0 and x < W and x + w > 0
end

-- ---------- vista nova ----------
function U.setView(v)
  view = v
  dirty = true
  scInfo = {}
  for _, it in ipairs(v.d or {}) do
    if it[1] == "sc" then
      local id = it[2]
      scInfo[id] = { x = it[3], y = it[4], w = it[5], h = it[6], sw = it[7], sh = it[8], vy = it[10] == 1, vx = it[11] == 1, parent = it[12], layer = it[13] or 0 }
      scrollOf(id); clampScroll(id)
    end
  end
  entries, byNid = {}, {}
  local nL = #(v.L or { "app" })
  topLayer = nL - 1
  for _, f in ipairs(v.f or {}) do
    local info = f[9] or {}
    local e = { nid = f[1], x = f[2], y = f[3], w = f[4], h = f[5], sc = f[6], fl = f[7], layer = f[8] or 0, id = info.id, pid = info.pid, tx = info.tx,
      ctl = info.ctl, ty = info.ty, data = info.x, dis = (f[7] % 4) >= 2 }
    entries[#entries + 1] = e
    byNid[e.nid] = e
  end
  if not byNid[focus] or byNid[focus].layer ~= topLayer then
    -- foco some ou mudou de camada: primeiro botão visível da camada de cima
    local best
    for _, e in ipairs(entries) do
      if e.layer == topLayer and visibleIn(e) and not e.dis then
        if not best then best = e end
      end
    end
    if not best then for _, e in ipairs(entries) do if e.layer == topLayer then best = e; break end end end
    local old = focus
    focus = best and best.nid or 0
    if focus ~= old and focus > 0 and U.onFocus then U.onFocus(best) end
  end
end
function U.kind() return view and view.L and view.L[topLayer + 1] or "app" end
function U.topLayer() return { kind = U.kind() } end

-- ---------- rolagem ----------
local function ensureVisible(e, margin)
  margin = margin or 10
  local id, n = e.sc, 0
  while id and id >= 0 and n < 40 do
    local i = scInfo[id]; if not i then break end
    local s = scrollOf(id)
    local x, y, w, h = screenRect(e)
    local px, py = offset(i.parent)
    local cy, cx = i.y + py, i.x + px
    if i.vy then
      if y < cy + margin then s.y = s.y - (cy + margin - y)
      elseif y + h > cy + i.h - margin then s.y = s.y + min(y + h - (cy + i.h - margin), y - (cy + margin)) end
    end
    if i.vx then
      if x < cx + margin then s.x = s.x - (cx + margin - x)
      elseif x + w > cx + i.w - margin then s.x = s.x + min(x + w - (cx + i.w - margin), x - (cx + margin)) end
    end
    clampScroll(id)
    id = i.parent; n = n + 1
  end
  dirty = true
end
-- contêiner que rola com L2/R2 ou na leitura: o do foco, senão o maior da camada de cima
local function mainScroller(prefer)
  local id = prefer
  while id and id >= 0 do
    local i = scInfo[id]
    if i and i.vy and i.sh > i.h + 2 then return id end
    id = i and i.parent or nil
  end
  local best, area = nil, 0
  for sid, i in pairs(scInfo) do
    if i.vy and i.sh > i.h + 2 and (i.layer or 0) == topLayer and i.w * i.h > area then best, area = sid, i.w * i.h end
  end
  return best
end
function U.scrollBy(d)
  local e = byNid[focus]
  local id = mainScroller(e and e.sc)
  if not id then return false end
  local s = scrollOf(id); local y0 = s.y
  s.y = s.y + d; clampScroll(id); dirty = true
  -- o foco acompanha: se saiu da tela, vai para o primeiro visível
  if e and not visibleIn(e) then
    for _, c in ipairs(entries) do if c.layer == topLayer and visibleIn(c) then focus = c.nid; if U.onFocus then U.onFocus(c) end break end end
  end
  return s.y ~= y0
end
function U.scrollOp(o)
  local id = o.n
  if o.t == "scrollTo" then
    local e = byNid[id]
    if not e and view and view.r and view.r[tostring(id)] then local r = view.r[tostring(id)]; e = { x = r[1], y = r[2], w = r[3], h = r[4], sc = r[5] } end
    if e then ensureVisible(e, 6) end
    return
  end
  if not scInfo[id] then
    -- o elemento não rola: tenta pelo id da raiz da página
    if o.id == "" or o.id == nil then return end
    return
  end
  local s = scrollOf(id)
  if o.t == "scrollSet" then if o.v then s.y = o.v end if o.x then s.x = o.x end
  elseif o.t == "scrollBy" then s.y = s.y + (o.d or 0) end
  clampScroll(id); dirty = true
end
function U.scrollState()
  local out = {}
  for id, s in pairs(scroll) do if scInfo[id] and id > 0 then out[#out + 1] = { id = id, top = floor(s.y + 0.5), left = floor(s.x + 0.5) } end end
  return out
end

-- ---------- foco ----------
function U.focusNid(n)
  local e = byNid[n]
  if not e then return end
  if focus ~= n then focus = n; if U.onFocus then U.onFocus(e) end end
  ensureVisible(e)
end
function U.focusedEntry() return byNid[focus] end
local function cands() local t = {}; for _, e in ipairs(entries) do if e.layer == topLayer then t[#t + 1] = e end end return t end
function U.move(dx, dy)
  local cur = byNid[focus]
  local list = cands()
  if #list == 0 then if dy ~= 0 then U.scrollBy(dy * 120) end return end
  if not cur or cur.layer ~= topLayer then U.focusNid(list[1].nid); return end
  local x0, y0, w0, h0 = screenRect(cur)
  local cx0, cy0 = x0 + w0 / 2, y0 + h0 / 2
  local best, bs
  for _, e in ipairs(list) do
    if e ~= cur then
      local x, y, w, h = screenRect(e)
      local cx, cy = x + w / 2, y + h / 2
      local ok, prim, ortho
      if dy > 0 then ok = y >= y0 + h0 - 4 or (cy > cy0 + 4 and y > y0 + 2); prim = max(0, y - (y0 + h0)); ortho = max(0, max(x, x0) - min(x + w, x0 + w0)) + abs(cx - cx0) * 0.05
      elseif dy < 0 then ok = y + h <= y0 + 4 or (cy < cy0 - 4 and y + h < y0 + h0 - 2); prim = max(0, y0 - (y + h)); ortho = max(0, max(x, x0) - min(x + w, x0 + w0)) + abs(cx - cx0) * 0.05
      elseif dx > 0 then ok = x >= x0 + w0 - 4 or (cx > cx0 + 4 and x > x0 + 2); prim = max(0, x - (x0 + w0)); ortho = max(0, max(y, y0) - min(y + h, y0 + h0)) * 2 + abs(cy - cy0) * 0.05
      else ok = x + w <= x0 + 4 or (cx < cx0 - 4 and x + w < x0 + w0 - 2); prim = max(0, x0 - (x + w)); ortho = max(0, max(y, y0) - min(y + h, y0 + h0)) * 2 + abs(cy - cy0) * 0.05 end
      if ok then
        local sc = prim + ortho * 2
        if not bs or sc < bs then best, bs = e, sc end
      end
    end
  end
  -- leitura: antes de pular para longe, rola o texto que ainda não apareceu
  if dy ~= 0 then
    local sid = mainScroller(cur.sc)
    if sid then
      local i, s = scInfo[sid], scrollOf(sid)
      local _, py = offset(i.parent)
      local top, bot = i.y + py, i.y + py + i.h
      local farther = not best
      if best then local _, by, _, bh = screenRect(best); farther = (dy > 0 and by + bh > bot) or (dy < 0 and by < top) end
      local can = (dy > 0 and s.y < i.sh - i.h - 1) or (dy < 0 and s.y > 1)
      if farther and can and (not best or best.sc == sid or true) then
        local step = i.h * 0.6
        if best then local _, by, _, bh = screenRect(best); if dy > 0 then step = min(step, max(24, by + bh - bot + 10)) else step = min(step, max(24, top - by + 10)) end end
        s.y = s.y + dy * step; clampScroll(sid); dirty = true
        if best and visibleIn(best) then U.focusNid(best.nid) elseif not visibleIn(cur) then for _, c in ipairs(list) do if visibleIn(c) then focus = c.nid; if U.onFocus then U.onFocus(c) end break end end end
        return
      end
    end
  end
  if best then U.focusNid(best.nid) end
end
function U.findById(id) for _, e in ipairs(entries) do if e.id == id and e.layer == topLayer then return e end end end
function U.findAny(id) for _, e in ipairs(entries) do if e.id == id then return e end end end
function U.findByText(pat) for _, e in ipairs(entries) do if e.layer == topLayer and e.tx and e.tx:find(pat) then return e end end end
function U.tabs(pid)
  local t = {}
  for _, e in ipairs(entries) do if e.pid == pid then t[#t + 1] = e end end
  table.sort(t, function(a, b) return a.x < b.x end)
  return t
end

-- ---------- pintura ----------
local cur = { 1, 1, 1, 1 }
local function setC(c, a) lg.setColor(c[1], c[2], c[3], (c[4] or 1) * (a or 1)) end
local function rrect(mode, x, y, w, h, r)
  if w <= 0 or h <= 0 then return end
  if type(r) == "table" then
    local a, b, c, d = r[1], r[2], r[3], r[4]
    if a == b and b == c and c == d then r = a else
      local pts = {}
      local function arc(cx, cy, rad, a0)
        if rad <= 0 then pts[#pts + 1] = cx; pts[#pts + 1] = cy; return end
        for i = 0, 6 do local t = a0 + (pi / 2) * i / 6; pts[#pts + 1] = cx + cos(t) * rad; pts[#pts + 1] = cy + sin(t) * rad end
      end
      arc(x + a, y + a, a, pi); arc(x + w - b, y + b, b, -pi / 2); arc(x + w - c, y + h - c, c, 0); arc(x + d, y + h - d, d, pi / 2)
      if mode == "fill" then lg.polygon("fill", pts) else pts[#pts + 1] = pts[1]; pts[#pts + 1] = pts[2]; lg.line(pts) end
      return
    end
  end
  r = min(r or 0, w / 2, h / 2)
  if r > 0.5 then lg.rectangle(mode, x, y, w, h, r, r, max(4, floor(r))) else lg.rectangle(mode, x, y, w, h) end
end
-- recortes: tesoura quando é retângulo reto, stencil quando tem canto arredondado
local clipStack = {}
local stencilLevel = 0
local function applyScissor()
  local sx, sy, sw, sh = 0, 0, W, H
  for _, c in ipairs(clipStack) do
    if c.rect then
      local x1, y1 = max(sx, c.x), max(sy, c.y)
      local x2, y2 = min(sx + sw, c.x + c.w), min(sy + sh, c.y + c.h)
      sx, sy, sw, sh = x1, y1, max(0, x2 - x1), max(0, y2 - y1)
    end
  end
  lg.setScissor(floor(sx), floor(sy), max(0, math.ceil(sw)), max(0, math.ceil(sh)))
end
local function pushClip(x, y, w, h, r)
  local tx, ty = lg.transformPoint(0, 0)
  local c = { x = x + tx, y = y + ty, w = w, h = h, rect = true }
  clipStack[#clipStack + 1] = c
  applyScissor()
  if r and r ~= 0 then
    c.stencil = true
    stencilLevel = stencilLevel + 1
    lg.stencil(function() rrect("fill", x, y, w, h, r) end, "increment", 1, true)
    lg.setStencilTest("gequal", stencilLevel)
  end
end
local function popClip()
  local c = table.remove(clipStack)
  if c and c.stencil then
    lg.stencil(function() rrect("fill", c.x - select(1, lg.transformPoint(0, 0)), c.y - select(2, lg.transformPoint(0, 0)), c.w, c.h, 0) end, "decrement", 1, true)
    stencilLevel = stencilLevel - 1
    if stencilLevel > 0 then lg.setStencilTest("gequal", stencilLevel) else lg.setStencilTest() end
  end
  applyScissor()
end
-- gradientes como malhas (em cache)
local meshCache, meshN = {}, 0
local function gradMesh(it)
  local key = table.concat({ it[4], it[5], it[7], it[8], it[9], it[10] }, ",") .. require("nl_json").encode(it[11])
  local m = meshCache[key]
  if m then return m end
  local w, h, kind, ang, cx, cy, stops = it[4], it[5], it[7], it[8], it[9], it[10], it[11]
  local verts = {}
  if kind == "l" then
    local a = ang * pi / 180
    local dx, dy = sin(a), -cos(a)
    local len = abs(w * dx) + abs(h * dy)
    local nx, ny = -dy, dx
    local D = sqrt(w * w + h * h) / 2 + 4
    local mx, my = w / 2, h / 2
    local function add(p, c)
      local px, py = mx + dx * (p - 0.5) * len, my + dy * (p - 0.5) * len
      verts[#verts + 1] = { px + nx * D, py + ny * D, 0, 0, c[1], c[2], c[3], c[4] }
      verts[#verts + 1] = { px - nx * D, py - ny * D, 0, 0, c[1], c[2], c[3], c[4] }
    end
    add(-2, stops[1][2])
    for _, s in ipairs(stops) do add(s[1], s[2]) end
    add(3, stops[#stops][2])
    m = lg.newMesh(verts, "strip", "static")
  else
    local ox, oy = cx * w, cy * h
    local R = max(sqrt(ox * ox + oy * oy), sqrt((w - ox) ^ 2 + oy ^ 2), sqrt(ox ^ 2 + (h - oy) ^ 2), sqrt((w - ox) ^ 2 + (h - oy) ^ 2))
    local N = 32
    local tris = {}
    local function ring(p) return p * R end
    local prev = nil
    local list = { { 0, stops[1][2] } }
    for _, s in ipairs(stops) do list[#list + 1] = s end
    list[#list + 1] = { 1.5, stops[#stops][2] }
    for k = 2, #list do
      local r0, r1, c0, c1 = ring(list[k - 1][1]), ring(list[k][1]), list[k - 1][2], list[k][2]
      for i = 0, N - 1 do
        local a0, a1 = 2 * pi * i / N, 2 * pi * (i + 1) / N
        local p00 = { ox + cos(a0) * r0, oy + sin(a0) * r0, 0, 0, c0[1], c0[2], c0[3], c0[4] }
        local p01 = { ox + cos(a1) * r0, oy + sin(a1) * r0, 0, 0, c0[1], c0[2], c0[3], c0[4] }
        local p10 = { ox + cos(a0) * r1, oy + sin(a0) * r1, 0, 0, c1[1], c1[2], c1[3], c1[4] }
        local p11 = { ox + cos(a1) * r1, oy + sin(a1) * r1, 0, 0, c1[1], c1[2], c1[3], c1[4] }
        tris[#tris + 1] = p00; tris[#tris + 1] = p10; tris[#tris + 1] = p11
        tris[#tris + 1] = p00; tris[#tris + 1] = p11; tris[#tris + 1] = p01
      end
    end
    m = lg.newMesh(tris, "triangles", "static")
  end
  meshN = meshN + 1
  if meshN > 300 then for k, v in pairs(meshCache) do v:release() end meshCache = {}; meshN = 1 end
  meshCache[key] = m
  return m
end
local function shadow(it)
  local x, y, w, h, r, ox, oy, bl, sp, c = it[2], it[3], it[4], it[5], it[6], it[7], it[8], it[9], it[10], it[11]
  local base = type(r) == "table" and r[1] or (r or 0)
  local steps = bl > 0 and 4 or 1
  for i = steps, 1, -1 do
    local e = sp + bl * (i / steps) * 0.6
    lg.setColor(c[1], c[2], c[3], c[4] * (bl > 0 and 0.35 / steps * (1.6 - i / steps) or 1))
    rrect("fill", x + ox - e, y + oy - e, w + 2 * e, h + 2 * e, base + e)
  end
end
-- ---------- emoji colorido (atlas gerado por tools/emoji.py; mesmas regras de agrupamento do emoji_scan.py) ----------
local EMO = { img = nil, quads = {}, cell = 48 }
loadEmoji = function()
  local ok, raw = pcall(love.filesystem.read, FONTDIR .. "/emoji.json")
  if not ok or not raw then return end
  local j = require("nl_json").decode(raw)
  local ok2, img = pcall(lg.newImage, FONTDIR .. "/emoji.png", { mipmaps = true })
  if not ok2 then return end
  img:setFilter("linear", "linear"); pcall(img.setMipmapFilter, img, "linear")
  EMO.img, EMO.cell = img, j.cell
  local W2, H2 = img:getDimensions()
  for k, xy in pairs(j.map) do EMO.quads[k] = lg.newQuad(xy[1], xy[2], j.cell, j.cell, W2, H2) end
end
local EP = { { 0x231A, 0x231B }, { 0x23E9, 0x23EC }, { 0x23F0, 0x23F0 }, { 0x23F3, 0x23F3 }, { 0x25FD, 0x25FE }, { 0x2614, 0x2615 }, { 0x2648, 0x2653 }, { 0x267F, 0x267F }, { 0x2693, 0x2693 }, { 0x26A1, 0x26A1 }, { 0x26AA, 0x26AB }, { 0x26BD, 0x26BE }, { 0x26C4, 0x26C5 }, { 0x26CE, 0x26CE }, { 0x26D4, 0x26D4 }, { 0x26EA, 0x26EA }, { 0x26F2, 0x26F3 }, { 0x26F5, 0x26F5 }, { 0x26FA, 0x26FA }, { 0x26FD, 0x26FD }, { 0x2705, 0x2705 }, { 0x270A, 0x270B }, { 0x2728, 0x2728 }, { 0x274C, 0x274C }, { 0x274E, 0x274E }, { 0x2753, 0x2755 }, { 0x2757, 0x2757 }, { 0x2795, 0x2797 }, { 0x27B0, 0x27B0 }, { 0x27BF, 0x27BF }, { 0x2B1B, 0x2B1C }, { 0x2B50, 0x2B50 }, { 0x2B55, 0x2B55 } }
local function isRI(c) return c >= 0x1F1E6 and c <= 0x1F1FF end
local function pres(c)
  if c >= 0x1F000 then return true end
  for _, r in ipairs(EP) do if c >= r[1] and c <= r[2] then return true end end
  return false
end
local function maybe(c) return c >= 0x1F000 or (c >= 0x2000 and c <= 0x2BFF) or c == 0xA9 or c == 0xAE or c == 0x3030 or c == 0x303D or c == 0x3297 or c == 0x3299 or c == 0x23 or c == 0x2A or (c >= 0x30 and c <= 0x39) end
-- divide em pedaços {texto} e {emoji = chave do atlas, base = 1º código}
local segCache, segN = {}, 0
local function segments(s)
  local sc = segCache[s]
  if sc then return sc end
  local cps = {}
  for _, c in utf8.codes(s) do cps[#cps + 1] = c end
  local out, buf, i, n = {}, {}, 1, #cps
  local function flush() if #buf > 0 then out[#out + 1] = { t = utf8.char(unpack(buf)) }; buf = {} end end
  while i <= n do
    local c, nx = cps[i], cps[i + 1] or 0
    local seq
    if isRI(c) and isRI(nx) then seq = { c, nx }; i = i + 2
    elseif (pres(c) and not isRI(c)) or (maybe(c) and (nx == 0xFE0F or nx == 0x20E3)) then
      seq = { c }; i = i + 1
      while i <= n do
        local d = cps[i]
        if d == 0xFE0F or d == 0x20E3 or (d >= 0x1F3FB and d <= 0x1F3FF) or (d >= 0xE0020 and d <= 0xE007F) then seq[#seq + 1] = d; i = i + 1
        elseif d == 0x200D and i < n then seq[#seq + 1] = d; seq[#seq + 1] = cps[i + 1]; i = i + 2
        else break end
      end
    end
    if seq then
      local parts = {}
      for _, d in ipairs(seq) do if d ~= 0xFE0F then parts[#parts + 1] = string.format("%x", d) end end
      local key = table.concat(parts, "_")
      if EMO.quads[key] then flush(); out[#out + 1] = { emoji = key, base = seq[1] }
      else for _, d in ipairs(seq) do buf[#buf + 1] = d end end
    else
      if not (c == 0xFE0F or c == 0x200D or (c >= 0xFE00 and c <= 0xFE0F) or (c >= 0x1F3FB and c <= 0x1F3FF)) then buf[#buf + 1] = c end
      i = i + 1
    end
  end
  flush()
  segN = segN + 1
  if segN > 4000 then segCache, segN = {}, 0 end
  segCache[s] = out
  return out
end
local function cleanText(s)
  s = s:gsub("\239\184[\128-\143]", ""):gsub("\226\128\141", ""):gsub("\240\159\143[\187-\191]", "")
  return s
end
local function drawText(it)
  local x, base, w, key, sz, c, s, fl = it[2], it[3], it[4], it[5], it[6], it[7], it[8], it[9]
  local f = font(key, sz)
  lg.setFont(f)
  local segs = segments(s)
  local ef = rawFont("emo", sz)
  local aw = 0
  for _, sg in ipairs(segs) do
    sg.w = sg.emoji and ef:getWidth(utf8.char(sg.base)) or f:getWidth(sg.t)
    if sg.emoji and sg.w < sz * 0.5 then sg.w = sz end
    aw = aw + sg.w
  end
  local k = (aw > 0 and w > 0 and abs(aw - w) > 0.5) and w / aw or 1
  local y = base - f:getBaseline()
  local italic = fl % 8 >= 4
  local px = x
  for _, sg in ipairs(segs) do
    local sw = sg.w * k
    if sg.emoji then
      local e = min(sw, sz * 1.15)
      lg.setColor(1, 1, 1, c[4] or 1)
      lg.draw(EMO.img, EMO.quads[sg.emoji], px + (sw - e) / 2, base - e * 0.86, 0, e / EMO.cell, e / EMO.cell)
    else
      setC(c)
      if italic then lg.print(sg.t, px, y, 0, k, 1, 0, 0, -0.18, 0) else lg.print(sg.t, px, floor(y + 0.5), 0, k, 1) end
    end
    px = px + sw
  end
  setC(c)
  if fl % 2 == 1 then lg.setLineWidth(max(1, sz / 14)); lg.line(x, base + sz * 0.12, x + w, base + sz * 0.12) end
  if fl % 4 >= 2 then lg.setLineWidth(max(1, sz / 14)); lg.line(x, base - sz * 0.3, x + w, base - sz * 0.3) end
end
local function drawCtl(it)
  local x, y, w, h, d, ph, key, sz, c, lh = it[2], it[3], it[4], it[5], it[6], it[7], it[8], it[9], it[10], it[11]
  local f = font(key, sz)
  lg.setFont(f)
  if d.ty == "checkbox" or d.ty == "radio" then
    lg.setColor(c[1], c[2], c[3], 0.9); lg.setLineWidth(1.5)
    if d.ty == "radio" then lg.circle("line", x + w / 2, y + h / 2, min(w, h) / 2 - 1) else rrect("line", x + 1, y + 1, w - 2, h - 2, 3) end
    if d.ck == 1 then lg.setColor(0.42, 0.36, 1, 1); if d.ty == "radio" then lg.circle("fill", x + w / 2, y + h / 2, min(w, h) / 2 - 3) else rrect("fill", x + 2, y + 2, w - 4, h - 4, 2); lg.setColor(1, 1, 1, 1); lg.setLineWidth(2); lg.line(x + w * 0.25, y + h * 0.5, x + w * 0.45, y + h * 0.7, x + w * 0.78, y + h * 0.3) end end
    return
  end
  if d.ty == "range" then
    local t = (d.max ~= d.min) and (d.val - d.min) / (d.max - d.min) or 0
    lg.setColor(c[1], c[2], c[3], 0.3); rrect("fill", x, y + h / 2 - 2, w, 4, 2)
    lg.setColor(0.42, 0.36, 1, 1); rrect("fill", x, y + h / 2 - 2, w * t, 4, 2); lg.circle("fill", x + w * t, y + h / 2, 7)
    return
  end
  local s = d.v ~= "" and d.v or ph
  if s == "" then return end
  setC(c, d.v ~= "" and 1 or 0.5)
  pushClip(x, y, w, h, 0)
  if d.ty == "textarea" then lg.printf(cleanText(s), x, y, w) else lg.print(cleanText(s), x, floor(y + (h - f:getHeight()) / 2 + 0.5)) end
  popClip()
  if d.ty == "select" then setC(c, 0.7); local ax, ay = x + w - 8, y + h / 2; lg.polygon("fill", ax - 4, ay - 2, ax + 4, ay - 2, ax, ay + 3) end
end
local frameCanvas
local function paintList()
  if not view then return end
  rasterBudget = 0.010
  pendingRaster = false
  clipStack = {}; stencilLevel = 0
  lg.setScissor(); lg.setStencilTest()
  local bg = view.bg or { 1, 1, 1, 1 }
  lg.clear(bg[1], bg[2], bg[3], 1)
  lg.origin()
  local tstack = {}
  for _, it in ipairs(view.d) do
    local k = it[1]
    if k == "r" then setC(it[7]); rrect("fill", it[2], it[3], it[4], it[5], it[6])
    elseif k == "t" then drawText(it)
    elseif k == "g" then
      local m = gradMesh(it)
      pushClip(it[2], it[3], it[4], it[5], it[6] ~= 0 and it[6] or nil)
      lg.setColor(1, 1, 1, 1); lg.draw(m, it[2], it[3])
      popClip()
    elseif k == "b" then
      local x, y, w, h, r, bw, bc = it[2], it[3], it[4], it[5], it[6], it[7], it[8]
      if bw[1] == bw[2] and bw[2] == bw[3] and bw[3] == bw[4] and bw[1] > 0 then
        local t = bw[1]; setC(bc[1]); lg.setLineWidth(t)
        rrect("line", x + t / 2, y + t / 2, w - t, h - t, type(r) == "number" and max(0, r - t / 2) or r)
      else
        if bw[1] > 0 then setC(bc[1]); lg.rectangle("fill", x, y, w, bw[1]) end
        if bw[3] > 0 then setC(bc[3]); lg.rectangle("fill", x, y + h - bw[3], w, bw[3]) end
        if bw[4] > 0 then setC(bc[4]); lg.rectangle("fill", x, y, bw[4], h) end
        if bw[2] > 0 then setC(bc[2]); lg.rectangle("fill", x + w - bw[2], y, bw[2], h) end
      end
    elseif k == "sh" then shadow(it)
    elseif k == "s" then
      local img = svgImage(it[6], it[4], it[5], it[7])
      if img then local a = it[8] or 1; lg.setColor(a, a, a, a); lg.setBlendMode("alpha", "premultiplied"); lg.draw(img, it[2], it[3], 0, it[4] / img:getWidth(), it[5] / img:getHeight()); lg.setBlendMode("alpha") end
    elseif k == "in" then drawCtl(it)
    elseif k == "c" then pushClip(it[2], it[3], it[4], it[5], it[6] ~= 0 and it[6] or nil)
    elseif k == "/c" then popClip()
    elseif k == "sc" then
      pushClip(it[3], it[4], it[5], it[6], it[9] ~= 0 and it[9] or nil)
      local s = scrollOf(it[2])
      lg.push(); lg.translate(-floor(s.x + 0.5), -floor(s.y + 0.5))
      tstack[#tstack + 1] = "sc"
    elseif k == "/sc" then lg.pop(); table.remove(tstack); popClip()
    elseif k == "fx" then
      lg.push(); lg.origin()
      tstack[#tstack + 1] = { clipStack, stencilLevel }
      clipStack = {}; applyScissor()
    elseif k == "/fx" then
      local st = table.remove(tstack)
      lg.pop()
      if type(st) == "table" then clipStack = st[1]; applyScissor() end
    end
  end
  lg.setScissor(); lg.setStencilTest()
  evict()
end
function U.draw()
  if not view then return end
  if dirty or pendingRaster or not frameCanvas then
    if not frameCanvas then frameCanvas = lg.newCanvas(W, H) end
    lg.push("all")
    lg.setCanvas({ frameCanvas, stencil = true })
    paintList()
    lg.setCanvas()
    lg.pop()
    dirty = false
  end
  lg.setColor(1, 1, 1, 1)
  lg.setBlendMode("alpha", "premultiplied")
  lg.draw(frameCanvas, 0, 0)
  lg.setBlendMode("alpha")
  -- anel de foco
  local e = byNid[focus]
  if e and visibleIn(e) then
    local x, y, w, h = screenRect(e)
    local t = love.timer.getTime()
    local a = 0.75 + 0.25 * sin(t * 5)
    lg.setLineWidth(3)
    lg.setColor(1, 0.84, 0.29, a)
    rrect("line", x - 2.5, y - 2.5, w + 5, h + 5, 10)
    lg.setLineWidth(1)
  end
end
function U.invalidate() dirty = true end
return U
