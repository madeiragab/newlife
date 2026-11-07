-- WebAudio no LÖVE: o JS cria o grafo (osciladores, ganhos, filtros, delay, buffers, convolver) e manda as
-- operações; aqui o grafo é sintetizado em blocos e tocado numa QueueableSource. Mesmos sons e músicas do site.
local ffi = require("ffi")
local A = {}
local floor, sin, pi, exp, abs, min, max, sqrt, tan, cos = math.floor, math.sin, math.pi, math.exp, math.abs, math.min, math.max, math.sqrt, math.tan, math.cos
local SR, BLOCK, CHUNK = 22050, 128, 1024
local nodes, bufs = {}, {}
local running, enabled = false, true
local frame = 0 -- amostras já sintetizadas
local source, sd
local dest = { id = 0, kind = "dest", ins = {}, outs = {} }
local tmpBlock = 0
local ok_audio = true

local function newBuf(n) return ffi.new("float[?]", n) end
local ZERO = newBuf(BLOCK)

local function param(v) return { v = v, ev = {}, mods = {} } end
-- valor de uma automação no tempo t (segundos)
local function pval(p, t)
  local ev = p.ev
  local n = #ev
  if n == 0 then return p.v end
  local v, vt = p.base or p.v, 0
  local prevV, prevT = v, 0
  for i = 1, n do
    local e = ev[i]
    if e.at > t then
      if e.f == "lin" then
        local d = e.at - prevT
        if d <= 0 then return e.v end
        return prevV + (e.v - prevV) * (t - prevT) / d
      elseif e.f == "exp" then
        local d = e.at - prevT
        if d <= 0 or prevV <= 0 or e.v <= 0 or prevV * e.v <= 0 then return prevV end
        return prevV * (e.v / prevV) ^ ((t - prevT) / d)
      end
      return v
    end
    if e.f == "tgt" then
      -- alvo exponencial: continua até o próximo evento
      local nx = ev[i + 1]
      local tt = nx and min(t, nx.at) or t
      v = e.v + (prevV - e.v) * exp(-(tt - e.at) / max(1e-4, e.c or 0.1))
      prevV, prevT = v, tt
      if nx and nx.at <= t then -- o próximo evento começa do valor atingido
      end
    else
      v = e.v; prevV, prevT = e.v, e.at
    end
  end
  return v
end
local function pcompact(p, t)
  -- descarta eventos antigos (mantém o valor base)
  local ev = p.ev
  if #ev < 24 then return end
  local keep = {}
  local base = pval(p, t)
  for i = 1, #ev do if ev[i].at > t - 0.5 then keep[#keep + 1] = ev[i] end end
  if #keep > 0 then
    table.insert(keep, 1, { f = "set", v = base, at = t - 0.5 })
  end
  p.ev = keep; p.v = base
end

local function mk(id, kind, x)
  local n = { id = id, kind = kind, ins = {}, outs = {}, born = frame, out = newBuf(BLOCK), done = -1 }
  if kind == "gain" then n.p = { gain = param(1) }
  elseif kind == "osc" then n.p = { frequency = param(440), detune = param(0) }; n.type = "sine"; n.phase = 0; n.start = nil; n.stop = nil
  elseif kind == "biq" then n.p = { frequency = param(350), Q = param(1), gain = param(0), detune = param(0) }; n.type = "lowpass"; n.x1, n.x2, n.y1, n.y2 = 0, 0, 0, 0
  elseif kind == "delay" then
    n.p = { delayTime = param(0) }
    n.max = floor(((x and x.max) or 1) * SR) + BLOCK * 2
    n.ring = newBuf(n.max); n.w = 0
  elseif kind == "src" then n.p = { playbackRate = param(1), detune = param(0) }; n.pos = 0; n.loop = false
  elseif kind == "conv" then
    n.p = {}
    -- reverb de Schroeder (o convolver do site usa um impulso de ruído que decai)
    local combs = { 1116, 1188, 1277, 1356 }
    n.c = {}
    for i, L in ipairs(combs) do L = floor(L * SR / 44100); n.c[i] = { buf = newBuf(L), L = L, i = 0, f = 0 } end
    n.ap = {}
    for i, L in ipairs({ 556, 441 }) do L = floor(L * SR / 44100); n.ap[i] = { buf = newBuf(L), L = L, i = 0 } end
    n.fb = 0.8
  elseif kind == "pan" then n.p = { pan = param(0) }
  end
  return n
