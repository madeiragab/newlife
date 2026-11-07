-- Ponte com o QuickJS (FFI). Copia a biblioteca nativa do .love para o save (o FFI só abre arquivos de verdade),
-- roda dom.js, entrega o localStorage salvo, roda game.js e conversa por strings JSON.
local ffi = require("ffi")
local json = require("nl_json")
local H = {}

ffi.cdef [[
typedef struct NL NL;
NL *nl_new(size_t stack);
void nl_free(NL *n);
size_t nl_outlen(NL *n);
const char *nl_eval(NL *n, const char *src, size_t len, const char *name);
const char *nl_compile(NL *n, const char *src, size_t len, const char *name);
const char *nl_run_bc(NL *n, const uint8_t *b, size_t len);
const char *nl_call(NL *n, const char *fn, const char *arg, size_t len);
const char *nl_jobs(NL *n);
void nl_gc(NL *n);
]]

local function libName()
  local os = love.system.getOS()
  if os == "Windows" then return "nl_qjs-win64.dll" end
  if jit.arch == "arm64" then return "nl_qjs-aarch64.so" end
  return "nl_qjs-x64.so"
end

-- root: pasta do jogo dentro do .love ("game"); devolve a lib carregada
local function loadLib(root)
  local name = libName()
  local data = love.filesystem.read(root .. "/lib/" .. name)
  if not data then error("biblioteca nativa não encontrada: " .. name) end
  local tag = love.data.encode("string", "hex", love.data.hash("md5", data)):sub(1, 12)
  local rel = "native/" .. tag .. "-" .. name
  local info = love.filesystem.getInfo(rel)
  if not info or info.size ~= #data then
    love.filesystem.createDirectory("native")
    assert(love.filesystem.write(rel, data))
  end
  return ffi.load(love.filesystem.getSaveDirectory() .. "/" .. rel)
end

local C, N
local function res(p)
  local len = tonumber(C.nl_outlen(N))
  local s = ffi.string(p, len)
  if s:byte(1) == 1 then return nil, s:sub(2) end
  return s
end

function H.start(root, onLog)
  C = loadLib(root)
  N = C.nl_new(8 * 1024 * 1024)
  H.log = onLog or print
end

function H.eval(code, name)
  return res(C.nl_eval(N, code, #code, name or "eval"))
end
function H.compile(code, name)
  return res(C.nl_compile(N, code, #code, name or "eval"))
end
function H.runBytecode(bc)
  return res(C.nl_run_bc(N, ffi.cast("const uint8_t*", bc), #bc))
end
function H.call(fn, arg)
  arg = arg or ""
  return res(C.nl_call(N, fn, arg, #arg))
end
function H.jobs()
  local s, err = res(C.nl_jobs(N))
  if err then H.log("error", "promessa: " .. err) end
end
function H.gc() C.nl_gc(N) end

-- manda uma mensagem e devolve a saída já decodificada {ops, view, svg, focus, timers}
function H.send(msg, wantView)
  local _, err = H.call("__nl_in", json.encode(msg))
  if err then H.log("error", err) end
  H.jobs()
  local out, e2 = H.call("__nl_out", wantView and "1" or "")
  if not out then H.log("error", e2); return { ops = {} } end
  local ok, o = pcall(json.decode, out)
  if not ok then H.log("error", "json: " .. tostring(o)); return { ops = {} } end
  return o
end

return H
