# Inicia la revisión aislada de Taller y entrega contraseñas sintéticas sin imprimirlas.
param([string]$Cuenta, [switch]$Iniciar, [switch]$Proteger)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$raiz = 'D:\Codex-QA\ME-TAL-F1'
$plano = Join-Path $raiz 'cuentas.txt'
$protegido = Join-Path $raiz 'cuentas.dpapi'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

function Leer-Cuentas([string]$Texto) {
    $mapa = @{}
    foreach ($linea in ($Texto -split "`r?`n")) {
        if ($linea -notmatch '@') { continue }
        $partes = $linea -split '\s+\|\s+', 3
        if ($partes.Count -ge 2) { $mapa[$partes[0].Trim()] = $partes[1].Trim() }
    }
    return $mapa
}

function Texto-Protegido {
    if (-not (Test-Path -LiteralPath $protegido)) { return $null }
    $bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($protegido), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    $texto = [Text.Encoding]::UTF8.GetString($bytes)
    [Array]::Clear($bytes, 0, $bytes.Length)
    return $texto
}

if ($Proteger -or -not (Test-Path -LiteralPath $protegido)) {
    if (-not (Test-Path -LiteralPath $plano)) { throw 'No hay cuentas sintéticas para proteger.' }
    $texto = [IO.File]::ReadAllText($plano)
    $bytes = [Text.Encoding]::UTF8.GetBytes($texto)
    $cifrado = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    [IO.File]::WriteAllBytes($protegido, $cifrado)
    [Array]::Clear($bytes, 0, $bytes.Length)
    $vuelta = Texto-Protegido
    if ($vuelta -ne $texto) { throw 'DPAPI no devolvió las mismas cuentas. El archivo plano se conserva.' }
    Remove-Item -LiteralPath $plano -Force
    Write-Output 'PASS credenciales sintéticas protegidas con DPAPI'
}

function Proceso-DelPuerto([int]$Puerto) {
    $linea = netstat -ano -p tcp | Select-String "127.0.0.1:$Puerto\s+\S+\s+LISTENING" | Select-Object -First 1
    if (-not $linea -or $linea -notmatch '(\d+)\s*$') { return $null }
    return Get-CimInstance Win32_Process -Filter "ProcessId=$($Matches[1])"
}

# En un arranque en frío los servidores tardan más que el script en llegar a las comprobaciones.
function Esperar-Puerto([int]$Puerto, [int]$Segundos = 60) {
    $limite = (Get-Date).AddSeconds($Segundos)
    do {
        $proceso = Proceso-DelPuerto $Puerto
        if ($proceso) { return $proceso }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $limite)
    throw "El puerto $Puerto no empezó a escuchar en $Segundos segundos."
}

if ($Cuenta) {
    $mapa = Leer-Cuentas (Texto-Protegido)
    $exactas = @($mapa.Keys | Where-Object { $_ -eq $Cuenta -or $_ -eq "qa.taller.$Cuenta@example.invalid" })
    if ($exactas.Count -ne 1) { throw 'La cuenta debe coincidir con un correo completo o con el nombre exacto de la cuenta sintética.' }
    Set-Clipboard -Value $mapa[$exactas[0]]
    Write-Output "PASS contraseña de $($exactas[0]) en el portapapeles"
}

if ($Iniciar) {
    $mysqld = 'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe'
    $datadir = Join-Path $raiz 'mysql'
    if (-not (netstat -ano -p tcp | Select-String '127.0.0.1:3391\s+\S+\s+LISTENING')) {
        Start-Process -FilePath $mysqld -ArgumentList "--datadir=$datadir", '--port=3391', '--bind-address=127.0.0.1', '--mysqlx=0' -WindowStyle Hidden
    }
    $env:APP_ENV = 'local'
    $env:APP_KEY = (Get-Content (Join-Path $raiz 'app-key.txt') -Raw).Trim()
    $env:APP_URL = 'http://127.0.0.1:8011'
    $env:DB_CONNECTION = 'mysql_pruebas'
    $env:ME_MYSQL_TEST_PORT = '3391'
    $env:ME_MYSQL_TEST_DATABASE = 'masterexpress_taller_f1'
    $env:ME_MYSQL_TEST_USERNAME = 'root'
    $env:ME_MYSQL_TEST_PASSWORD = (Get-Content (Join-Path $raiz 'mysql-clave.txt') -Raw).Trim()
    $env:ME_COMERCIAL_HABILITADO = 'true'
    $env:ME_TALLER_HABILITADO = 'true'
    $env:ME_GRADUANDOS_HABILITADOS = 'true'
    $env:ME_EVENTOS_HABILITADOS = 'true'
    $env:ME_CATALOGO_PAQUETES_HABILITADO = 'true'
    $env:ME_GASTOS_HABILITADOS = 'true'
    $env:SESSION_DRIVER = 'database'
    $env:SESSION_CONNECTION = 'mysql_pruebas'
    $env:SESSION_SECURE_COOKIE = 'false'
    $env:SANCTUM_STATEFUL_DOMAINS = '127.0.0.1:5191,127.0.0.1:8011'
    $env:SPA_ALLOWED_ORIGINS = 'http://127.0.0.1:5191'
    $env:CACHE_STORE = 'array'
    $env:QUEUE_CONNECTION = 'sync'
    $env:MAIL_MAILER = 'array'
    if (netstat -ano -p tcp | Select-String '127.0.0.1:8011\s+\S+\s+LISTENING') {
        Write-Warning 'La API ya estaba en marcha y conserva los indicadores con los que se inició. Si faltan el catálogo o los gastos, deténla y vuelve a iniciar.'
    } else {
        Start-Process -FilePath 'php' -ArgumentList 'artisan','serve','--host=127.0.0.1','--port=8011','--no-reload' -WorkingDirectory (Join-Path $repo 'apps\api') -WindowStyle Hidden
    }
    Set-Location $repo
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'La compilación no terminó. No se anuncia la revisión.' }
    if (-not (netstat -ano -p tcp | Select-String '127.0.0.1:5191\s+\S+\s+LISTENING')) {
        Start-Process -FilePath 'npx' -ArgumentList 'vite','preview','--config','apps/web/vite.config.js','--host','127.0.0.1','--port','5191','--strictPort' -WorkingDirectory $repo -WindowStyle Hidden
    }
    $mysql = Esperar-Puerto 3391
    $api = Esperar-Puerto 8011
    $web = Esperar-Puerto 5191
    if ($mysql.Name -ne 'mysqld.exe' -or $mysql.CommandLine -notlike '*ME-TAL-F1*') { throw 'El puerto 3391 no es el MySQL de esta revisión.' }
    if ($api.CommandLine -notlike '*artisan*serve*8011*' -and $api.CommandLine -notlike "*-S 127.0.0.1:8011*$repo*server.php*") { throw 'El puerto 8011 no es la API de esta revisión.' }
    if ($web.CommandLine -notlike '*vite*preview*5191*' -and $web.CommandLine -notlike '*vite*5191*') { throw 'El puerto 5191 no sirve la compilación de esta revisión.' }
    $salud = Invoke-WebRequest -Uri 'http://127.0.0.1:8011/api/salud' -UseBasicParsing
    $pagina = Invoke-WebRequest -Uri 'http://127.0.0.1:5191/' -UseBasicParsing
    if ($salud.Content -notmatch '"estado":"correcto"' -or $pagina.Content -notmatch '/assets/index-[^"]+\.js') { throw 'La API o la compilación servida no respondieron.' }
    Write-Output 'PASS revisión en http://127.0.0.1:5191/'
}