end

local render
-- puxa a saída de um nó para o bloco atual
local function pull(n, t0)
  if n.blk == tmpBlock then return n.out end
  n.blk = tmpBlock
  local out = n.out
  local k = n.kind
  if k == "delay" then
    -- saída lida do anel ANTES de escrever a entrada (permite laços de realimentação)
    local dt = pval(n.p.delayTime, t0)
    local ds = max(1, min(n.max - BLOCK - 1, floor(dt * SR + 0.5)))
    local ring, M, w = n.ring, n.max, n.w
    for i = 0, BLOCK - 1 do local r = (w + i - ds) % M; out[i] = ring[r] end
    -- agora soma as entradas e escreve
    local acc = n.acc or newBuf(BLOCK); n.acc = acc
    for i = 0, BLOCK - 1 do acc[i] = 0 end
    for _, s in ipairs(n.ins) do local b = pull(s, t0); for i = 0, BLOCK - 1 do acc[i] = acc[i] + b[i] end end
    for i = 0, BLOCK - 1 do ring[(w + i) % M] = acc[i] end
    n.w = (w + BLOCK) % M
    return out
  end
  -- fontes
  if k == "osc" then
    local t1 = t0 + BLOCK / SR
    if not n.start or n.start >= t1 or (n.stop and n.stop <= t0) then
      for i = 0, BLOCK - 1 do out[i] = 0 end
      if n.stop and n.stop <= t0 then n.ended = true end
      return out
    end
    local f0 = pval(n.p.frequency, t0) * 2 ^ (pval(n.p.detune, t0) / 1200)
    local f1 = pval(n.p.frequency, t1) * 2 ^ (pval(n.p.detune, t1) / 1200)
    local mod
    if #n.p.frequency.mods > 0 then
      mod = n.modb or newBuf(BLOCK); n.modb = mod
      for i = 0, BLOCK - 1 do mod[i] = 0 end
      for _, s in ipairs(n.p.frequency.mods) do local b = pull(s, t0); for i = 0, BLOCK - 1 do mod[i] = mod[i] + b[i] end end
    end
    local ph, ty = n.phase, n.type
    local sStart = floor((n.start - t0) * SR); local sStop = n.stop and floor((n.stop - t0) * SR) or BLOCK
    for i = 0, BLOCK - 1 do
      local f = f0 + (f1 - f0) * i / BLOCK
      if mod then f = f + mod[i] end
      local v
      if i < sStart or i >= sStop then v = 0 else
        if ty == "sine" then v = sin(ph * 2 * pi)
        elseif ty == "square" then v = ph < 0.5 and 1 or -1
        elseif ty == "sawtooth" then v = 2 * ph - 1
        elseif ty == "triangle" then v = ph < 0.5 and (4 * ph - 1) or (3 - 4 * ph)
        else v = sin(ph * 2 * pi) end
        ph = ph + f / SR; ph = ph - floor(ph)
      end
      out[i] = v
    end
    n.phase = ph
    return out
  end
  if k == "src" then
    local t1 = t0 + BLOCK / SR
    local b = n.buffer and bufs[n.buffer]
    if not b or not n.start or n.start >= t1 or (n.stop and n.stop <= t0) or n.ended then
      for i = 0, BLOCK - 1 do out[i] = 0 end
      if n.stop and n.stop <= t0 then n.ended = true end
      return out
    end
    local rate = pval(n.p.playbackRate, t0) * b.sr / SR
    local data, len = b.data, b.len
    local pos = n.pos
    local sStart = max(0, floor((n.start - t0) * SR)); local sStop = n.stop and floor((n.stop - t0) * SR) or BLOCK
    local endPos = n.dur and (n.off * b.sr + n.dur * b.sr) or len
    for i = 0, BLOCK - 1 do
      if i < sStart or i >= sStop then out[i] = 0 else
        local ip = floor(pos)
        if ip >= endPos or ip >= len then
          if n.loop then pos = pos - len; ip = floor(pos) else out[i] = 0; n.ended = true; goto continue end
        end
        do
          local fr = pos - ip
          local a = data[ip]; local c = data[ip + 1 < len and ip + 1 or (n.loop and 0 or ip)]
          out[i] = a + (c - a) * fr
          pos = pos + rate
        end
      end
      ::continue::
    end
    n.pos = pos
    return out
  end
  -- processadores: soma das entradas
  local ins = n.ins
  local acc = out
  for i = 0, BLOCK - 1 do acc[i] = 0 end
  for _, s in ipairs(ins) do
    local b = pull(s, t0)
    for i = 0, BLOCK - 1 do acc[i] = acc[i] + b[i] end
  end
  if k == "gain" then
    local p = n.p.gain
    local g0, g1 = pval(p, t0), pval(p, t0 + BLOCK / SR)
    if #p.mods > 0 then
      local mod = n.modb or newBuf(BLOCK); n.modb = mod
      for i = 0, BLOCK - 1 do mod[i] = 0 end
      for _, s in ipairs(p.mods) do local b = pull(s, t0); for i = 0, BLOCK - 1 do mod[i] = mod[i] + b[i] end end
      for i = 0, BLOCK - 1 do acc[i] = acc[i] * (g0 + (g1 - g0) * i / BLOCK + mod[i]) end
    else
      for i = 0, BLOCK - 1 do acc[i] = acc[i] * (g0 + (g1 - g0) * i / BLOCK) end
    end
  elseif k == "biq" then
    local f = pval(n.p.frequency, t0) * 2 ^ (pval(n.p.detune, t0) / 1200)
    local Q = max(1e-4, pval(n.p.Q, t0)); local gdb = pval(n.p.gain, t0)
    f = max(10, min(SR * 0.49, f))
    local w0 = 2 * pi * f / SR; local cw, sw = cos(w0), sin(w0)
    local ty = n.type
    local alpha = sw / (2 * Q)
    local b0, b1, b2, a0, a1, a2
    local Ag = 10 ^ (gdb / 40)
    if ty == "lowpass" then b0, b1, b2, a0, a1, a2 = (1 - cw) / 2, 1 - cw, (1 - cw) / 2, 1 + alpha, -2 * cw, 1 - alpha
    elseif ty == "highpass" then b0, b1, b2, a0, a1, a2 = (1 + cw) / 2, -(1 + cw), (1 + cw) / 2, 1 + alpha, -2 * cw, 1 - alpha
    elseif ty == "bandpass" then b0, b1, b2, a0, a1, a2 = alpha, 0, -alpha, 1 + alpha, -2 * cw, 1 - alpha
    elseif ty == "notch" then b0, b1, b2, a0, a1, a2 = 1, -2 * cw, 1, 1 + alpha, -2 * cw, 1 - alpha
    elseif ty == "allpass" then b0, b1, b2, a0, a1, a2 = 1 - alpha, -2 * cw, 1 + alpha, 1 + alpha, -2 * cw, 1 - alpha
    elseif ty == "peaking" then b0, b1, b2, a0, a1, a2 = 1 + alpha * Ag, -2 * cw, 1 - alpha * Ag, 1 + alpha / Ag, -2 * cw, 1 - alpha / Ag
    elseif ty == "lowshelf" or ty == "highshelf" then
      local s2 = 2 * sqrt(Ag) * sw / 2 * sqrt(2)
      if ty == "lowshelf" then
        b0, b1, b2 = Ag * ((Ag + 1) - (Ag - 1) * cw + s2), 2 * Ag * ((Ag - 1) - (Ag + 1) * cw), Ag * ((Ag + 1) - (Ag - 1) * cw - s2)
        a0, a1, a2 = (Ag + 1) + (Ag - 1) * cw + s2, -2 * ((Ag - 1) + (Ag + 1) * cw), (Ag + 1) + (Ag - 1) * cw - s2
      else
        b0, b1, b2 = Ag * ((Ag + 1) + (Ag - 1) * cw + s2), -2 * Ag * ((Ag - 1) + (Ag + 1) * cw), Ag * ((Ag + 1) + (Ag - 1) * cw - s2)
        a0, a1, a2 = (Ag + 1) - (Ag - 1) * cw + s2, 2 * ((Ag - 1) - (Ag + 1) * cw), (Ag + 1) - (Ag - 1) * cw - s2
      end
    else b0, b1, b2, a0, a1, a2 = 1, 0, 0, 1, 0, 0 end
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    local x1, x2, y1, y2 = n.x1, n.x2, n.y1, n.y2
    for i = 0, BLOCK - 1 do
      local x = acc[i]
      local y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
      x2, x1, y2, y1 = x1, x, y1, y
      acc[i] = y
    end
    if abs(y1) < 1e-15 then y1 = 0 end if abs(y2) < 1e-15 then y2 = 0 end
    n.x1, n.x2, n.y1, n.y2 = x1, x2, y1, y2
  elseif k == "conv" then
    local c, ap = n.c, n.ap
    for i = 0, BLOCK - 1 do
      local x = acc[i] * 0.25
      local s = 0
      for j = 1, 4 do
        local cb = c[j]
        local y = cb.buf[cb.i]
        cb.f = y * 0.6 + cb.f * 0.4
        cb.buf[cb.i] = x + cb.f * n.fb
        cb.i = (cb.i + 1) % cb.L
        s = s + y
      end
      for j = 1, 2 do
        local a = ap[j]
        local bv = a.buf[a.i]
        local y = -s + bv
        a.buf[a.i] = s + bv * 0.5
        a.i = (a.i + 1) % a.L
        s = y
      end
      acc[i] = s * 0.5
    end
  end
  return acc
