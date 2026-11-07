# Gera NewLife.love (console K36S/R36T com ArkOS, ou qualquer LÖVE 11.x) e NewLife-love.json (manifesto do atualizador)
# O jogo do console roda o MESMO JavaScript do build.ps1 dentro do QuickJS; este script só empacota.
# Uso: .\make-love.ps1 [-Tag v4.3]   (com -Tag, o manifesto aponta para o NewLife.love daquela release)
param([string]$Tag)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$ver = if ($env:NL_VER) { $env:NL_VER } else { (Get-Date).ToUniversalTime().ToString('yyMMddHHmm') }
$c = Join-Path $root 'console'
foreach ($f in @('nl_qjs-win64.dll','nl_qjs-aarch64.so','nl_qjs-x64.so')) {
  if (-not (Test-Path (Join-Path $c "lib\$f"))) { throw "falta console\lib\$f (rode console\native\build-native.ps1)" }
}
$stage = Join-Path $env:TEMP 'newlife-love'
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
$game = Join-Path $stage 'game'
New-Item -ItemType Directory -Force (Join-Path $game 'js'),(Join-Path $game 'lib'),(Join-Path $game 'fonts') | Out-Null
& node (Join-Path $c 'tools\bundle.cjs') (Join-Path $game 'js') $ver
if ($LASTEXITCODE) { throw 'bundle.cjs falhou' }
Copy-Item (Join-Path $c 'game\*.lua') $game
Copy-Item (Join-Path $c 'lib\*') (Join-Path $game 'lib')
Copy-Item (Join-Path $c 'native\LICENSE-quickjs.txt') (Join-Path $game 'lib')
Copy-Item (Join-Path $c 'fonts\*') (Join-Path $game 'fonts')
Copy-Item (Join-Path $c 'boot\main.lua'),(Join-Path $c 'boot\conf.lua') $stage
$enc = New-Object System.Text.UTF8Encoding $false
[IO.File]::WriteAllText((Join-Path $stage 'version.txt'), $ver, $enc)
# zip com barras normais (o Compress-Archive do Windows PowerShell grava "\" e o LÖVE do Linux não acha os arquivos)
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$out = Join-Path $root 'NewLife.love'
if (Test-Path $out) { Remove-Item $out -Force }
$zip = [IO.Compression.ZipFile]::Open($out, 'Create')
try {
  Get-ChildItem $stage -Recurse -File | Sort-Object FullName | ForEach-Object {
    $rel = $_.FullName.Substring($stage.Length + 1).Replace('\', '/')
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, 'Optimal')
  }
} finally { $zip.Dispose() }
$bytes = [IO.File]::ReadAllBytes($out)
$sha = ([Security.Cryptography.SHA256]::Create().ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') }) -join ''
$url = if ($Tag) { "https://github.com/madeiragab/newlife/releases/download/$Tag/NewLife.love" } else { 'https://github.com/madeiragab/newlife/releases/latest/download/NewLife.love' }
$man = '{"v":"' + $ver + '","size":' + $bytes.Length + ',"sha256":"' + $sha + '","url":"' + $url + '"}'
[IO.File]::WriteAllText((Join-Path $root 'NewLife-love.json'), $man, $enc)
if ($Tag) {
  # release: põe a linha do .love no SHA256SUMS.txt, junto do .apk e do .exe
  $sums = Join-Path $root 'SHA256SUMS.txt'
  $lines = @(if (Test-Path $sums) { Get-Content $sums | Where-Object { $_ -and $_ -notmatch '\*NewLife\.love$' } })
  $lines += "$sha *NewLife.love"
  [IO.File]::WriteAllText($sums, (($lines | Sort-Object { $_.Substring(65) }) -join "`n") + "`n", $enc)
}
"ok: NewLife.love " + $bytes.Length + " bytes, versão $ver, sha256 $sha"
