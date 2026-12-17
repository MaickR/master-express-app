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

if ($Cuenta) {
    $mapa = Leer-Cuentas (Texto-Protegido)
    $clave = $mapa.Keys | Where-Object { $_ -like "*$Cuenta*" } | Select-Object -First 1
    if (-not $clave) { throw 'No se encontró esa cuenta sintética.' }
    Set-Clipboard -Value $mapa[$clave]
    Write-Output "PASS contraseña de $clave en el portapapeles"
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
    $env:SESSION_DRIVER = 'database'
    $env:SESSION_CONNECTION = 'mysql_pruebas'
    $env:SESSION_SECURE_COOKIE = 'false'
    $env:SANCTUM_STATEFUL_DOMAINS = '127.0.0.1:5191,127.0.0.1:8011'
    $env:SPA_ALLOWED_ORIGINS = 'http://127.0.0.1:5191'
    $env:CACHE_STORE = 'array'
    $env:QUEUE_CONNECTION = 'sync'
    $env:MAIL_MAILER = 'array'
    if (-not (netstat -ano -p tcp | Select-String '127.0.0.1:8011\s+\S+\s+LISTENING')) {
        Start-Process -FilePath 'php' -ArgumentList 'artisan','serve','--host=127.0.0.1','--port=8011','--no-reload' -WorkingDirectory (Join-Path $repo 'apps\api') -WindowStyle Hidden
    }
    Set-Location $repo
    npm run build --silent
    if (-not (netstat -ano -p tcp | Select-String '127.0.0.1:5191\s+\S+\s+LISTENING')) {
        Start-Process -FilePath 'npx' -ArgumentList 'vite','preview','--config','apps/web/vite.config.js','--host','127.0.0.1','--port','5191','--strictPort' -WorkingDirectory $repo -WindowStyle Hidden
    }
    Write-Output 'PASS revisión en http://127.0.0.1:5191/'
}
