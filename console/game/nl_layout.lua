-- Layout da vista (árvore que o dom.js manda) em caixas para a tela de 640x480.
-- Nó: [tag, nid, disp, flags, classes, estilo, id, filhos...]; texto é string; svg é ['svg', nid, disp, flags, cls, props, svgId].
-- disp: 'b' bloco, 'i' inline, 'k' inline-block, 'r' linha flex, 'g' grade.
-- Saída: lista de operações de desenho (coordenadas do conteúdo) e lista de focáveis.
local json = require("nl_json")
local L = {}
local floor, max, min, ceil = math.floor, math.max, math.min, math.ceil
local NULL = json.null

local Fonts, Theme -- definidos por init
local svgSize -- função(svgId) -> aspecto
function L.init(fonts, theme, svgAspect) Fonts, Theme, svgSize = fonts, theme, svgAspect end
function L.setTheme(t) Theme = t end

-- ---------- utilidades ----------
local function cls(n, c)
  local s = n[5]
  if not s or s == "" then return false end
  return (" " .. s .. " "):find(" " .. c .. " ", 1, true) ~= nil
end
L.cls = cls
local function sty(n) local s = n[6]; if type(s) ~= "table" then return nil end return s end
local function px(v, base)
  if not v or v == NULL then return nil end
  v = tostring(v)
  local n = tonumber(v:match("^%s*([%d%.%-]+)px")) or tonumber(v:match("^%s*([%d%.%-]+)%s*$"))
  if n then return n end
  local p = tonumber(v:match("^%s*([%d%.]+)%%"))
  if p and base then return base * p / 100 end
  local em = tonumber(v:match("^%s*([%d%.]+)r?em"))
  if em then return em * 15 end
  return nil
end
L.px = px

-- cor de CSS (inclui gradientes: média das cores) -> {r,g,b,a} ou nil
local Svg = require("nl_svg")
local ccache = {}
local function color(v)
  if not v or v == NULL then return nil end
  local c = ccache[v]
  if c ~= nil then return c or nil end
  local s = tostring(v)
  if s:find("gradient") then
    local r, g, b, a, n = 0, 0, 0, 0, 0
    for col in s:gmatch("(#%x+)") do local k = Svg.color(col); if k then r, g, b, a, n = r + k[1], g + k[2], b + k[3], a + k[4], n + 1 end end
    for col in s:gmatch("(rgba?%b())") do local k = Svg.color(col); if k then r, g, b, a, n = r + k[1], g + k[2], b + k[3], a + k[4], n + 1 end end
    for col in s:gmatch("(hsla?%b())") do local k = Svg.color(col); if k then r, g, b, a, n = r + k[1], g + k[2], b + k[3], a + k[4], n + 1 end end
    c = n > 0 and { r / n, g / n, b / n, a / n } or false
  else
    local first = s:match("^%s*(#%x+)") or s:match("^%s*(rgba?%b())") or s:match("^%s*(hsla?%b())") or s:match("^%s*([%a]+)%s*$") or s:match("^%s*([%a]+)%s")
    if first == "none" or first == "transparent" or first == "inherit" or first == "initial" or first == "unset" or first == "currentColor" then c = false
    else c = first and Svg.color(first) or false end
    if c and s:find("url%(") then c = false end
  end
  ccache[v] = c
  return c or nil
end
L.color = color

