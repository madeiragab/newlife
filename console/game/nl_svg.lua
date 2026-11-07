local utf8 = require("utf8")
-- Rasterizador de SVG para o LÖVE: rostos (faceSVG/corpoSVG), ícones, bandeiras, carros e bichos.
-- Cobre o que o jogo usa: path (M L H V C S Q T A Z), circle, ellipse, rect, line, polyline, polygon, g,
-- transform, clipPath (stencil), gradientes (cor média dos stops), opacidades, traço (largura, cap, join, tracejado)
-- e text. Filtros (blur) viram transparência suave. O resultado é um Canvas guardado em cache.
local Svg = {}
local lg = love.graphics
local floor, sqrt, abs, cos, sin, pi, atan2, max, min, ceil = math.floor, math.sqrt, math.abs, math.cos, math.sin, math.pi, math.atan2, math.max, math.min, math.ceil

-- ---------- XML ----------
local ENT = { amp = "&", lt = "<", gt = ">", quot = '"', apos = "'", nbsp = "\194\160" }
local function dec(s)
  if not s:find("&", 1, true) then return s end
  return (s:gsub("&(#?x?%w+);", function(e)
    if e:sub(1, 2) == "#x" then local n = tonumber(e:sub(3), 16); return n and utf8.char(n) or "" end
    if e:sub(1, 1) == "#" then local n = tonumber(e:sub(2)); return n and utf8.char(n) or "" end
    return ENT[e] or ("&" .. e .. ";")
  end))
