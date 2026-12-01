function Cargar-CorreoAceptacion([string]$Ruta, [string]$Raiz) {
    if (-not (Test-Path -LiteralPath $Ruta -PathType Leaf)) { return $null }
    $bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($Ruta), $null, 'CurrentUser')
    try { $privado = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json }
    finally { [Array]::Clear($bytes, 0, $bytes.Length) }

    # El perfil original también guarda parámetros de otro entorno. Solo se importa la configuración SMTP.
    $claves = @('MAIL_MAILER', 'MAIL_HOST', 'MAIL_PORT', 'MAIL_SCHEME', 'MAIL_USERNAME',
        'MAIL_URL', 'MAIL_FROM_ADDRESS', 'ME_CORREO_REAL_LOCAL', 'ME_CORREO_RESEND_SANDBOX',
        'ME_CORREO_DESTINATARIOS', 'RESEND_API_KEY')
    foreach ($clave in $claves) {
        [Environment]::SetEnvironmentVariable($clave, [string]$privado.$clave, 'Process')
    }
    $env:ME_CORREO_ACEPTACION_SANDBOX = 'true'
    $env:ME_CORREO_URL_SPA_LOCAL = 'http://127.0.0.1:5188'
    $estado = & php (Join-Path $Raiz 'scripts/comprobar-correo-aceptacion.php') 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'El perfil privado Resend o la cola no corresponden a la aceptación autorizada.' }
    $auditoria = $estado | ConvertFrom-Json
    Write-Host "Correo protegido. Trabajos anteriores fuera del trabajador: $($auditoria.anteriores). Dedicados: $($auditoria.dedicados). Fallidos: $($auditoria.fallidos_dedicados)."
    return $auditoria.colas
}

function Buscar-TrabajadorAceptacion([int]$IdTrabajador, [string]$Artisan, [string]$Colas) {
    if (-not $IdTrabajador) { return $null }
    $proceso = Get-CimInstance Win32_Process -Filter "ProcessId = $IdTrabajador" -ErrorAction SilentlyContinue
    if ($proceso -and $proceso.Name -eq 'php.exe' -and
        [string]$proceso.CommandLine -like ('*' + $Artisan + '*') -and
        [string]$proceso.CommandLine -like ('*queue:work database --queue=' + $Colas + '*')) {
        return Get-Process -Id $IdTrabajador -ErrorAction SilentlyContinue
    }
    return $null
}