-- ---------- estilo calculado ----------
-- st: {font, fc (cor do texto), bold, size, align, op}
local HSIZE = { h1 = 26, h2 = 21, h3 = 17, h4 = 16, h5 = 15, h6 = 14 }
local function childStyle(n, p)
  local s = sty(n)
  local tag = n[1]
  local size, bold, fc, align, italic = p.size, p.bold, p.fc, p.align, p.italic
  if HSIZE[tag] then size = HSIZE[tag]; bold = true end
  if tag == "b" or tag == "strong" or tag == "th" then bold = true end
  if tag == "em" or tag == "i" and not s then italic = true end
  if tag == "small" or tag == "sub" or tag == "sup" then size = max(11, size - 2) end
  if tag == "button" then align = "center" end
  if s then
    local fs = px(s.fs)
    if fs then size = fs end
    if s.fw then local w = tonumber(s.fw) or (s.fw == "bold" and 700 or 400); bold = w >= 600 end
    if s.c then local c = color(s.c); if c then fc = c end end
    if s.ta then align = s.ta == "center" and "center" or (s.ta == "right" or s.ta == "end") and "right" or "left" end
    if s.fst == "italic" then italic = true end
  end
  -- escala: CSS do site é pensado para celular; no console ~1x, sem descer de 11 px
  local sz = max(11, min(30, floor(size + 0.5)))
  return { size = size, bold = bold, fc = fc, align = align, italic = italic, font = Fonts.get(sz, bold), tt = s and s.tt or p.tt }
end
L.childStyle = childStyle
function L.rootStyle()
  return { size = 15, bold = false, fc = Theme.text, align = "left", font = Fonts.get(15, false) }
end

