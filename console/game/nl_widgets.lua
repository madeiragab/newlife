local utf8 = require("utf8")
-- Teclado na tela, lista de opções (select) e paleta de cores, tudo pelo controle.
local Svg = require("nl_svg")
local lg = love.graphics
local Wd = {}
local W, H = 640, 480
local active -- {kind, ...}
local Fonts, ThemeF
function Wd.init(fonts, themeFn) Fonts, ThemeF = fonts, themeFn end
function Wd.isOpen() return active ~= nil end

-- ---------- teclado ----------
local PAGES = {
  { "1234567890", "qwertyuiop", "asdfghjklç", "zxcvbnm-'.", },
  { "áàâãäéèêëí", "ìîïóòôõöúù", "ûüñçÁÉÍÓÚÃ", "ÕÂÊÔÇ!?,@&" },
}
local SPECIAL = { "⇧", "Ãé", "Espaço", "⌫", "OK" }
local function chars(s) local t = {}; for _, c in utf8.codes(s) do t[#t + 1] = utf8.char(c) end return t end

function Wd.openText(entry, value, onChange, onDone, numeric, maxLen, label)
  active = { kind = "text", v = value or "", onChange = onChange, onDone = onDone, row = 2, col = 1, page = 1, shift = false, numeric = numeric, max = maxLen, label = label or "" }
  if numeric then active.row = 1 end
end
local function rowsOf(a)
  if a.numeric then return { chars("123"), chars("456"), chars("789"), chars("-0,") }, true end
  local r = {}
  for i, s in ipairs(PAGES[a.page]) do
    local c = chars(s)
    if a.shift then for k = 1, #c do c[k] = c[k]:upper() end end
    r[i] = c
  end
  return r, false
end
local function textKey(a, key)
  if key == "⌫" then
    local n = utf8.len(a.v)
    if n and n > 0 then a.v = a.v:sub(1, utf8.offset(a.v, n) - 1) end
  elseif key == "Espaço" then a.v = a.v .. " "
  elseif key == "⇧" then a.shift = not a.shift; return
  elseif key == "Ãé" then a.page = a.page == 1 and 2 or 1; return
  elseif key == "OK" then local d = a.onDone; active = nil; if d then d(a.v) end return
  else
    if a.max and a.max > 0 and (utf8.len(a.v) or 0) >= a.max then return end
    a.v = a.v .. key
    if a.shift and a.page == 1 then a.shift = false end
  end
  if a.onChange then a.onChange(a.v) end
end

-- ---------- select ----------
function Wd.openSelect(opts, si, onPick, label)
  active = { kind = "select", opts = opts, i = (si or 0) + 1, onPick = onPick, top = 1, label = label or "" }
end
-- ---------- cor ----------
local PALETTE = { "#000000", "#3B2A20", "#5A3825", "#8B5A2B", "#B07A4A", "#D9A066", "#F2D3A2", "#FFFFFF", "#9E9E9E", "#E53935", "#FF7043", "#FFB300", "#FFEB3B", "#8BC34A", "#2E7D32", "#26C6DA", "#1E88E5", "#3949AB", "#7E57C2", "#AB47BC", "#EC407A", "#F48FB1", "#795548", "#607D8B" }
function Wd.openColor(value, onPick)
  local i = 1
  for k, c in ipairs(PALETTE) do if c:lower() == (value or ""):lower() then i = k end end
  active = { kind = "color", i = i, onPick = onPick }
end

-- ---------- entrada ----------
function Wd.input(act)
  local a = active
  if not a then return false end
  if a.kind == "text" then
    local rows, num = rowsOf(a)
    local nrows = #rows + (num and 1 or 1)
    if act == "up" then a.row = a.row > 1 and a.row - 1 or nrows
    elseif act == "down" then a.row = a.row < nrows and a.row + 1 or 1
    elseif act == "left" or act == "right" then
      local len = a.row <= #rows and #rows[a.row] or (num and 3 or #SPECIAL)
      a.col = a.col + (act == "left" and -1 or 1)
      if a.col < 1 then a.col = len elseif a.col > len then a.col = 1 end
    elseif act == "a" then
      local key
      if a.row <= #rows then key = rows[a.row][math.min(a.col, #rows[a.row])]
      else
        local sp = num and { "⌫", "Espaço", "OK" } or SPECIAL
        key = sp[math.min(a.col, #sp)]
      end
      if key then textKey(a, key) end
    elseif act == "x" then textKey(a, "⌫")
    elseif act == "y" then textKey(a, "Espaço")
    elseif act == "start" then textKey(a, "OK")
    elseif act == "b" then textKey(a, "OK")
    elseif act == "l1" or act == "r1" then a.page = a.page == 1 and 2 or 1
    end
    local rows2 = rowsOf(a)
    if a.row <= #rows2 then a.col = math.min(a.col, #rows2[a.row]) end
    return true
  elseif a.kind == "select" then
    local n = #a.opts
    if act == "up" then a.i = a.i > 1 and a.i - 1 or n
    elseif act == "down" then a.i = a.i < n and a.i + 1 or 1
    elseif act == "l2" or act == "left" then a.i = math.max(1, a.i - 8)
    elseif act == "r2" or act == "right" then a.i = math.min(n, a.i + 8)
    elseif act == "a" then
      local o = a.opts[a.i]
      if o and o[3] ~= 1 then active = nil; a.onPick(a.i - 1) end
    elseif act == "b" then active = nil end
    return true
  elseif a.kind == "color" then
    local cols = 8
    if act == "left" then a.i = a.i > 1 and a.i - 1 or #PALETTE
    elseif act == "right" then a.i = a.i < #PALETTE and a.i + 1 or 1
    elseif act == "up" then a.i = a.i - cols; if a.i < 1 then a.i = a.i + #PALETTE end
    elseif act == "down" then a.i = a.i + cols; if a.i > #PALETTE then a.i = a.i - #PALETTE end
    elseif act == "a" then active = nil; a.onPick(PALETTE[a.i])
    elseif act == "b" then active = nil end
    return true
  end
  return false
end
-- teclado de verdade (PC)
function Wd.textinput(t)
  local a = active
  if a and a.kind == "text" then
    if a.max and a.max > 0 and (utf8.len(a.v) or 0) >= a.max then return true end
    a.v = a.v .. t; if a.onChange then a.onChange(a.v) end
    return true
  end
  return false
end
function Wd.key(k)
  local a = active
  if not a then return false end
  if a.kind == "text" then
    if k == "backspace" then textKey(a, "⌫"); return true end
    if k == "return" or k == "kpenter" then textKey(a, "OK"); return true end
    if k == "escape" then textKey(a, "OK"); return true end
    return true -- letras chegam por textinput
  end
  return false
end

-- ---------- desenho ----------
local function setC(c, al) lg.setColor(c[1], c[2], c[3], (c[4] or 1) * (al or 1)) end
function Wd.draw()
  local a = active
  if not a then return end
  local T = ThemeF()
  lg.setColor(0, 0, 0, 0.55); lg.rectangle("fill", 0, 0, W, H)
  if a.kind == "text" then
    local rows, num = rowsOf(a)
    local kw, kh, gap = num and 90 or 56, 40, 4
    local cols = num and 3 or 10
    local bw = cols * kw + (cols - 1) * gap
    local x0 = math.floor((W - bw) / 2)
    local y0 = H - (#rows + 1) * (kh + gap) - 14
    -- campo
    setC(T.card); lg.rectangle("fill", 20, y0 - 74, W - 40, 62, 10, 10)
    lg.setFont(Fonts.get(13, true)); setC(T.dim); lg.print(a.label ~= "" and a.label or "Digite", 32, y0 - 68)
    lg.setFont(Fonts.get(20, true)); setC(T.text)
    local shown = a.v
    local f = Fonts.get(20, true)
    while f:getWidth(shown) > W - 80 and #shown > 0 do shown = shown:sub(2) end
    local blink = (love.timer.getTime() % 1) < 0.5 and "|" or ""
    lg.print(shown .. blink, 32, y0 - 46)
    -- teclas
    for r, row in ipairs(rows) do
      for c, key in ipairs(row) do
        local x, y = x0 + (c - 1) * (kw + gap), y0 + (r - 1) * (kh + gap)
        local on = a.row == r and a.col == c
        setC(on and T.focus or T.btn); lg.rectangle("fill", x, y, kw, kh, 8, 8)
        lg.setFont(Fonts.get(18, true)); setC(on and { 0.1, 0.1, 0.15, 1 } or T.text)
        lg.printf(key, x, y + 9, kw, "center")
      end
    end
    local sp = num and { "⌫", "Espaço", "OK" } or SPECIAL
    local sw = math.floor((bw - (#sp - 1) * gap) / #sp)
    local y = y0 + #rows * (kh + gap)
    for c, key in ipairs(sp) do
      local x = x0 + (c - 1) * (sw + gap)
      local on = a.row == #rows + 1 and a.col == c
      setC(on and T.focus or T.btn); lg.rectangle("fill", x, y, sw, kh, 8, 8)
      lg.setFont(Fonts.get(15, true)); setC(on and { 0.1, 0.1, 0.15, 1 } or T.text)
      lg.printf(key, x, y + 11, sw, "center")
    end
    lg.setFont(Fonts.get(11, false)); setC(T.dim)
    lg.printf("A tecla  ·  X apagar  ·  Y espaço  ·  L1/R1 acentos  ·  START ou B confirma", 0, H - 13, W, "center")
  elseif a.kind == "select" then
    local n = #a.opts
    local rowH, vis = 30, 12
    if a.i < a.top then a.top = a.i elseif a.i >= a.top + vis then a.top = a.i - vis + 1 end
    local bh = math.min(n, vis) * rowH + 40
    local y0 = math.floor((H - bh) / 2)
    setC(T.card); lg.rectangle("fill", 80, y0, W - 160, bh, 12, 12)
    lg.setFont(Fonts.get(13, true)); setC(T.dim); lg.print(a.label ~= "" and a.label or "Escolha", 96, y0 + 10)
    for k = a.top, math.min(n, a.top + vis - 1) do
      local o = a.opts[k]
      local y = y0 + 32 + (k - a.top) * rowH
      if k == a.i then setC(T.focus); lg.rectangle("fill", 88, y, W - 176, rowH - 2, 8, 8) end
      lg.setFont(Fonts.get(16, k == a.i)); setC(k == a.i and { 0.1, 0.1, 0.15, 1 } or (o[3] == 1 and T.dim or T.text))
      lg.print(o[2] ~= "" and o[2] or "—", 100, y + 5)
    end
    if n > vis then lg.setFont(Fonts.get(11, false)); setC(T.dim); lg.printf(a.i .. " / " .. n, 80, y0 + bh - 16, W - 176, "right") end
  elseif a.kind == "color" then
    local cols, sz = 8, 52
    local bw = cols * sz + (cols - 1) * 8
    local x0, y0 = math.floor((W - bw) / 2), 150
    setC(T.card); lg.rectangle("fill", x0 - 16, y0 - 40, bw + 32, 3 * (sz + 8) + 56, 12, 12)
    lg.setFont(Fonts.get(14, true)); setC(T.text); lg.print("Escolha a cor", x0, y0 - 30)
    for k, hx in ipairs(PALETTE) do
      local c = Svg.color(hx)
      local x, y = x0 + ((k - 1) % cols) * (sz + 8), y0 + math.floor((k - 1) / cols) * (sz + 8)
      if k == a.i then setC(T.focus); lg.rectangle("fill", x - 4, y - 4, sz + 8, sz + 8, 10, 10) end
      lg.setColor(c[1], c[2], c[3], 1); lg.rectangle("fill", x, y, sz, sz, 8, 8)
    end
  end
end
return Wd
