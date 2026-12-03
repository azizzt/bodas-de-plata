<#
  Genera un sobre PDF personalizado por invitado (nombre, pases y enlace personal).

  Requisitos: haber ejecutado antes  python tools\preparar-invitados.py "Invitados.xlsx"
  (crea privado\invitados.csv con los códigos).

  Uso (desde la carpeta del proyecto):
    powershell -ExecutionPolicy Bypass -File sobre\generar-sobres.ps1
    powershell -ExecutionPolicy Bypass -File sobre\generar-sobres.ps1 -Solo "Adair Cruz Santos"

  Resultado: privado\sobres\NN - Nombre.pdf   (carpeta privada, no se sube a GitHub)
#>
param(
  [string]$Lista = "",
  [string]$Salida = "",
  [string]$Solo = ""          # opcional: genera solo los invitados cuyo nombre contenga este texto
)

$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$raiz = Split-Path -Parent $aqui
if (-not $Lista)  { $Lista  = Join-Path $raiz "privado\invitados.csv" }
if (-not $Salida) { $Salida = Join-Path $raiz "privado\sobres" }
if (-not (Test-Path $Lista)) { throw "No existe $Lista. Ejecuta primero tools\preparar-invitados.py" }

$candidatos = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$navegador = $candidatos | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $navegador) { throw "No se encontró Chrome ni Edge." }

New-Item -ItemType Directory -Force $Salida | Out-Null
$html = (Resolve-Path (Join-Path $aqui "sobre.html")).Path
$base = ([System.Uri]$html).AbsoluteUri
$perfil = Join-Path $env:TEMP ("sobres-pdf-" + [guid]::NewGuid())

$invitados = Import-Csv -Path $Lista -Encoding UTF8 | Where-Object { [int]$_.Pases -gt 0 -and $_.'Archivo PDF' }
if ($Solo) { $invitados = $invitados | Where-Object { $_.Invitado -like "*$Solo*" } }

$total = @($invitados).Count
$i = 0; $ok = 0; $fallidos = @()
foreach ($g in $invitados) {
  $i++
  $destino = Join-Path $Salida $g.'Archivo PDF'
  $q = "?url=" + [System.Uri]::EscapeDataString($g.Enlace) +
       "&nombre=" + [System.Uri]::EscapeDataString($g.Invitado) +
       "&pases=" + $g.Pases
  if (Test-Path $destino) { Remove-Item $destino -Force }

  & $navegador --headless=new --disable-gpu --no-first-run --user-data-dir="$perfil" `
    --no-pdf-header-footer --print-to-pdf-no-header `
    --virtual-time-budget=10000 --run-all-compositor-stages-before-draw `
    --print-to-pdf="$destino" ($base + $q) 2>$null | Out-Null

  if (Test-Path $destino) { $ok++; Write-Host ("[{0}/{1}] {2}" -f $i, $total, $g.'Archivo PDF') }
  else { $fallidos += $g.Invitado; Write-Host ("[{0}/{1}] ERROR: {2}" -f $i, $total, $g.Invitado) -ForegroundColor Red }
}

Remove-Item -Recurse -Force $perfil -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "Sobres generados: $ok de $total  ->  $Salida" -ForegroundColor Green
if ($fallidos.Count) { Write-Host ("Fallaron: " + ($fallidos -join "; ")) -ForegroundColor Red }