-- ---------- texto ----------
local function words(s, st, items, pre)
  if st.tt == "uppercase" then s = s:upper() end
  if pre then
    for line, nl in s:gmatch("([^\n]*)(\n?)") do
      if line ~= "" then items[#items + 1] = { t = "w", s = line, st = st, w = st.font:getWidth(line) } end
      if nl ~= "" then items[#items + 1] = { t = "br" } end
    end
    return
  end
  -- espaços em volta viram um só; quebras de linha de verdade só com <br>
  local lead = s:match("^%s") ~= nil
  if lead then items[#items + 1] = { t = "sp", st = st } end
  for w, sp in s:gmatch("(%S+)(%s*)") do
    items[#items + 1] = { t = "w", s = w, st = st, w = st.font:getWidth(w) }
    if sp ~= "" then items[#items + 1] = { t = "sp", st = st } end
  end
end

-- ---------- caixa ----------
-- out: {ops = {}, foc = {}}; op = {k='rect'|'text'|'svg'|'line'|'ring', ...}
local function push(out, op) local o = out.ops; o[#o + 1] = op end

local function offset(out, from, dx, dy)
  local o = out.ops
  for i = from, #o do local p = o[i]; p.x = p.x + dx; p.y = p.y + dy end
end
local function offsetFoc(out, from, dx, dy)
  local f = out.foc
  for i = from, #f do local p = f[i]; p.x = p.x + dx; p.y = p.y + dy end
end

local layBlock, layInline, layAtomic
local function hasText(n)
  for i = 8, #n do local c = n[i]; if type(c) == "string" and c:find("%S") then return true end if type(c) == "table" and c[1] ~= "svg" and hasText(c) then return true end end
  return false
end
L.hasText = hasText
local function textOf(n)
  if type(n) == "string" then return n end
  if n[1] == "svg" then return "" end
  local t = {}
  for i = 8, #n do t[#t + 1] = textOf(n[i]) end
  return table.concat(t)
end
L.textOf = textOf

-- tamanho de um svg a partir de width/height, estilo e classes
local function svgBox(n, availW)
  local p = n[6]; if type(p) ~= "table" then p = {} end
  local s = type(p.s) == "table" and p.s or {}
  local asp = svgSize(n[7]) or 1
  local w = px(s.w, availW) or px(p.w, availW)
  local h = px(s.h) or px(p.h)
  local c = n[5] or ""
  if not w and not h then
    if c:find("face") then w = 40
    elseif c:find("flag") then w = 22
    elseif n[3] == "b" then w = min(availW, 180)
    else h = 18 end
  end
  if w and not h then h = w / asp elseif h and not w then w = h * asp end
  if w > availW then h = h * availW / w; w = availW end
  return floor(w + 0.5), floor(h + 0.5)
end
L.svgBox = svgBox

-- quebra os itens em linhas e posiciona
local function flow(items, x, y, w, align, out, lineGap)
  lineGap = lineGap or 3
  local lines, line, lw = {}, {}, 0
  local function finish()
    -- tira espaço do fim
    while #line > 0 and line[#line].t == "sp" do lw = lw - line[#line].w; line[#line] = nil end
    lines[#lines + 1] = { items = line, w = lw }
    line, lw = {}, 0
  end
  for _, it in ipairs(items) do
    if it.t == "br" then finish()
    elseif it.t == "sp" then
      if #line > 0 and line[#line].t ~= "sp" then it.w = it.st.font:getWidth(" "); line[#line + 1] = it; lw = lw + it.w end
    else
      local iw = it.w
      if lw + iw > w and #line > 0 then finish() end
      if it.t == "w" and iw > w then
        -- palavra maior que a linha: corta por caracteres
        local s, f = it.s, it.st.font
        local cur = ""
        for _, ch in utf8.codes(s) do
          local c = utf8.char(ch)
          if f:getWidth(cur .. c) > w and cur ~= "" then
            line[#line + 1] = { t = "w", s = cur, st = it.st, w = f:getWidth(cur) }; lw = lw + line[#line].w; finish(); cur = c
          else cur = cur .. c end
        end
        if cur ~= "" then line[#line + 1] = { t = "w", s = cur, st = it.st, w = f:getWidth(cur) }; lw = lw + line[#line].w end
      else
        line[#line + 1] = it; lw = lw + iw
      end
    end
  end
  if #line > 0 then finish() end
  local cy, maxw = y, 0
  for li, ln in ipairs(lines) do
    local lh, asc = 0, 0
    for _, it in ipairs(ln.items) do
      if it.t == "w" or it.t == "sp" then lh = max(lh, it.st.font:getHeight()); asc = max(asc, it.st.font:getAscent())
      elseif it.t == "box" then lh = max(lh, it.h) end
    end
    if lh == 0 then lh = ln.items[1] and 0 or 6 end
    local lx = x
    if align == "center" then lx = x + floor((w - ln.w) / 2) elseif align == "right" then lx = x + w - ln.w end
    for _, it in ipairs(ln.items) do
      if it.t == "w" then
        local fh = it.st.font:getHeight()
        push(out, { k = "text", x = lx, y = cy + floor((lh - fh) / 2), s = it.s, font = it.st.font, c = it.st.fc, link = it.link })
        if it.u then push(out, { k = "rect", x = lx, y = cy + lh - 2, w = it.w, h = 1, c = it.st.fc }) end
      elseif it.t == "box" then
        local by = cy + floor((lh - it.h) / 2)
        local o = it.out
        for _, op in ipairs(o.ops) do op.x = op.x + lx; op.y = op.y + by; push(out, op) end
        for _, f in ipairs(o.foc) do f.x = f.x + lx; f.y = f.y + by; out.foc[#out.foc + 1] = f end
      end
      lx = lx + (it.w or 0)
    end
    maxw = max(maxw, ln.w)
    cy = cy + lh + (li < #lines and lineGap or 0)
  end
  return cy - y, maxw
end

-- coleta itens inline (texto + caixas atômicas) de um nó inline
local function collect(n, st, items, availW, pre)
  for i = 8, #n do
    local c = n[i]
    if type(c) == "string" then
      if c == "\n" then items[#items + 1] = { t = "br" } else words(c, st, items, pre) end
    elseif c[1] == "svg" then
      local w, h = svgBox(c, availW)
      local o = { ops = { { k = "svg", x = 0, y = 0, w = w, h = h, id = c[7] } }, foc = {} }
      if c[2] ~= 0 then o.foc[1] = { x = 0, y = 0, w = w, h = h, nid = c[2], n = c } end
      items[#items + 1] = { t = "box", w = w + 2, h = h, out = o }
    else
      local d = c[3]
      local cst = childStyle(c, st)
      if d == "i" and (c[2] == 0) and c[1] ~= "input" and c[1] ~= "select" and c[1] ~= "textarea" and not L.isBar(c) and not L.isBadge(c) then
        local before = #items
        collect(c, cst, items, availW, pre or (sty(c) and sty(c).ws == "pre-wrap"))
        if c[1] == "a" then for k = before + 1, #items do items[k].u = true end end
      else
        -- caixa atômica (inline-block, botão, campo, bloco dentro de inline)
        local o = { ops = {}, foc = {} }
        local w, h = layAtomic(c, cst, availW, o)
        items[#items + 1] = { t = "box", w = w + 4, h = h, out = o }
      end
    end
  end
end

-- barra de progresso: elemento sem texto com width% e fundo
function L.isBar(n)
  local s = sty(n)
  if not s or not s.w or not tostring(s.w):find("%%") then return false end
  if hasText(n) then return false end
  return s.bg ~= nil
end
function L.isBadge(n)
  local s = sty(n)
  return s and s.bg and (n[3] == "i" or n[3] == "k") and color(s.bg) and hasText(n) and #textOf(n) < 24 and n[2] == 0
end
local function barTrack(n)
  -- trilho: filho único é a barra
  local kids, bar = 0, nil
  for i = 8, #n do local c = n[i]; if type(c) == "table" then kids = kids + 1; if L.isBar(c) then bar = c end elseif c:find("%S") then return nil end end
  if kids == 1 and bar then return bar end
  return nil
end

-- preenchimento/fundo da caixa
local BTN_PAD = 6
local function boxDeco(n, st)
  local s = sty(n)
  local focusable = n[2] ~= 0 and (n[4] % 2 == 1)
  local bg = s and s.bg and color(s.bg)
  local pad, radius = 0, 0
  if s and s.br then radius = min(16, px(s.br) or 8) end
  if bg and bg[4] < 0.04 then bg = nil end
  if bg then pad = 6 end
  local tag = n[1]
  if focusable and (tag == "button" or tag == "a" or cls(n, "row") or cls(n, "btn") or cls(n, "chip")) then
    pad = max(pad, BTN_PAD)
    if not bg then bg = Theme.btn end
    if radius == 0 then radius = 8 end
  end
  if cls(n, "card") or cls(n, "yr") then pad = max(pad, 8); bg = bg or Theme.card; radius = max(radius, 10) end
  if cls(n, "sec") then pad = 0 end
  local border = s and (s.bd or s.bl or s.bc)
  local bc = nil
  if border and not tostring(border):find("none") and not tostring(border):match("^%s*0") then bc = color(tostring(border):match("(#%x+)") or tostring(border):match("(rgba?%b())") or "") end
  return bg, pad, radius, bc
end

local function blockGap(n)
  local t = n[1]
  if t == "p" or t == "ul" or t == "ol" then return 5 end
  if HSIZE[t] then return 4 end
  if cls(n, "card") or cls(n, "yr") or cls(n, "row") then return 6 end
  return 3
end

-- caixa atômica: mede com a largura disponível e encolhe para o conteúdo
layAtomic = function(n, st, availW, out)
  local s = sty(n)
  local fixedW = s and px(s.w, availW)
  if n[1] == "input" or n[1] == "select" or n[1] == "textarea" then return L.control(n, st, availW, out) end
  if L.isBar(n) then
    local w = fixedW or availW
    local c = color(s.bg) or Theme.accent
    push(out, { k = "rect", x = 0, y = 0, w = w, h = 8, c = c, r = 4 })
    return w, 8
  end
  local w, h = layBlock(n, st, 0, 0, min(availW, fixedW or availW), out, true)
  if fixedW and fixedW <= availW and not hasText(n) then w = max(w, fixedW) end
  local fh = s and px(s.h)
  if fh and fh <= 120 and not hasText(n) then h = max(h, fh) end
  return w, h
end

-- largura máxima do conteúdo (para dividir linhas flex)
local function natural(n, st, availW)
  local o = { ops = {}, foc = {} }
  local w, h = layAtomic(n, st, availW, o)
  return w, h, o
end

-- bloco: devolve (largura usada, altura). shrink=true: largura = conteúdo
layBlock = function(n, st, x, y, w, out, shrink)
  local d = n[3]
  local opsStart, focStart = #out.ops + 1, #out.foc + 1
  local bg, pad, radius, bc = boxDeco(n, st)
  local s = sty(n)
  local nid = n[2]
  local focusable = nid ~= 0 and (n[4] % 2 == 1)
  local disabled = n[4] % 4 >= 2
  -- rótulo da barra de progresso: trilho + barra
  local bar = barTrack(n)
  if bar then
    local bw = s and px(s.w, w) or w
    if shrink and not (s and px(s.w, w)) then bw = min(w, 120) end
    local tc = bg or Theme.track
    push(out, { k = "rect", x = x, y = y, w = bw, h = 8, c = tc, r = 4 })
    local bs = sty(bar)
    local frac = (tonumber(tostring(bs.w):match("([%d%.]+)%%")) or 0) / 100
    push(out, { k = "rect", x = x, y = y, w = floor(bw * min(1, frac)), h = 8, c = color(bs.bg) or Theme.accent, r = 4 })
    return bw, 8
  end
  local innerX, innerY, innerW = x + pad, y + pad, w - pad * 2
  if bg then push(out, { k = "rect", x = x, y = y, w = w, h = 0, c = bg, r = radius, bc = bc, _deco = true }) end
  local deco = bg and out.ops[#out.ops] or nil
  local usedW, h = 0, 0
  local gap = s and px(s.gap) or nil
  if d == "r" or d == "g" then
    usedW, h = L.layRow(n, st, innerX, innerY, innerW, out, d, gap, shrink)
  else
    -- bloco: inline em linhas, blocos empilhados
    local items = {}
    local cy = innerY
    local first = true
    local pre = s and (s.ws == "pre-wrap" or s.ws == "pre" or s.ws == "pre-line")
    local function flush()
      if #items == 0 then return end
      local only = true
      for _, it in ipairs(items) do if it.t ~= "sp" and it.t ~= "br" then only = false break end end
      if only then items = {} return end
      if not first then cy = cy + 2 end
      local fh, fw = flow(items, innerX, cy, innerW, st.align, out)
      cy = cy + fh; usedW = max(usedW, fw); items = {}; first = false
    end
    for i = 8, #n do
      local c = n[i]
      if type(c) == "string" then
        if c == "\n" then items[#items + 1] = { t = "br" } else words(c, st, items, pre) end
      elseif c[1] == "svg" then
        if c[3] == "b" then
          flush()
          local sw, sh = svgBox(c, innerW)
          local sx = innerX
          if st.align == "center" then sx = innerX + floor((innerW - sw) / 2) end
          push(out, { k = "svg", x = sx, y = cy, w = sw, h = sh, id = c[7] })
          if c[2] ~= 0 then out.foc[#out.foc + 1] = { x = sx, y = cy, w = sw, h = sh, nid = c[2], n = c } end
          cy = cy + sh; usedW = max(usedW, sw); first = false
        else
          local sw, sh = svgBox(c, innerW)
          local o = { ops = { { k = "svg", x = 0, y = 0, w = sw, h = sh, id = c[7] } }, foc = {} }
          if c[2] ~= 0 then o.foc[1] = { x = 0, y = 0, w = sw, h = sh, nid = c[2], n = c } end
          items[#items + 1] = { t = "box", w = sw + 3, h = sh, out = o }
        end
      else
        local cd = c[3]
        local cst = childStyle(c, st)
        local inlineLike = cd == "i" or cd == "k" or ((c[1] == "button" or c[1] == "input" or c[1] == "select") and cd ~= "b" and cd ~= "r" and cd ~= "g")
        if inlineLike then
          if cd == "i" and c[2] == 0 and not L.isBar(c) and not L.isBadge(c) and c[1] ~= "input" and c[1] ~= "select" and c[1] ~= "textarea" then
            local before = #items
            collect(c, cst, items, innerW, pre)
            if c[1] == "a" then for k = before + 1, #items do items[k].u = true end end
          else
            local o = { ops = {}, foc = {} }
            local aw, ah = layAtomic(c, cst, innerW, o)
            items[#items + 1] = { t = "box", w = aw + 4, h = ah, out = o }
          end
        else
          flush()
          if not first then cy = cy + (gap or blockGap(c)) end
          local cs = sty(c)
          local cw = innerW
          local fw = cs and px(cs.w, innerW)
          if fw and fw < innerW then cw = fw end
          local bw, bh = layBlock(c, cst, innerX, cy, cw, out, shrink or (fw ~= nil and fw < innerW))
          if st.align == "center" and bw < innerW and (c[2] ~= 0 or shrink) then
            -- centraliza blocos estreitos (botões, rostos)
          end
          cy = cy + bh; usedW = max(usedW, shrink and bw or cw); first = false
        end
      end
    end
    flush()
    h = cy - innerY
  end
  local fh = s and px(s.h)
  if fh and fh > h and fh <= 220 and not hasText(n) then h = fh end
  local ar = s and s.ar
  if ar and not hasText(n) and h < 4 then local a = tonumber(tostring(ar):match("^([%d%.]+)")) or 1; h = innerW / a end
  local totalW = shrink and (usedW + pad * 2) or w
  local totalH = h + pad * 2
  if deco then deco.w = totalW; deco.h = totalH end
  if focusable then
    out.foc[#out.foc + 1] = { x = x, y = y, w = totalW, h = totalH, nid = nid, n = n, dis = disabled }
  end
  if disabled and focusable then push(out, { k = "dim", x = x, y = y, w = totalW, h = totalH, r = radius }) end
  if n[4] % 8 >= 4 and focusable then push(out, { k = "rect", x = x + 1, y = y + 1, w = totalW - 2, h = totalH - 2, c = nil, bc = Theme.accent, r = radius }) end
  return totalW, totalH
end

-- linha flex / grade
function L.layRow(n, st, x, y, w, out, d, gap, shrink)
  gap = gap or 6
  local s = sty(n)
  local kids = {}
  for i = 8, #n do
    local c = n[i]
    if type(c) == "string" then
      if c:find("%S") then kids[#kids + 1] = { 'span', 0, 'i', 0, '', NULL, '', c } end
    else kids[#kids + 1] = c end
  end
  if #kids == 0 then return 0, 0 end
  -- colunas de grade: "repeat(4, ...)" ou lista
  local cols
  if d == "g" and s and s.gtc then
    local g = tostring(s.gtc)
    local r = tonumber(g:match("repeat%(%s*(%d+)"))
    if r then cols = r else
      local k = 0; for _ in g:gsub("%b()", "x"):gmatch("%S+") do k = k + 1 end
      if k > 0 then cols = k end
    end
  end
  local measured = {}
  local function meas(i, aw)
    local c = kids[i]
    local cst = childStyle(c, st)
    if c[1] == "svg" then
      local sw, sh = svgBox(c, aw)
      local o = { ops = { { k = "svg", x = 0, y = 0, w = sw, h = sh, id = c[7] } }, foc = {} }
      if c[2] ~= 0 then o.foc[1] = { x = 0, y = 0, w = sw, h = sh, nid = c[2], n = c } end
      return sw, sh, o
    end
    return natural(c, cst, aw)
  end
  local rows = {}
  if cols then
    -- grade com colunas iguais (labirinto, teclado do cofre, grades de cartões)
    cols = max(1, min(cols, #kids))
    local cw = (w - gap * (cols - 1)) / cols
    if cw < 26 and cols > 1 then gap = 0; cw = w / cols end
    local row
    for i = 1, #kids do
      if (i - 1) % cols == 0 then row = { items = {}, h = 0 }; rows[#rows + 1] = row end
      local c = kids[i]
      local o = { ops = {}, foc = {} }
      local cst = childStyle(c, st)
      local bw, bh
      if c[1] == "svg" then bw, bh, o = meas(i, cw) else bw, bh = layBlock(c, cst, 0, 0, floor(cw), o, false) end
      local cs = sty(c)
      if cs and cs.ar then bh = max(bh, cw / (tonumber(tostring(cs.ar):match("^([%d%.]+)")) or 1)) end
      row.items[#row.items + 1] = { o = o, w = floor(cw), h = bh, x = ((i - 1) % cols) * (cw + gap) }
      row.h = max(row.h, bh)
    end
  else
    -- flex: mede todos; se cabem numa linha, ficam lado a lado; senão o maior encolhe ou quebra linha
    local total, ws, hs, os = 0, {}, {}, {}
    for i = 1, #kids do ws[i], hs[i], os[i] = meas(i, w); total = total + ws[i] end
    total = total + gap * (#kids - 1)
    local wrap = s and s.fwr == "wrap"
    if total > w and not wrap and #kids <= 4 then
      -- o maior vira flexível
      local big, bw = 1, 0
      for i = 1, #kids do if ws[i] > bw then big, bw = i, ws[i] end end
      local others = total - ws[big]
      if others < w * 0.7 then
        local aw = w - others
        local c = kids[big]
        local o = { ops = {}, foc = {} }
        local nw, nh = layBlock(c, childStyle(c, st), 0, 0, floor(aw), o, true)
        ws[big], hs[big], os[big] = nw, nh, o
        total = others + nw
      else wrap = true end
    elseif total > w then wrap = true end
    local row = { items = {}, h = 0, w = 0 }
    rows[1] = row
    for i = 1, #kids do
      if row.w > 0 and row.w + ws[i] > w then row = { items = {}, h = 0, w = 0 }; rows[#rows + 1] = row end
      row.items[#row.items + 1] = { o = os[i], w = ws[i], h = hs[i], x = row.w }
      row.w = row.w + ws[i] + gap; row.h = max(row.h, hs[i])
    end
    -- justify-content / centro
    local jc = s and s.jc
    for _, r in ipairs(rows) do
      local used = r.w - gap
      if jc == "space-between" and #r.items > 1 and not shrink then
        local extra = (w - used) / (#r.items - 1)
        for k, it in ipairs(r.items) do it.x = it.x + extra * (k - 1) end
      elseif (jc == "center" or st.align == "center") and not shrink then
        for _, it in ipairs(r.items) do it.x = it.x + floor((w - used) / 2) end
      elseif (jc == "flex-end" or jc == "end") and not shrink then
        for _, it in ipairs(r.items) do it.x = it.x + (w - used) end
      end
    end
  end
  local cy, usedW = y, 0
  for ri, r in ipairs(rows) do
    for _, it in ipairs(r.items) do
      local dy = floor((r.h - it.h) / 2)
      for _, op in ipairs(it.o.ops) do op.x = op.x + x + it.x; op.y = op.y + cy + dy; push(out, op) end
      for _, f in ipairs(it.o.foc) do f.x = f.x + x + it.x; f.y = f.y + cy + dy; out.foc[#out.foc + 1] = f end
      usedW = max(usedW, it.x + it.w)
    end
    cy = cy + r.h + (ri < #rows and gap or 0)
  end
  return usedW, cy - y
end

-- campos de formulário
function L.control(n, st, availW, out)
  local x = n[8]; if type(x) ~= "table" then x = {} end
  local ty = x.ty or "text"
  local f = Fonts.get(14, false)
  local nid = n[2]
  local foc = { nid = nid, n = n, ctl = n[1], ty = ty, x = 0, y = 0 }
  local w, h
  if n[1] == "select" then
    local label = ""
    local opts = x.opts or {}
    local si = (x.si or 0) + 1
    if opts[si] then label = opts[si][2] end
    w = min(availW, max(120, f:getWidth(label) + 46)); h = 28
    push(out, { k = "rect", x = 0, y = 0, w = w, h = h, c = Theme.field, r = 6, bc = Theme.line })
    push(out, { k = "text", x = 8, y = 5, s = label, font = f, c = Theme.text, clip = w - 34 })
    push(out, { k = "text", x = w - 22, y = 5, s = "◂▸", font = f, c = Theme.dim })
  elseif ty == "checkbox" or ty == "radio" then
    w, h = 24, 24
    push(out, { k = "rect", x = 0, y = 0, w = w, h = h, c = Theme.field, r = ty == "radio" and 12 or 5, bc = Theme.line })
    if (n[4] % 8) >= 4 then push(out, { k = "text", x = 4, y = 2, s = "✔", font = Fonts.get(16, true), c = Theme.accent }) end
  elseif ty == "color" then
    w, h = 56, 28
    local c = Svg.color(x.v or "#000000") or { 0, 0, 0, 1 }
    push(out, { k = "rect", x = 0, y = 0, w = w, h = h, c = Theme.field, r = 6, bc = Theme.line })
    push(out, { k = "rect", x = 4, y = 4, w = w - 8, h = h - 8, c = c, r = 4 })
  elseif ty == "range" then
    w, h = min(availW, 220), 24
    local mn, mx = tonumber(x.min) or 0, tonumber(x.max) or 100
    local v = tonumber(x.v) or mn
    local fr = (v - mn) / max(1e-9, mx - mn)
    push(out, { k = "rect", x = 0, y = 9, w = w, h = 6, c = Theme.track, r = 3 })
    push(out, { k = "rect", x = 0, y = 9, w = floor(w * fr), h = 6, c = Theme.accent, r = 3 })
    push(out, { k = "rect", x = floor(w * fr) - 7, y = 4, w = 14, h = 16, c = Theme.text, r = 7 })
  else
    local v = x.v or ""
    local ph = v == "" and x.ph or nil
    if n[1] == "textarea" then
      w = availW
      local shown = v
      if #shown > 1800 then shown = shown:sub(1, 1800) .. "…" end
      local items = {}
      words(shown ~= "" and shown or (x.ph or ""), { font = f, fc = shown ~= "" and Theme.text or Theme.dim }, items, true)
      local o = { ops = {}, foc = {} }
      local th = flow(items, 6, 5, w - 12, "left", o)
      h = max(48, th + 10)
      push(out, { k = "rect", x = 0, y = 0, w = w, h = h, c = Theme.field, r = 6, bc = Theme.line })
      for _, op in ipairs(o.ops) do push(out, op) end
    else
      local shown = ty == "password" and string.rep("•", #v) or v
      w = min(availW, max(160, f:getWidth(shown) + 20)); h = 28
      push(out, { k = "rect", x = 0, y = 0, w = w, h = h, c = Theme.field, r = 6, bc = Theme.line })
      push(out, { k = "text", x = 8, y = 5, s = ph or shown, font = f, c = ph and Theme.dim or Theme.text, clip = w - 14 })
    end
  end
  foc.w, foc.h = w, h
  if nid ~= 0 then out.foc[#out.foc + 1] = foc end
  return w, h
end

function L.block(n, st, x, y, w, out, shrink) return layBlock(n, st, x, y, w, out, shrink) end
return L
