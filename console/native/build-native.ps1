# Compila a ponte QuickJS (console/lib) com o zig: Windows x64 (testes no PC), Linux aarch64 (ArkOS / RK3326) e Linux x64.
# Só precisa rodar quando nl_qjs.c ou a versão do QuickJS mudarem; os binários ficam versionados em console/lib.
# Uso: .\console\native\build-native.ps1 -Zig C:\zig-0.13.0\zig.exe -Qjs C:\src\quickjs-0.10.1
#   zig 0.13.0: https://ziglang.org/download/0.13.0/zig-windows-x86_64-0.13.0.zip
#   QuickJS-ng 0.10.1: https://github.com/quickjs-ng/quickjs/archive/refs/tags/v0.10.1.tar.gz
param([Parameter(Mandatory)][string]$Zig, [Parameter(Mandatory)][string]$Qjs)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot; $lib = Join-Path $here '..\lib'
New-Item -ItemType Directory -Force $lib | Out-Null
$srcs = @('cutils.c','libregexp.c','libunicode.c','quickjs.c','xsum.c') | ForEach-Object { Join-Path $Qjs $_ }
$common = @('-O2','-shared','-fPIC','-D_GNU_SOURCE','-fvisibility=hidden',"-I$Qjs",(Join-Path $here 'nl_qjs.c')) + $srcs
function Build($target, $out, $extra) {
  # avisos do clang saem no stderr; com 'Stop' o PowerShell 5.1 os trata como erro
  $ErrorActionPreference = 'Continue'
  & $Zig cc -target $target @extra @common -o (Join-Path $lib $out) 2>&1 | Where-Object { "$_" -match 'error' } | ForEach-Object { "$_" }
  if ($LASTEXITCODE) { throw "falhou $target" }
}
Build 'x86_64-windows-gnu' 'nl_qjs-win64.dll' @('-DWIN32_LEAN_AND_MEAN')
# glibc 2.27: roda no Ubuntu 19.10 do ArkOS (2.30) e em firmwares mais antigos
Build 'aarch64-linux-gnu.2.27' 'nl_qjs-aarch64.so' @('-lm')
Build 'x86_64-linux-gnu.2.27' 'nl_qjs-x64.so' @('-lm')
Remove-Item (Join-Path $lib '*.lib'),(Join-Path $lib '*.pdb') -ErrorAction SilentlyContinue
Get-ChildItem $lib | ForEach-Object { "$($_.Name) $($_.Length)" }