end
function Svg.parse(s)
  local root = { tag = "#root", a = {}, c = {} }
  local stack, top = { root }, root
  local i, L = 1, #s
  while i <= L do
    local lt = s:find("<", i, true)
    if not lt then break end
    if lt > i and (top.tag == "text" or top.tag == "tspan") then
      local t = s:sub(i, lt - 1); if t:find("%S") then top.c[#top.c + 1] = dec(t) end
    end
    if s:sub(lt, lt + 3) == "<!--" then
      local e = s:find("-->", lt, true); i = (e or L) + 3
    elseif s:sub(lt + 1, lt + 1) == "/" then
      local e = s:find(">", lt, true) or L
      local name = s:sub(lt + 2, e - 1):match("^%s*([^%s>]+)")
      for k = #stack, 2, -1 do if stack[k].tag == name then for _ = #stack, k, -1 do stack[#stack] = nil end break end end
      top = stack[#stack]; i = e + 1
    elseif s:sub(lt + 1, lt + 1) == "!" or s:sub(lt + 1, lt + 1) == "?" then
      i = (s:find(">", lt, true) or L) + 1
    else
      local name, j = s:match("^<([%w:_%-]+)()", lt)
      if not name then i = lt + 1 else
        local el = { tag = name, a = {}, c = {} }
        local p = j
        while true do
          local ws = s:match("^%s*()", p); p = ws
          local ch = s:sub(p, p)
          if ch == ">" then p = p + 1; top.c[#top.c + 1] = el; el.parent = top; stack[#stack + 1] = el; top = el; break end
          if ch == "/" then p = (s:find(">", p, true) or L) + 1; top.c[#top.c + 1] = el; el.parent = top; break end
          if ch == "" then break end
          local k, q, np = s:match("^([%w:_%-%.]+)%s*=%s*([\"'])()", p)
          if k then
            local e = s:find(q, np, true) or L
            el.a[k] = dec(s:sub(np, e - 1)); p = e + 1
          else
            local k2, np2 = s:match("^([%w:_%-%.]+)()", p)
            if k2 then el.a[k2] = ""; p = np2 else p = p + 1 end
          end
        end
        if name == "style" then -- <style> dentro do svg: guarda o texto
          local e = s:find("</style>", p, true)
          if e then el.text = s:sub(p, e - 1); p = e + 8; stack[#stack] = nil; top = stack[#stack] end
        end
        i = p
      end
    end
  end
  return root
end

-- ---------- cores ----------
local NAMED = { black = "#000000", white = "#ffffff", red = "#ff0000", green = "#008000", blue = "#0000ff", yellow = "#ffff00", orange = "#ffa500", purple = "#800080", pink = "#ffc0cb", gray = "#808080", grey = "#808080", brown = "#a52a2a", gold = "#ffd700", silver = "#c0c0c0", navy = "#000080", teal = "#008080", maroon = "#800000", olive = "#808000", lime = "#00ff00", aqua = "#00ffff", cyan = "#00ffff", magenta = "#ff00ff", fuchsia = "#ff00ff", beige = "#f5f5dc", tan = "#d2b48c", salmon = "#fa8072", coral = "#ff7f50", crimson = "#dc143c", indigo = "#4b0082", violet = "#ee82ee", khaki = "#f0e68c", ivory = "#fffff0", lavender = "#e6e6fa", plum = "#dda0dd", orchid = "#da70d6", turquoise = "#40e0d0", skyblue = "#87ceeb", darkgreen = "#006400", darkred = "#8b0000", darkblue = "#00008b", lightgray = "#d3d3d3", lightgrey = "#d3d3d3", darkgray = "#a9a9a9", darkgrey = "#a9a9a9", whitesmoke = "#f5f5f5", chocolate = "#d2691e", sienna = "#a0522d", peru = "#cd853f", firebrick = "#b22222", tomato = "#ff6347", hotpink = "#ff69b4", deeppink = "#ff1493", steelblue = "#4682b4", royalblue = "#4169e1", slategray = "#708090", dimgray = "#696969", wheat = "#f5deb3", linen = "#faf0e6", snow = "#fffafa", forestgreen = "#228b22", seagreen = "#2e8b57", goldenrod = "#daa520", darkorange = "#ff8c00", midnightblue = "#191970", black2 = "#000" }
local function hsl(h, s, l)
  h = (h % 360) / 360
  local function f(n) local k = (n + h * 12) % 12; return l - s * min(l, 1 - l) * max(-1, min(k - 3, 9 - k, 1)) end
  return f(0), f(8), f(4)
end
local ccache = {}
function Svg.color(v, cur)
  if not v or v == "" or v == "none" or v == "transparent" then return nil end
  if v == "currentColor" then return cur end
  local c = ccache[v]; if c ~= nil then return c or nil end
  local r, g, b, a = nil, nil, nil, 1
  local h = v:match("^#(%x+)$")
  if h then
    if #h == 3 or #h == 4 then
      r, g, b = tonumber(h:sub(1, 1), 16) * 17 / 255, tonumber(h:sub(2, 2), 16) * 17 / 255, tonumber(h:sub(3, 3), 16) * 17 / 255
      if #h == 4 then a = tonumber(h:sub(4, 4), 16) * 17 / 255 end
    elseif #h == 6 or #h == 8 then
      r, g, b = tonumber(h:sub(1, 2), 16) / 255, tonumber(h:sub(3, 4), 16) / 255, tonumber(h:sub(5, 6), 16) / 255
      if #h == 8 then a = tonumber(h:sub(7, 8), 16) / 255 end
    end
  else
    local fn, args = v:match("^(%a+)%((.-)%)$")
    if fn then
      local n = {}
      for x in args:gmatch("[%-%d%.]+%%?") do n[#n + 1] = x end
      local function num(x, scale) if not x then return nil end if x:sub(-1) == "%" then return tonumber(x:sub(1, -2)) / 100 end return tonumber(x) / scale end
      if fn == "rgb" or fn == "rgba" then r, g, b, a = num(n[1], 255), num(n[2], 255), num(n[3], 255), num(n[4], 1) or 1
      elseif fn == "hsl" or fn == "hsla" then
        local hh, ss, ll = tonumber((n[1] or "0"):gsub("%%", "") ~= nil and n[1]:gsub("%%", "") or 0) or 0, num(n[2], 100) or 0, num(n[3], 100) or 0
        r, g, b = hsl(hh, ss, ll); a = num(n[4], 1) or 1
      end
    elseif NAMED[v:lower()] then
      ccache[v] = Svg.color(NAMED[v:lower()]); return ccache[v]
    end
  end
  if r then c = { r, g, b, a } else c = false end
  ccache[v] = c
  return c or nil
end

-- ---------- transformações ----------
local function mul(m, n) -- m * n
  return { m[1] * n[1] + m[3] * n[2], m[2] * n[1] + m[4] * n[2], m[1] * n[3] + m[3] * n[4], m[2] * n[3] + m[4] * n[4], m[1] * n[5] + m[3] * n[6] + m[5], m[2] * n[5] + m[4] * n[6] + m[6] }
end
-- números de SVG: "9-7", "1.5.5", "2e-3" (o expoente só vale com o "e")
local function num1(s, p)
  local a, b = s:find("^[%-+]?%d*%.?%d+", p)
  if not a then a, b = s:find("^[%-+]?%d+%.?", p) end
  if not a then return nil end
  local e1, e2 = s:find("^[eE][%-+]?%d+", b + 1)
  if e1 then b = e2 end
  return tonumber(s:sub(a, b)), b + 1
end
local function nums(s)
  local t, p, n = {}, 1, #s
  while p <= n do
    local q = s:find("[%-+%.%d]", p)
    if not q then break end
    local v, np = num1(s, q)
    if v then t[#t + 1] = v; p = np else p = q + 1 end
  end
  return t
end
local function parseTransform(s)
  local m = { 1, 0, 0, 1, 0, 0 }
  for fn, args in s:gmatch("(%a+)%s*%((.-)%)") do
    local n = nums(args); local t
    if fn == "translate" then t = { 1, 0, 0, 1, n[1] or 0, n[2] or 0 }
    elseif fn == "scale" then t = { n[1] or 1, 0, 0, n[2] or n[1] or 1, 0, 0 }
    elseif fn == "rotate" then
      local a = (n[1] or 0) * pi / 180; local c, s2 = cos(a), sin(a)
      t = { c, s2, -s2, c, 0, 0 }
      if n[2] then t = mul(mul({ 1, 0, 0, 1, n[2], n[3] or 0 }, t), { 1, 0, 0, 1, -n[2], -(n[3] or 0) }) end
    elseif fn == "matrix" then t = { n[1] or 1, n[2] or 0, n[3] or 0, n[4] or 1, n[5] or 0, n[6] or 0 }
    elseif fn == "skewX" then t = { 1, 0, math.tan((n[1] or 0) * pi / 180), 1, 0, 0 }
    elseif fn == "skewY" then t = { 1, math.tan((n[1] or 0) * pi / 180), 0, 1, 0, 0 } end
    if t then m = mul(m, t) end
  end
  return m
end

-- ---------- caminhos -> polígonos (já em pixels) ----------
local SEG = 1.0 -- multiplicador de detalhe
local function bezSegs(m, x0, y0, x3, y3)
  local sc = sqrt(abs(m[1] * m[4] - m[2] * m[3]))
  local d = (abs(x3 - x0) + abs(y3 - y0)) * sc
  return max(3, min(24, ceil(d / 3 * SEG)))
end
local function pathPolys(d, m)
  local polys, cur = {}, nil
  local function tx(x, y) return m[1] * x + m[3] * y + m[5], m[2] * x + m[4] * y + m[6] end
  local cx, cy, sx, sy, lcx, lcy, lq = 0, 0, 0, 0, nil, nil, nil
  local function add(x, y) local px, py = tx(x, y); cur[#cur + 1] = px; cur[#cur + 1] = py end
  local function moveto(x, y) cur = {}; cur.closed = false; polys[#polys + 1] = cur; add(x, y); sx, sy = x, y end
  local toks = {}
  for cmd, args in d:gmatch("([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)") do toks[#toks + 1] = { cmd, args } end
  for _, tk in ipairs(toks) do
    local c, n = tk[1], nil
    local rel = c:lower() == c and c ~= "z"
    local C = c:upper()
    if C == "A" then
      n = {}
      -- flags do arco podem vir grudadas ("0 01 5 5")
      local s = tk[2]; local p = 1; local idx = 0
      while true do
        local slot = idx % 7
        local val, np
        if slot == 3 or slot == 4 then val, np = s:match("^[%s,]*([01])()", p)
        else local q = s:match("^[%s,]*()", p); val, np = num1(s, q) end
        if not val then break end
        n[#n + 1] = tonumber(val); p = np; idx = idx + 1
      end
    else n = nums(tk[2]) end
    if C == "Z" then
      if cur then cur.closed = true; cx, cy = sx, sy end
      lcx, lq = nil, nil
    else
      local k = 1
      local first = true
      repeat
        local ox, oy = rel and cx or 0, rel and cy or 0
        if C == "M" then
          if not n[k + 1] then break end
          local x, y = n[k] + ox, n[k + 1] + oy
          if first then moveto(x, y) else if not cur then moveto(cx, cy) end add(x, y) end
          cx, cy = x, y; k = k + 2; lcx, lq = nil, nil
        elseif C == "L" then
          if not n[k + 1] then break end
          if not cur then moveto(cx, cy) end
          cx, cy = n[k] + ox, n[k + 1] + oy; add(cx, cy); k = k + 2; lcx, lq = nil, nil
        elseif C == "H" then
          if not n[k] then break end
          if not cur then moveto(cx, cy) end
          cx = n[k] + ox; add(cx, cy); k = k + 1; lcx, lq = nil, nil
        elseif C == "V" then
          if not n[k] then break end
          if not cur then moveto(cx, cy) end
          cy = n[k] + (rel and cy or 0); add(cx, cy); k = k + 1; lcx, lq = nil, nil
        elseif C == "C" or C == "S" then
          local x1, y1, x2, y2, x, y
          if C == "C" then
            if not n[k + 5] then break end
            x1, y1, x2, y2, x, y = n[k] + ox, n[k + 1] + oy, n[k + 2] + ox, n[k + 3] + oy, n[k + 4] + ox, n[k + 5] + oy; k = k + 6
          else
            if not n[k + 3] then break end
            x1, y1 = lcx and 2 * cx - lcx or cx, lcx and 2 * cy - lcy or cy
            x2, y2, x, y = n[k] + ox, n[k + 1] + oy, n[k + 2] + ox, n[k + 3] + oy; k = k + 4
          end
          if not cur then moveto(cx, cy) end
          local N = bezSegs(m, cx, cy, x, y)
          for i = 1, N do
            local t = i / N; local u = 1 - t
            local a, b, c2, d2 = u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t
            add(a * cx + b * x1 + c2 * x2 + d2 * x, a * cy + b * y1 + c2 * y2 + d2 * y)
          end
          lcx, lcy, lq = x2, y2, nil; cx, cy = x, y
        elseif C == "Q" or C == "T" then
          local x1, y1, x, y
          if C == "Q" then
            if not n[k + 3] then break end
            x1, y1, x, y = n[k] + ox, n[k + 1] + oy, n[k + 2] + ox, n[k + 3] + oy; k = k + 4
          else
            if not n[k + 1] then break end
            x1, y1 = lq and 2 * cx - lq[1] or cx, lq and 2 * cy - lq[2] or cy
            x, y = n[k] + ox, n[k + 1] + oy; k = k + 2
          end
          if not cur then moveto(cx, cy) end
          local N = bezSegs(m, cx, cy, x, y)
          for i = 1, N do
            local t = i / N; local u = 1 - t
            add(u * u * cx + 2 * u * t * x1 + t * t * x, u * u * cy + 2 * u * t * y1 + t * t * y)
          end
          lq = { x1, y1 }; lcx = nil; cx, cy = x, y
        elseif C == "A" then
          if not n[k + 6] then break end
          local rx, ry, phi, fa, fs, x, y = abs(n[k]), abs(n[k + 1]), n[k + 2] * pi / 180, n[k + 3], n[k + 4], n[k + 5] + ox, n[k + 6] + oy; k = k + 7
          if not cur then moveto(cx, cy) end
          if rx == 0 or ry == 0 then add(x, y) else
            local cp, sp = cos(phi), sin(phi)
            local dx, dy = (cx - x) / 2, (cy - y) / 2
            local x1p, y1p = cp * dx + sp * dy, -sp * dx + cp * dy
            local lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
            if lam > 1 then local s = sqrt(lam); rx, ry = rx * s, ry * s end
            local num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
            local den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
            local co = sqrt(max(0, num / den)); if fa == fs then co = -co end
            local cxp, cyp = co * rx * y1p / ry, -co * ry * x1p / rx
            local ccx, ccy = cp * cxp - sp * cyp + (cx + x) / 2, sp * cxp + cp * cyp + (cy + y) / 2
            local t1 = atan2((y1p - cyp) / ry, (x1p - cxp) / rx)
            local t2 = atan2((-y1p - cyp) / ry, (-x1p - cxp) / rx)
            local dt = t2 - t1
            if fs == 0 and dt > 0 then dt = dt - 2 * pi elseif fs == 1 and dt < 0 then dt = dt + 2 * pi end
            local sc = sqrt(abs(m[1] * m[4] - m[2] * m[3]))
            local N = max(4, min(48, ceil(abs(dt) * max(rx, ry) * sc / 3)))
            for i = 1, N do
              local t = t1 + dt * i / N
              add(ccx + rx * cos(t) * cp - ry * sin(t) * sp, ccy + rx * cos(t) * sp + ry * sin(t) * cp)
            end
          end
          cx, cy = x, y; lcx, lq = nil, nil
        else break end
        first = false
        if C == "M" then C = "L" end -- pares extras depois do M são linhas
      until k > #n
    end
  end
  return polys
end
local function ellipsePoly(m, cx, cy, rx, ry)
  local sc = sqrt(abs(m[1] * m[4] - m[2] * m[3]))
  local N = max(10, min(64, ceil(2 * pi * max(rx, ry) * sc / 3)))
  local p = { closed = true }
  for i = 0, N - 1 do
    local t = 2 * pi * i / N; local x, y = cx + rx * cos(t), cy + ry * sin(t)
    p[#p + 1] = m[1] * x + m[3] * y + m[5]; p[#p + 1] = m[2] * x + m[4] * y + m[6]
  end
  return { p }
end
local function rectPolys(m, x, y, w, h, rx, ry)
  if rx > 0 or ry > 0 then
    rx = min(rx > 0 and rx or ry, w / 2); ry = min(ry > 0 and ry or rx, h / 2)
    local d = string.format("M%f,%f H%f A%f,%f 0 0 1 %f,%f V%f A%f,%f 0 0 1 %f,%f H%f A%f,%f 0 0 1 %f,%f V%f A%f,%f 0 0 1 %f,%fZ",
      x + rx, y, x + w - rx, rx, ry, x + w, y + ry, y + h - ry, rx, ry, x + w - rx, y + h, x + rx, rx, ry, x, y + h - ry, y + ry, rx, ry, x + rx, y)
    return pathPolys(d, m)
  end
  local p = { closed = true }
  for _, q in ipairs({ { x, y }, { x + w, y }, { x + w, y + h }, { x, y + h } }) do
    p[#p + 1] = m[1] * q[1] + m[3] * q[2] + m[5]; p[#p + 1] = m[2] * q[1] + m[4] * q[2] + m[6]
  end
  return { p }
end

-- ---------- preenchimento ----------
local function dedupe(p)
  local q = {}
  local lx, ly
  for i = 1, #p - 1, 2 do
    local x, y = p[i], p[i + 1]
    if not lx or abs(x - lx) > 0.05 or abs(y - ly) > 0.05 then q[#q + 1] = x; q[#q + 1] = y; lx, ly = x, y end
  end
  if #q >= 4 and abs(q[1] - q[#q - 1]) < 0.05 and abs(q[2] - q[#q]) < 0.05 then q[#q] = nil; q[#q] = nil end
  return q
end
local CLIPPING = false
local function fillPoly(p)
  if #p < 6 then return end
  local ok, conv = pcall(love.math.isConvex, p)
  if ok and conv then lg.polygon("fill", p); return end
  local ok2, tris = pcall(love.math.triangulate, p)
  if ok2 and tris and #tris > 0 then
    for i = 1, #tris do lg.polygon("fill", tris[i]) end
    return
  end
  if CLIPPING then -- dentro de um recorte o stencil já está ocupado: leque simples
    local cx, cy = 0, 0
    for i = 1, #p - 1, 2 do cx = cx + p[i]; cy = cy + p[i + 1] end
    cx, cy = cx / (#p / 2), cy / (#p / 2)
    for i = 1, #p - 1, 2 do
      local j = i + 2 > #p and 1 or i + 2
      lg.polygon("fill", cx, cy, p[i], p[i + 1], p[j], p[j + 1])
    end
    return
  end
  -- par/ímpar pelo stencil (qualquer forma, com buracos)
  local x0, y0, x1, y1 = math.huge, math.huge, -math.huge, -math.huge
  for i = 1, #p - 1, 2 do x0 = min(x0, p[i]); x1 = max(x1, p[i]); y0 = min(y0, p[i + 1]); y1 = max(y1, p[i + 1]) end
  lg.stencil(function()
    for i = 3, #p - 3, 2 do lg.polygon("fill", p[1], p[2], p[i], p[i + 1], p[i + 2], p[i + 3]) end
  end, "invert", 0, false)
  lg.setStencilTest("notequal", 0)
  lg.rectangle("fill", x0, y0, x1 - x0, y1 - y0)
  lg.setStencilTest()
end
local function fillPolys(polys, evenodd)
  local list = {}
  for _, p in ipairs(polys) do local q = dedupe(p); if #q >= 6 then list[#list + 1] = q end end
  if #list == 1 then fillPoly(list[1]); return end
  if #list == 0 then return end
  if CLIPPING then for _, q in ipairs(list) do fillPoly(q) end return end
  -- vários contornos (buracos): par/ímpar de todos juntos
  local x0, y0, x1, y1 = math.huge, math.huge, -math.huge, -math.huge
  for _, p in ipairs(list) do for i = 1, #p - 1, 2 do x0 = min(x0, p[i]); x1 = max(x1, p[i]); y0 = min(y0, p[i + 1]); y1 = max(y1, p[i + 1]) end end
  lg.stencil(function()
    for _, p in ipairs(list) do
      for i = 3, #p - 3, 2 do lg.polygon("fill", p[1], p[2], p[i], p[i + 1], p[i + 2], p[i + 3]) end
    end
  end, "invert", 0, false)
  lg.setStencilTest("notequal", 0)
  lg.rectangle("fill", x0, y0, x1 - x0, y1 - y0)
  lg.setStencilTest()
end
local function dashLine(p, closed, dash, w)
  local pts = {}
  for i = 1, #p do pts[i] = p[i] end
  if closed then pts[#pts + 1] = p[1]; pts[#pts + 1] = p[2] end
  local di, left, on = 1, dash[1], true
  local seg = {}
  for i = 1, #pts - 3, 2 do
    local x0, y0, x1, y1 = pts[i], pts[i + 1], pts[i + 2], pts[i + 3]
    local len = sqrt((x1 - x0) ^ 2 + (y1 - y0) ^ 2); local pos = 0
    if on and #seg == 0 then seg = { x0, y0 } end
    while len - pos > left do
      pos = pos + left
      local t = pos / len; local x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
      if on then seg[#seg + 1] = x; seg[#seg + 1] = y; if #seg >= 4 then lg.line(seg) end seg = {} else seg = { x, y } end
      on = not on; di = di % #dash + 1; left = dash[di]
    end
    left = left - (len - pos)
    if on then seg[#seg + 1] = x1; seg[#seg + 1] = y1 end
  end
  if on and #seg >= 4 then lg.line(seg) end
end

-- ---------- desenho ----------
local INH = { fill = true, stroke = true, ["stroke-width"] = true, ["stroke-linecap"] = true, ["stroke-linejoin"] = true, ["fill-rule"] = true, ["font-size"] = true, ["text-anchor"] = true, ["font-weight"] = true, ["stroke-dasharray"] = true, color = true, ["fill-opacity"] = true, ["stroke-opacity"] = true, visibility = true }
local function styleAttrs(el, css)
  local a = el.a
  local st = a.style
  if (st and st ~= "") or (css and a.class) then
    local t = {}
    for k, v in pairs(a) do t[k] = v end
    if css and a.class then
      for cls in a.class:gmatch("%S+") do local r = css["." .. cls]; if r then for k, v in pairs(r) do t[k] = v end end end
      local r = css[el.tag]; if r then for k, v in pairs(r) do if a[k] == nil then t[k] = v end end end
    end
    if st then for k, v in st:gmatch("([%w%-]+)%s*:%s*([^;]+)") do t[k] = v:gsub("%s+$", "") end end
    return t
  end
  return a
end
local function num(v, d) if v == nil then return d end local n = tonumber((tostring(v):gsub("px$", ""))); return n or d end

local function gradColor(g, defs)
  -- href de outro gradiente
  local stops = {}
  local cur = g
  for _ = 1, 4 do
    for _, s in ipairs(cur.c) do if type(s) == "table" and s.tag == "stop" then stops[#stops + 1] = s end end
    if #stops > 0 then break end
    local h = (cur.a.href or cur.a["xlink:href"] or ""):match("#(.+)")
    if not h or not defs[h] then break end
    cur = defs[h]
  end
  if #stops == 0 then return nil end
  local r, g2, b, a, n = 0, 0, 0, 0, 0
  for _, s in ipairs(stops) do
    local sa = styleAttrs(s)
    local c = Svg.color(sa["stop-color"] or "#000")
    if c then
      local op = num(sa["stop-opacity"], 1)
      r, g2, b, a, n = r + c[1], g2 + c[2], b + c[3], a + c[4] * op, n + 1
    end
  end
  if n == 0 then return nil end
  return { r / n, g2 / n, b / n, a / n }
end

local FONT -- função (tamanho, negrito) -> Font
function Svg.setFontProvider(f) FONT = f end

local drawEl
local function paint(el, sa, ctx, polys, isLine)
  local op = ctx.op * num(sa.opacity, 1)
  if sa.filter and sa.filter:find("url") then op = op * 0.75 end
  if op <= 0.003 or sa.visibility == "hidden" or sa.display == "none" then return end
  local fill = isLine and "none" or (sa.fill or ctx.fill)
  local fc
  if fill and fill ~= "none" then
    local id = fill:match("url%(['\"]?#([^'\")]+)")
    if id then fc = ctx.defs[id] and gradColor(ctx.defs[id], ctx.defs) else fc = Svg.color(fill, ctx.cur) end
  end
  if fc then
    local fo = num(sa["fill-opacity"] or ctx.fillOp, 1)
    lg.setColor(fc[1], fc[2], fc[3], fc[4] * op * fo)
    fillPolys(polys, (sa["fill-rule"] or ctx.rule) == "evenodd")
  end
  local stroke = sa.stroke or ctx.stroke
  if stroke and stroke ~= "none" then
    local sc
    local id = stroke:match("url%(['\"]?#([^'\")]+)")
    if id then sc = ctx.defs[id] and gradColor(ctx.defs[id], ctx.defs) else sc = Svg.color(stroke, ctx.cur) end
    if sc then
      local m = ctx.m
      local scale = sqrt(abs(m[1] * m[4] - m[2] * m[3]))
      local w = num(sa["stroke-width"] or ctx.sw, 1) * scale
      if w > 0.05 then
        local so = num(sa["stroke-opacity"] or ctx.strokeOp, 1)
        lg.setColor(sc[1], sc[2], sc[3], sc[4] * op * so * (w < 1 and w or 1))
        lg.setLineWidth(max(1, w))
        local join = sa["stroke-linejoin"] or ctx.join
        lg.setLineJoin(join == "round" and "bevel" or join == "bevel" and "bevel" or "miter")
        local cap = sa["stroke-linecap"] or ctx.cap
        local dash = sa["stroke-dasharray"] or ctx.dash
        local dl
        if dash and dash ~= "none" then dl = nums(dash); for i = 1, #dl do dl[i] = max(0.5, dl[i] * scale) end if #dl == 0 then dl = nil end end
        for _, p in ipairs(polys) do
          local q = dedupe(p)
          if #q >= 4 then
            if dl then dashLine(q, p.closed, dl, w)
            else
              if p.closed and #q >= 6 then q[#q + 1] = q[1]; q[#q + 1] = q[2] end
              lg.line(q)
            end
            if (cap == "round" or join == "round") and w > 1.5 then
              local r = w / 2
              if cap == "round" and not p.closed then lg.circle("fill", q[1], q[2], r); lg.circle("fill", q[#q - 1], q[#q], r) end
              if join == "round" and w > 2.5 then for i = 3, #q - 3, 2 do lg.circle("fill", q[i], q[i + 1], r) end end
            end
          elseif #q == 2 and cap == "round" then lg.circle("fill", q[1], q[2], w / 2) end
        end
      end
    end
  end
end

local function shapePolys(el, sa, m)
  local t = el.tag
  if t == "path" then return pathPolys(sa.d or "", m)
  elseif t == "circle" then local r = num(sa.r, 0); if r <= 0 then return nil end return ellipsePoly(m, num(sa.cx, 0), num(sa.cy, 0), r, r)
  elseif t == "ellipse" then local rx, ry = num(sa.rx, 0), num(sa.ry, 0); if rx <= 0 or ry <= 0 then return nil end return ellipsePoly(m, num(sa.cx, 0), num(sa.cy, 0), rx, ry)
  elseif t == "rect" then local w, h = num(sa.width, 0), num(sa.height, 0); if w <= 0 or h <= 0 then return nil end return rectPolys(m, num(sa.x, 0), num(sa.y, 0), w, h, num(sa.rx, 0), num(sa.ry, 0))
  elseif t == "line" then
    local x1, y1, x2, y2 = num(sa.x1, 0), num(sa.y1, 0), num(sa.x2, 0), num(sa.y2, 0)
    return { { m[1] * x1 + m[3] * y1 + m[5], m[2] * x1 + m[4] * y1 + m[6], m[1] * x2 + m[3] * y2 + m[5], m[2] * x2 + m[4] * y2 + m[6] } }, true
  elseif t == "polyline" or t == "polygon" then
    local n = nums(sa.points or ""); local p = { closed = t == "polygon" }
    for i = 1, #n - 1, 2 do p[#p + 1] = m[1] * n[i] + m[3] * n[i + 1] + m[5]; p[#p + 1] = m[2] * n[i] + m[4] * n[i + 1] + m[6] end
    return { p }
  end
end

local function withClip(ctx, clipId, fn)
  local cp = ctx.defs[clipId]
  if not cp or CLIPPING then fn(); return end
  lg.stencil(function()
    CLIPPING = true
    local m = ctx.m
    if cp.a.transform then m = mul(m, parseTransform(cp.a.transform)) end
    local sub = setmetatable({ m = m, op = 1, fill = "#000", stroke = "none" }, { __index = ctx })
    for _, c in ipairs(cp.c) do
      if type(c) == "table" then
        local sa = styleAttrs(c, ctx.css)
        local mm = sa.transform and mul(m, parseTransform(sa.transform)) or m
        local polys = shapePolys(c, sa, mm)
        if polys then lg.setColor(1, 1, 1, 1); fillPolys(polys) end
      end
    end
    CLIPPING = false
  end, "replace", 1, false)
  lg.setStencilTest("greater", 0)
  CLIPPING = true
  local ok, e = pcall(fn)
  CLIPPING = false
  lg.setStencilTest()
  if not ok then error(e) end
end

drawEl = function(el, ctx)
  local t = el.tag
  if t == "defs" or t == "clipPath" or t == "linearGradient" or t == "radialGradient" or t == "filter" or t == "style" or t == "title" or t == "desc" or t == "pattern" or t == "mask" or t == "symbol" or t == "metadata" then return end
  local sa = styleAttrs(el, ctx.css)
  if sa.display == "none" then return end
  local m = ctx.m
  if sa.transform then m = mul(m, parseTransform(sa.transform)) end
  local function body()
    if t == "g" or t == "svg" or t == "a" or t == "switch" then
      local sub = {
        m = m, op = ctx.op * num(sa.opacity, 1) * ((sa.filter and sa.filter:find("url")) and 0.8 or 1), defs = ctx.defs, css = ctx.css, cur = sa.color and Svg.color(sa.color, ctx.cur) or ctx.cur,
        fill = sa.fill or ctx.fill, stroke = sa.stroke or ctx.stroke, sw = sa["stroke-width"] or ctx.sw, cap = sa["stroke-linecap"] or ctx.cap,
        join = sa["stroke-linejoin"] or ctx.join, rule = sa["fill-rule"] or ctx.rule, fs = sa["font-size"] or ctx.fs, anchor = sa["text-anchor"] or ctx.anchor,
        fw = sa["font-weight"] or ctx.fw, dash = sa["stroke-dasharray"] or ctx.dash, fillOp = sa["fill-opacity"] or ctx.fillOp, strokeOp = sa["stroke-opacity"] or ctx.strokeOp,
      }
      if t == "svg" and el ~= ctx.rootSvg then
        local vb = nums(sa.viewBox or "")
        local x, y, w, h = num(sa.x, 0), num(sa.y, 0), num(sa.width, vb[3] or 0), num(sa.height, vb[4] or 0)
        if #vb == 4 and vb[3] > 0 then sub.m = mul(m, mul({ 1, 0, 0, 1, x, y }, { w / vb[3], 0, 0, h / vb[4], -vb[1] * w / vb[3], -vb[2] * h / vb[4] })) end
      end
      for _, c in ipairs(el.c) do if type(c) == "table" then drawEl(c, sub) end end
    elseif t == "text" then
      if not FONT then return end
      local txt = {}
      local function collect(n) for _, c in ipairs(n.c) do if type(c) == "string" then txt[#txt + 1] = c elseif c.tag == "tspan" then collect(c) end end end
      collect(el)
      local s = table.concat(txt):gsub("%s+", " ")
      if s == "" then return end
      local fsz = num(sa["font-size"] or ctx.fs, 16)
      local scale = sqrt(abs(m[1] * m[4] - m[2] * m[3]))
      local px = max(6, floor(fsz * scale + 0.5))
      local bold = (sa["font-weight"] or ctx.fw or "") ; bold = bold == "bold" or (tonumber(bold) or 400) >= 600
      local f = FONT(px, bold)
      local x, y = num(sa.x, 0), num(sa.y, 0)
      local X, Y = m[1] * x + m[3] * y + m[5], m[2] * x + m[4] * y + m[6]
      local w = f:getWidth(s)
      local an = sa["text-anchor"] or ctx.anchor
      if an == "middle" then X = X - w / 2 elseif an == "end" then X = X - w end
      local base = sa["dominant-baseline"] or sa["alignment-baseline"]
      if base == "middle" or base == "central" then Y = Y - f:getHeight() / 2 elseif base == "hanging" then Y = Y else Y = Y - f:getAscent() end
      local fill = sa.fill or ctx.fill or "#000"
      local c = Svg.color(fill, ctx.cur) or { 0, 0, 0, 1 }
      lg.setColor(c[1], c[2], c[3], c[4] * ctx.op * num(sa.opacity, 1))
      lg.setFont(f); lg.print(s, floor(X + 0.5), floor(Y + 0.5))
    else
      local polys, isLine = shapePolys(el, sa, m)
      if polys then
        local sub = setmetatable({ m = m }, { __index = ctx })
        paint(el, sa, sub, polys, isLine)
      end
    end
  end
  local clip = sa["clip-path"] and sa["clip-path"]:match("url%(['\"]?#([^'\")]+)")
  if clip then withClip(setmetatable({ m = m }, { __index = ctx }), clip, body) else body() end
end

local function collectDefs(el, defs, css)
  for _, c in ipairs(el.c) do
    if type(c) == "table" then
      if c.a.id then defs[c.a.id] = c end
      if c.tag == "style" and c.text then
        for sel, body in c.text:gmatch("([^{}]+){([^}]*)}") do
          for s in sel:gmatch("[^,]+") do
            s = s:gsub("^%s+", ""):gsub("%s+$", "")
            local r = css[s] or {}
            for k, v in body:gmatch("([%w%-]+)%s*:%s*([^;]+)") do r[k] = v:gsub("%s+$", "") end
            css[s] = r
          end
        end
      end
      collectDefs(c, defs, css)
    end
  end
end

-- prepara uma árvore para desenhar várias vezes
function Svg.load(str)
  local root = Svg.parse(str)
  local svg
  for _, c in ipairs(root.c) do if type(c) == "table" and c.tag == "svg" then svg = c break end end
  if not svg then return nil end
  local defs, css = {}, {}
  collectDefs(svg, defs, css)
  local vb = nums(svg.a.viewBox or "")
  local w, h = num(svg.a.width, nil), num(svg.a.height, nil)
  if #vb ~= 4 then vb = { 0, 0, w or 24, h or 24 } end
  return { svg = svg, defs = defs, css = next(css) and css or nil, vb = vb, w = w or vb[3], h = h or vb[4], par = svg.a.preserveAspectRatio }
end
-- aspecto natural (largura/altura)
function Svg.aspect(t) return t.vb[3] / max(0.001, t.vb[4]) end

-- desenha no destino atual (que precisa ter stencil) dentro de (x, y, w, h)
function Svg.draw(t, x, y, w, h, cur)
  local vb = t.vb
  local sx, sy = w / vb[3], h / vb[4]
  local par = t.par or ""
  if not par:find("none") then
    local s = min(sx, sy)
    if par:find("slice") then s = max(sx, sy) end
    x = x + (w - vb[3] * s) / 2; y = y + (h - vb[4] * s) / 2; sx, sy = s, s
  end
  local m = { sx, 0, 0, sy, x - vb[1] * sx, y - vb[2] * sy }
  local a = t.svg.a
  local ctx = { m = m, op = num(a.opacity, 1), defs = t.defs, css = t.css, cur = cur or { 0.2, 0.2, 0.25, 1 }, rootSvg = t.svg,
    fill = a.fill or "#000", stroke = a.stroke, sw = a["stroke-width"], cap = a["stroke-linecap"], join = a["stroke-linejoin"], rule = a["fill-rule"],
    fs = a["font-size"], anchor = a["text-anchor"], fw = a["font-weight"], dash = a["stroke-dasharray"], fillOp = a["fill-opacity"], strokeOp = a["stroke-opacity"] }
  if a.style then local sa = styleAttrs(t.svg); ctx.fill = sa.fill or ctx.fill; ctx.stroke = sa.stroke or ctx.stroke; ctx.sw = sa["stroke-width"] or ctx.sw end
  for _, c in ipairs(t.svg.c) do if type(c) == "table" then drawEl(c, ctx) end end
end

-- Canvas pronto (com antisserrilhado): usa MSAA quando a GPU deixa, senão desenha em 2x e reduz.
local MSAA
function Svg.rasterize(t, w, h, cur)
  w, h = max(1, ceil(w)), max(1, ceil(h))
  if MSAA == nil then
    local lim = lg.getSystemLimits()
    MSAA = (lim.canvasmsaa or 0) >= 4 and 4 or 0
  end
  local out = lg.newCanvas(w, h)
  lg.push("all")
  lg.origin(); lg.setScissor(); lg.setStencilTest(); lg.setBlendMode("alpha")
  if MSAA > 0 then
    local ok, tmp = pcall(lg.newCanvas, w, h, { msaa = MSAA })
    if ok then
      lg.setCanvas({ tmp, stencil = true }); lg.clear(0, 0, 0, 0)
      local okd, e = pcall(Svg.draw, t, 0, 0, w, h, cur)
      lg.setCanvas(out); lg.clear(0, 0, 0, 0); lg.setColor(1, 1, 1, 1); lg.setBlendMode("alpha", "premultiplied"); lg.draw(tmp, 0, 0)
      lg.pop(); tmp:release()
      if not okd then print("svg: " .. tostring(e)) end
      return out
    end
    MSAA = 0
  end
  local big = lg.newCanvas(w * 2, h * 2)
  big:setFilter("linear", "linear")
  lg.setCanvas({ big, stencil = true }); lg.clear(0, 0, 0, 0)
  local okd, e = pcall(Svg.draw, t, 0, 0, w * 2, h * 2, cur)
  lg.setCanvas(out); lg.clear(0, 0, 0, 0); lg.setColor(1, 1, 1, 1); lg.setBlendMode("alpha", "premultiplied"); lg.draw(big, 0, 0, 0, 0.5, 0.5)
  lg.pop(); big:release()
  if not okd then print("svg: " .. tostring(e)) end
  return out
end
return Svg
