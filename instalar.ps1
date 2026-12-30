# wildev-ai: instalador para Windows. Un solo paso, desde PowerShell:
#   irm https://raw.githubusercontent.com/mcfreeman92/wildev-ai/main/instalar.ps1 | iex
# o, con el repositorio descargado, doble clic en instalar.cmd.
# Este archivo va sin acentos a proposito: Windows PowerShell 5.1 los dana.
param(
  [string]$Proyecto = "",
  [string]$Perfiles = "",
  [string]$Agentes = "",
  [switch]$SinPreguntas
)

function Instalar-Wildev {
  param([string]$Proyecto, [string]$Perfiles, [string]$Agentes, [switch]$SinPreguntas, [string]$Carpeta)
  $ErrorActionPreference = "Continue"
  try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

  function Titulo($t) { Write-Host ""; Write-Host "== $t" -ForegroundColor Cyan }
  function Bien($t) { Write-Host "  [OK] $t" -ForegroundColor Green }
  function Mal($t) { Write-Host "  [FALLO] $t" -ForegroundColor Red }
  function Existe($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }
  function Refrescar-Path {
    $partes = @([Environment]::GetEnvironmentVariable("Path", "Machine"), [Environment]::GetEnvironmentVariable("Path", "User"), $env:Path)
    $env:Path = (($partes -join ";") -split ";" | Where-Object { $_ } | Select-Object -Unique) -join ";"
  }
  function Agregar-Path($dir) {
    $usuario = [Environment]::GetEnvironmentVariable("Path", "User")
    if (($usuario -split ";") -notcontains $dir) {
      [Environment]::SetEnvironmentVariable("Path", ((@($usuario, $dir) | Where-Object { $_ }) -join ";"), "User")
    }
    if (($env:Path -split ";") -notcontains $dir) { $env:Path = "$dir;$env:Path" }
  }
  function Version-De($comando, $argumento) {
    if (-not (Existe $comando)) { return $null }
    $texto = (& $comando $argumento 2>$null | Out-String)
    if ($texto -match "(\d+)\.(\d+)") { return [version]"$($Matches[1]).$($Matches[2])" }
    return $null
  }
  function Con-Winget($id) {
    if (-not (Existe "winget")) { return }
    Write-Host "  Instalando $id (puede tardar y Windows puede pedirte permiso)..."
    winget install --id $id --exact --source winget --silent --accept-source-agreements --accept-package-agreements | Out-Host
    if ($LASTEXITCODE -ne 0) { winget upgrade --id $id --exact --source winget --silent --accept-source-agreements --accept-package-agreements | Out-Host }
    Refrescar-Path
  }

  Write-Host "wildev-ai - instalacion para Windows"
  if (-not $SinPreguntas) {
    Write-Host "Se instalara lo que falte: Git, Node.js, Go y el agente de IA que elijas."
    Write-Host "Al instalar con winget se aceptan las licencias de esos paquetes."
    if ((Read-Host "Continuar? (s/n)") -notmatch "^[sS]") { Write-Host "No se instalo nada."; return 1 }
  }

  $posibles = @("claude-code", "codex", "opencode", "antigravity")
  if (-not $Agentes -and -not $SinPreguntas) {
    Write-Host "  1. Claude Code (cuenta de Claude)"
    Write-Host "  2. Codex (cuenta de ChatGPT)"
    Write-Host "  3. OpenCode (el proveedor que uses: DeepSeek, Gemini, Muse...)"
    Write-Host "  4. Antigravity (Gemini con tu cuenta de Google)"
    $Agentes = @((Read-Host "Con que agente vas a trabajar? (numero, o varios separados por coma; Enter = 1)") -split "," |
      ForEach-Object { $n = 0; if ([int]::TryParse($_.Trim(), [ref]$n) -and $n -ge 1 -and $n -le 4) { $posibles[$n - 1] } }) -join ","
  }
  $elegidosAg = @($Agentes -split "[ ,]+" | Where-Object { $_ })
  if (-not $elegidosAg.Count) { $elegidosAg = @("claude-code") }
  $desconocidos = @($elegidosAg | Where-Object { $posibles -notcontains $_ })
  if ($desconocidos.Count) { Mal "agente no soportado: $($desconocidos -join ', ') (usa claude-code, codex, opencode o antigravity)"; return 1 }
  $Agentes = $elegidosAg -join ","

  Titulo "1/4 Revisando lo necesario"
  Refrescar-Path
  $binarios = Join-Path $env:USERPROFILE ".local\bin"
  New-Item -ItemType Directory -Force $binarios | Out-Null
  Agregar-Path $binarios
  $fallos = @()

  $requisitos = @(
    @{ nombre = "Git para Windows"; cmd = "git"; arg = "--version"; min = [version]"2.31"; id = "Git.Git"; web = "https://git-scm.com/downloads/win" },
    @{ nombre = "Node.js 18 o mas"; cmd = "node"; arg = "--version"; min = [version]"18.0"; id = "OpenJS.NodeJS.LTS"; web = "https://nodejs.org/en/download" },
    @{ nombre = "Go 1.25 o mas"; cmd = "go"; arg = "version"; min = [version]"1.25"; id = "GoLang.Go"; web = "https://go.dev/dl/" }
  )
  foreach ($r in $requisitos) {
    $v = Version-De $r.cmd $r.arg
    if (-not $v -or $v -lt $r.min) { Con-Winget $r.id; $v = Version-De $r.cmd $r.arg }
    if ($v -and $v -ge $r.min) { Bien "$($r.nombre) ($v)" }
    else { Mal $r.nombre; $fallos += "$($r.nombre): instalalo desde $($r.web)" }
  }

  if ($elegidosAg -contains "claude-code") {
    if (-not (Existe "claude")) {
      Write-Host "  Instalando Claude Code (no muestra avance mientras descarga)..."
      # En otro proceso: si el instalador oficial falla y sale, no se lleva a este.
      powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://claude.ai/install.ps1 | iex" | Out-Host
      Refrescar-Path
    }
    if (Existe "claude") { Bien "Claude Code" }
    else { Mal "Claude Code"; $fallos += "Claude Code: sigue https://code.claude.com/docs/en/setup" }
  }
  # Codex y OpenCode se instalan con npm, su via oficial.
  $porNpm = @(
    @{ id = "codex"; nombre = "Codex"; cmd = "codex"; paquete = "@openai/codex"; web = "https://github.com/openai/codex" },
    @{ id = "opencode"; nombre = "OpenCode"; cmd = "opencode"; paquete = "opencode-ai"; web = "https://opencode.ai/docs" }
  )
  foreach ($a in $porNpm) {
    if ($elegidosAg -notcontains $a.id) { continue }
    Agregar-Path (Join-Path $env:APPDATA "npm")
    if (-not (Existe $a.cmd) -and (Existe "npm")) {
      Write-Host "  Instalando $($a.nombre)..."
      cmd /c "npm install -g $($a.paquete)" | Out-Host
      Refrescar-Path
    }
    if (Existe $a.cmd) { Bien $a.nombre }
    else { Mal $a.nombre; $fallos += "$($a.nombre): sigue $($a.web)" }
  }

  if ($elegidosAg -contains "antigravity") {
    Agregar-Path (Join-Path $env:LOCALAPPDATA "agy\bin")
    if (-not (Existe "agy")) {
      Write-Host "  Instalando Antigravity CLI (instalador oficial de Google)..."
      powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://antigravity.google/cli/install.ps1 | iex" | Out-Host
      Refrescar-Path
    }
    if (Existe "agy") { Bien "Antigravity CLI" }
    else { Mal "Antigravity CLI"; $fallos += "Antigravity CLI: sigue https://antigravity.google/docs/cli/install" }
  }

  # Git Bash: se busca junto a git, porque "bash" a secas puede ser el de WSL.
  $bash = $null
  if (Existe "git") {
    $raizGit = Split-Path (Split-Path (Get-Command git).Source)
    foreach ($c in @("$raizGit\bin\bash.exe", "$(Split-Path $raizGit)\bin\bash.exe", "$env:ProgramFiles\Git\bin\bash.exe")) {
      if (Test-Path $c) { $bash = $c; break }
    }
    if (-not $bash) { Mal "Git Bash"; $fallos += "Git Bash: reinstala Git para Windows desde https://git-scm.com/downloads/win" }
  }

  if ($fallos.Count) {
    Titulo "No se pudo completar"
    $fallos | ForEach-Object { Write-Host "  - $_" }
    Write-Host "Resuelve eso y vuelve a ejecutar este instalador: lo que ya quedo instalado no se repite."
    return 1
  }

  Titulo "2/4 Instalando wildev-ai"
  if (-not $Carpeta -or -not (Test-Path (Join-Path $Carpeta "scripts\instalar.sh"))) {
    $Carpeta = Join-Path $env:USERPROFILE "wildev-ai"
    # WILDEV_REF instala una version concreta (por ejemplo v0.8.2); sin ella, la ultima.
    $ref = "main"
    if ($env:WILDEV_REF) { $ref = $env:WILDEV_REF }
    if (Test-Path (Join-Path $Carpeta ".git")) { git -C $Carpeta fetch --tags origin | Out-Host }
    else { git clone https://github.com/mcfreeman92/wildev-ai $Carpeta | Out-Host }
    git -C $Carpeta -c advice.detachedHead=false checkout -q $ref | Out-Host
    if ($LASTEXITCODE -ne 0) { Mal "no pude descargar la version $ref de wildev-ai en $Carpeta"; return 1 }
    # Las versiones (etiquetas) son fijas; las ramas se actualizan.
    cmd /c "git -C `"$Carpeta`" symbolic-ref -q HEAD >nul 2>&1"
    if ($LASTEXITCODE -eq 0) { git -C $Carpeta pull --ff-only | Out-Host }
    if (-not (Test-Path (Join-Path $Carpeta "scripts\instalar.sh"))) { Mal "no pude descargar wildev-ai en $Carpeta"; return 1 }
  }
  $instalar = (Join-Path $Carpeta "scripts\instalar.sh") -replace "\\", "/"
  & $bash $instalar --solo-binarios | Out-Host
  if ($LASTEXITCODE -ne 0) { Mal "no se pudieron preparar gentle-ai y Engram (mira el mensaje de arriba)"; return 1 }
  Bien "gentle-ai y Engram"

  Titulo "3/4 Tu primer proyecto"
  if (-not $Proyecto) {
    $defecto = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "mi-primer-proyecto"
    if (-not $SinPreguntas) { $Proyecto = (Read-Host "Carpeta del proyecto (Enter para $defecto)").Trim('" ') }
    if (-not $Proyecto) { $Proyecto = $defecto }
  }
  if (-not $Perfiles) {
    $lista = @("nucleo", "cpp", "csharp", "qt", "laravel", "angular", "vue", "movil")
    $nombres = @("General / todavia no se", "C++", "C# / .NET", "Qt (C++)", "Laravel / PHP", "Angular", "Vue", "Apps moviles (React Native, Flutter, Android, iOS)")
    if (-not $SinPreguntas) {
      for ($i = 0; $i -lt $lista.Count; $i++) { Write-Host "  $($i + 1). $($nombres[$i])" }
      $elegidos = (Read-Host "Que vas a programar? (numero, o varios separados por coma; Enter = 1)") -split "," |
        ForEach-Object { $n = 0; if ([int]::TryParse($_.Trim(), [ref]$n) -and $n -ge 1 -and $n -le $lista.Count) { $lista[$n - 1] } }
      $Perfiles = @($elegidos) -join ","
    }
    if (-not $Perfiles) { $Perfiles = "nucleo" }
  }
  # PowerShell convierte "-Perfiles cpp,qt" en una lista; aqui se vuelve a unir con comas.
  $Perfiles = ($Perfiles -split "[ ,]+" | Where-Object { $_ }) -join ","
  New-Item -ItemType Directory -Force $Proyecto | Out-Null
  $Proyecto = (Resolve-Path $Proyecto).Path
  # Por cmd: PowerShell 5.1 trata como error lo que git escribe en stderr.
  cmd /c "git -C `"$Proyecto`" rev-parse --show-toplevel >nul 2>&1"
  if ($LASTEXITCODE -ne 0) { git -C $Proyecto init -q }
  # Se recuerda la eleccion para los proximos "wildev iniciar".
  $listaAg = @($Agentes -split ",")
  & node (Join-Path $Carpeta "bin\wildev.js") agentes @listaAg | Out-Null
  & $bash $instalar --proyecto ($Proyecto -replace "\\", "/") --perfiles $Perfiles --agentes $Agentes | Out-Host
  if ($LASTEXITCODE -ne 0) { Mal "la instalacion en el proyecto fallo (mira el mensaje de arriba)"; return 1 }

  Titulo "4/4 Listo: como empezar"
  if (($Perfiles -split ",") -contains "movil" -and -not (Existe "flutter")) {
    Write-Host "  Para Flutter falta su SDK: https://docs.flutter.dev/get-started/install/windows"
  }
  Write-Host "  1. Cierra esta ventana y abre una terminal nueva."
  Write-Host "  2. Escribe:  cd `"$Proyecto`""
  $como = @{
    "claude-code" = "claude   (la primera vez, entra con TU cuenta de Claude de pago)"
    "codex" = "codex    (la primera vez, entra con TU cuenta de ChatGPT, o 'codex login')"
    "opencode" = "opencode (antes, una vez: 'opencode auth login' con TU proveedor)"
    "antigravity" = "agy      (la primera vez, entra con TU cuenta de Google)"
  }
  Write-Host "  3. Abre tu agente:"
  foreach ($ag in $elegidosAg) { Write-Host "       $($como[$ag])" }
  Write-Host "  4. Si usas Codex, marca el proyecto como de confianza cuando lo pregunte."
  Write-Host "  5. Pide lo que quieras, por ejemplo: 'ayudame a crear mi primer programa'."
  Write-Host "  Comandos de wildev (nuevos proyectos, diagnostico...): wildev ayuda"
  return 0
}

# El ultimo valor es el codigo de salida, por si algo de dentro escribe de mas.
$resultado = @(Instalar-Wildev -Proyecto $Proyecto -Perfiles $Perfiles -Agentes $Agentes -SinPreguntas:$SinPreguntas -Carpeta $PSScriptRoot)[-1]
# Con "irm | iex" no se usa exit: cerraria la ventana de quien instala.
if ($PSCommandPath) { exit $resultado }
