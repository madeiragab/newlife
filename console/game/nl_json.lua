-- JSON pequeno e rápido (LuaJIT). decode transforma null em json.null; encode aceita tabelas simples.
local json = {}
local null = setmetatable({}, { __tostring = function() return "null" end })
json.null = null
local byte, sub, find, char, tonumber, concat = string.byte, string.sub, string.find, string.char, tonumber, table.concat

local function utf8c(cp)
  if cp < 0x80 then return char(cp)
  elseif cp < 0x800 then return char(0xC0 + math.floor(cp / 64), 0x80 + cp % 64)
  elseif cp < 0x10000 then return char(0xE0 + math.floor(cp / 4096), 0x80 + math.floor(cp / 64) % 64, 0x80 + cp % 64)
  else return char(0xF0 + math.floor(cp / 262144), 0x80 + math.floor(cp / 4096) % 64, 0x80 + math.floor(cp / 64) % 64, 0x80 + cp % 64) end
end
local ESC = { [34] = '"', [92] = "\\", [47] = "/", [98] = "\b", [102] = "\f", [110] = "\n", [114] = "\r", [116] = "\t" }

local str, pos
local value
local function skip()
  local _, e = find(str, "^[ \n\r\t]*", pos); pos = e + 1
end
local function pstring()
  pos = pos + 1
  local s = pos
  local e = find(str, '["\\]', s)
  if e and byte(str, e) == 34 then pos = e + 1; return sub(str, s, e - 1) end
  local buf = {}
  while true do
    e = find(str, '["\\]', pos)
    if not e then error("json: string sem fim") end
    buf[#buf + 1] = sub(str, pos, e - 1)
    if byte(str, e) == 34 then pos = e + 1; break end
    local c = byte(str, e + 1)
    if c == 117 then
      local cp = tonumber(sub(str, e + 2, e + 5), 16)
      pos = e + 6
      if cp >= 0xD800 and cp <= 0xDBFF and sub(str, pos, pos + 1) == "\\u" then
        local lo = tonumber(sub(str, pos + 2, pos + 5), 16)
        if lo and lo >= 0xDC00 and lo <= 0xDFFF then cp = 0x10000 + (cp - 0xD800) * 1024 + (lo - 0xDC00); pos = pos + 6 end
      end
      buf[#buf + 1] = utf8c(cp)
    else
      buf[#buf + 1] = ESC[c] or char(c); pos = e + 2
    end
  end
  return concat(buf)
end
value = function()
  skip()
  local c = byte(str, pos)
  if c == 34 then return pstring() end
  if c == 123 then
    pos = pos + 1; local t = {}
    skip()
    if byte(str, pos) == 125 then pos = pos + 1; return t end
    while true do
      skip(); local k = pstring(); skip(); pos = pos + 1 -- ':'
      t[k] = value(); skip()
      local d = byte(str, pos); pos = pos + 1
      if d == 125 then return t end
    end
  end
  if c == 91 then
    pos = pos + 1; local t, n = {}, 0
    skip()
    if byte(str, pos) == 93 then pos = pos + 1; return t end
    while true do
      n = n + 1; t[n] = value(); skip()
      local d = byte(str, pos); pos = pos + 1
      if d == 93 then return t end
    end
  end
  if c == 116 then pos = pos + 4; return true end
  if c == 102 then pos = pos + 5; return false end
  if c == 110 then pos = pos + 4; return null end
  local s, e = find(str, "^-?%d+%.?%d*[eE]?[-+]?%d*", pos)
  if not s then error("json: valor inválido em " .. pos .. ": " .. sub(str, pos, pos + 20)) end
  pos = e + 1
  return tonumber(sub(str, s, e))
end
function json.decode(s)
  str, pos = s, 1
  local ok, v = pcall(value)
  str = nil
  if not ok then error(v, 2) end
  return v
end

local function esc(s)
  return '"' .. s:gsub('[%c"\\]', function(c)
    local b = byte(c)
    if c == '"' then return '\\"' elseif c == "\\" then return "\\\\" elseif c == "\n" then return "\\n" elseif c == "\r" then return "\\r" elseif c == "\t" then return "\\t" end
    return string.format("\\u%04x", b)
  end) .. '"'
end
local function enc(v, out)
  local t = type(v)
  if t == "string" then out[#out + 1] = esc(v)
  elseif t == "number" then out[#out + 1] = (v ~= v or v == math.huge or v == -math.huge) and "null" or (math.floor(v) == v and math.abs(v) < 1e15 and string.format("%d", v) or string.format("%.17g", v))
  elseif t == "boolean" then out[#out + 1] = tostring(v)
  elseif v == nil or v == null then out[#out + 1] = "null"
  elseif t == "table" then
    if rawget(v, 1) ~= nil or next(v) == nil and getmetatable(v) == json.array then
      out[#out + 1] = "["
      for i = 1, #v do if i > 1 then out[#out + 1] = "," end enc(v[i], out) end
      out[#out + 1] = "]"
    else
      out[#out + 1] = "{"; local first = true
      for k, x in pairs(v) do
        if not first then out[#out + 1] = "," end
        first = false; out[#out + 1] = esc(tostring(k)); out[#out + 1] = ":"; enc(x, out)
      end
      out[#out + 1] = "}"
    end
  else out[#out + 1] = "null" end
end
json.array = {}
function json.encode(v) local out = {}; enc(v, out); return concat(out) end
return json
