-- NewLife para console: 640x480 (K36S/R36T e parecidos com ArkOS). No PC abre numa janela do mesmo tamanho.
function love.conf(t)
  t.identity = "newlife"          -- save em ~/.local/share/love/newlife (Linux) ou %APPDATA%\LOVE\newlife (Windows)
  t.version = "11.5"
  t.console = false
  t.accelerometerjoystick = false
  t.gammacorrect = false
  t.window.title = "NewLife"
  t.window.width = 640
  t.window.height = 480
  t.window.resizable = false
  t.window.vsync = 1
  t.window.highdpi = false
  t.window.msaa = 0
  t.modules.physics = false
  t.modules.video = false
  t.modules.touch = false
end