end

-- tira do grafo o que já acabou (para não crescer sem fim numa sessão longa)
local function prune()
  local changed = true
  local guard = 0
  while changed and guard < 8 do
    changed = false; guard = guard + 1
    for id, n in pairs(nodes) do
      local dead = false
      if (n.kind == "osc" or n.kind == "src") and n.ended then dead = true end
      -- só nós "de nota" (uma entrada vinda de um oscilador/buffer); barramentos como a música ficam
      if (n.kind == "gain" or n.kind == "biq" or n.kind == "pan") and #n.ins == 0 and n.hadIn and n.maxIns <= 1 and n.srcIn and frame - n.born > SR * 2 then
        local mods = false
        for _, p in pairs(n.p) do if #p.mods > 0 then mods = true end end
        if not mods then dead = true end
      end
      if dead then
        for _, o in ipairs(n.outs) do
          local tgt = o.p and o.n.p[o.p].mods or o.n.ins
          for i = #tgt, 1, -1 do if tgt[i] == n then table.remove(tgt, i); changed = true end end
        end
        nodes[id] = nil
      end
    end
  end
end

local function b64dec(s) return love.data.decode("string", "base64", s) end

function A.op(o)
  local k = o.o
  if k == "ctx" then SR = SR
  elseif k == "resume" then running = true
  elseif k == "suspend" then running = false
  elseif k == "new" then nodes[o.n] = mk(o.n, o.k, o.x)
  elseif k == "c" or k == "cp" then
    local a = nodes[o.n]; local d = o.d == 0 and dest or nodes[o.d]
    if a and d then
      if k == "cp" then
        local p = d.p and d.p[o.p]
        if p then p.mods[#p.mods + 1] = a; a.outs[#a.outs + 1] = { n = d, p = o.p } end
      else
        d.ins[#d.ins + 1] = a; d.hadIn = true; a.outs[#a.outs + 1] = { n = d }
        d.maxIns = max(d.maxIns or 0, #d.ins)
        if a.kind == "osc" or a.kind == "src" then d.srcIn = true end
      end
    end
  elseif k == "dc" then
    local a = nodes[o.n]
    if a then
      for _, out in ipairs(a.outs) do
        if o.d == 0 and out.n ~= dest and false then else
          if not o.d or o.d == 0 or out.n.id == o.d then
            local tgt = out.p and out.n.p[out.p].mods or out.n.ins
            for i = #tgt, 1, -1 do if tgt[i] == a then table.remove(tgt, i) end end
          end
        end
      end
      if not o.d or o.d == 0 then a.outs = {} end
    end
  elseif k == "pv" or k == "pa" or k == "pc" then
    local n = nodes[o.n]; local p = n and n.p and n.p[o.p]
    if p then
      if k == "pv" then p.v = o.v; p.ev = {}
      elseif k == "pa" then
        local ev = p.ev
        local e = { f = o.f, v = o.v, at = o.at, c = o.c }
        local i = #ev
        while i > 0 and ev[i].at > e.at do i = i - 1 end
        table.insert(ev, i + 1, e)
      else
        local ev = p.ev
        for i = #ev, 1, -1 do if ev[i].at >= o.at then table.remove(ev, i) end end
      end
    end
  elseif k == "set" then
    local n = nodes[o.n]
    if n then
      if o.k == "type" then n.type = o.v
      elseif o.k == "buffer" then n.buffer = o.v
      elseif o.k == "loop" then n.loop = o.v
      elseif o.k == "ir" then n.fb = min(0.93, 0.7 + (o.v or 2) * 0.08) end
    end
  elseif k == "start" then
    local n = nodes[o.n]
    if n then
      n.start = max(o.at or 0, A.time() - 0.01)
      if n.kind == "src" then
        n.off = o.off or 0; n.dur = (o.dur ~= nil and o.dur ~= require("nl_json").null) and o.dur or nil
        local b = bufs[n.buffer]; n.pos = b and n.off * b.sr or 0
        if n.dur then n.stop = n.start + n.dur end
      end
    end
  elseif k == "stop" then
    local n = nodes[o.n]
    if n then n.stop = max(o.at or 0, (n.start or 0)) end
  elseif k == "buf" then
    -- PCM 16 bits; o console toca em mono (mistura os canais)
    local len, chs = o.len, o.ch
    local data = newBuf(len + 1)
    for c = 1, #chs do
      local raw = b64dec(chs[c])
      local p = ffi.cast("const int16_t*", raw)
      local n = min(len, floor(#raw / 2))
      for i = 0, n - 1 do data[i] = data[i] + p[i] / 32767 / #chs end
    end
    bufs[o.n] = { data = data, len = len, sr = o.sr or SR, raw = nil }
  end
end

function A.time() return frame / SR end
function A.setEnabled(v) enabled = v end

function A.init()
  local okq, s = pcall(love.audio.newQueueableSource, SR, 16, 1, 6)
  if not okq then ok_audio = false; return end
  source = s
  sd = love.sound.newSoundData(CHUNK, SR, 16, 1)
end

local lastPrune = 0
local mixbuf = ffi.new("float[?]", BLOCK)
function A.update()
  if not ok_audio or not source then return end
  local guard = 0
  while source:getFreeBufferCount() > 0 and guard < 6 do
    guard = guard + 1
    local ptr = ffi.cast("int16_t*", sd:getFFIPointer())
    for b = 0, CHUNK / BLOCK - 1 do
      local t0 = frame / SR
      tmpBlock = tmpBlock + 1
      if running and enabled and #dest.ins > 0 then
        for i = 0, BLOCK - 1 do mixbuf[i] = 0 end
        for _, s in ipairs(dest.ins) do
          local bb = pull(s, t0)
          for i = 0, BLOCK - 1 do mixbuf[i] = mixbuf[i] + bb[i] end
        end
        for i = 0, BLOCK - 1 do
          local v = mixbuf[i]
          if v > 1 then v = 1 elseif v < -1 then v = -1 end
          ptr[b * BLOCK + i] = floor(v * 32000)
        end
      else
        for i = 0, BLOCK - 1 do ptr[b * BLOCK + i] = 0 end
      end
      frame = frame + BLOCK
    end
    source:queue(sd)
    if not source:isPlaying() then source:play() end
  end
  if frame - lastPrune > SR then
    lastPrune = frame
    prune()
    for _, n in pairs(nodes) do if n.p then for _, p in pairs(n.p) do pcompact(p, frame / SR) end end end
  end
end
return A
