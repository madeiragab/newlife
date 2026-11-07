-- localStorage do jogo gravado no save do LÖVE (fora do .love: atualizar o jogo nunca apaga o progresso).
-- Um arquivo por chave em ls/<hex da chave>.v; grava em .tmp e renomeia, para não corromper se a energia cair.
local S = {}
local DIR = "ls"
local function hex(s) return (s:gsub(".", function(c) return string.format("%02x", c:byte()) end)) end
local function unhex(h) return (h:gsub("%x%x", function(x) return string.char(tonumber(x, 16)) end)) end

function S.loadAll()
  love.filesystem.createDirectory(DIR)
  local t = {}
  for _, f in ipairs(love.filesystem.getDirectoryItems(DIR)) do
    local h = f:match("^(%x+)%.v$")
    if h then
      local v = love.filesystem.read(DIR .. "/" .. f)
      if v then t[unhex(h)] = v end
    end
  end
  -- gravação interrompida: o .tmp completo vale se o .v sumiu
  for _, f in ipairs(love.filesystem.getDirectoryItems(DIR)) do
    local h = f:match("^(%x+)%.tmp$")
    if h and t[unhex(h)] == nil then
      local v = love.filesystem.read(DIR .. "/" .. f)
      if v then t[unhex(h)] = v end
    end
  end
  return t
end

local base
function S.set(k, v)
  base = base or love.filesystem.getSaveDirectory() .. "/"
  local name = DIR .. "/" .. hex(k)
  if v == nil then love.filesystem.remove(name .. ".v"); return end
  if not love.filesystem.write(name .. ".tmp", v) then return end
  -- os.rename troca o arquivo de uma vez (no Windows precisa apagar o destino antes)
  local ok = os.rename(base .. name .. ".tmp", base .. name .. ".v")
  if not ok then
    os.remove(base .. name .. ".v")
    if not os.rename(base .. name .. ".tmp", base .. name .. ".v") then love.filesystem.write(name .. ".v", v) end
  end
end
return S
