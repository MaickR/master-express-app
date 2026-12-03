function Cargar-CorreoAceptacion([string]$Ruta, [string]$Raiz, [bool]$Verificado = $false) {
    if (-not (Test-Path -LiteralPath $Ruta -PathType Leaf)) { return $null }
    $bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($Ruta), $null, 'CurrentUser')
    try { $privado = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json }
    finally { [Array]::Clear($bytes, 0, $bytes.Length) }

    # El perfil original también guarda parámetros de otro entorno. Solo se importa la configuración SMTP.
    $claves = @('MAIL_MAILER', 'MAIL_HOST', 'MAIL_PORT', 'MAIL_SCHEME', 'MAIL_USERNAME',
        'MAIL_URL', 'MAIL_FROM_ADDRESS', 'ME_CORREO_REAL_LOCAL', 'ME_CORREO_RESEND_SANDBOX',
        'ME_CORREO_DESTINATARIOS', 'ME_CORREO_DOMINIO_VERIFICADO', 'RESEND_API_KEY')
    foreach ($clave in $claves) {
        [Environment]::SetEnvironmentVariable($clave, [string]$privado.$clave, 'Process')
    }
    $env:ME_CORREO_ACEPTACION_SANDBOX = if ($Verificado) { 'false' } else { 'true' }
    $env:ME_CORREO_ACEPTACION_VERIFICADA = if ($Verificado) { 'true' } else { 'false' }
    if ($Verificado) { $env:MAIL_FROM_NAME = 'MasterExpress Control' }
    $env:MAIL_REPLY_TO_ADDRESS = if ($Verificado) { $privado.MAIL_REPLY_TO_ADDRESS } else { $null }
    $env:ME_CORREO_URL_SPA_LOCAL = 'http://127.0.0.1:5188'
    $estado = & php (Join-Path $Raiz 'scripts/comprobar-correo-aceptacion.php') 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'El perfil privado Resend o la cola no corresponden a la aceptación autorizada.' }
    $auditoria = $estado | ConvertFrom-Json
    Write-Host "Correo protegido ($($auditoria.perfil)). Trabajos anteriores fuera del trabajador: $($auditoria.anteriores). Dedicados: $($auditoria.dedicados). Fallidos: $($auditoria.fallidos_dedicados)."
    return $auditoria.colas
}

function Buscar-TrabajadorAceptacion([int]$IdTrabajador, [string]$Artisan, [string]$Colas, $Registro) {
    if (-not $IdTrabajador) { return $null }
    $activo = Get-Process -Id $IdTrabajador -ErrorAction SilentlyContinue
    if (-not $activo -or $activo.ProcessName -ne 'php') { return $null }
    if ($Registro.inicioUtc) {
        if ($Registro.inicioUtc -ne $activo.StartTime.ToUniversalTime().Ticks.ToString()) { return $null }
        if ($Registro.artisan -ne $Artisan -or $Registro.colas -ne $Colas) {
            throw 'El trabajador registrado corresponde a otra ruta o colas de aceptación.'
        }
        return $activo
    }
    $proceso = Get-CimInstance Win32_Process -Filter "ProcessId = $IdTrabajador" -ErrorAction SilentlyContinue
    if (-not $proceso) {
        throw 'No se pudo identificar el trabajador previamente registrado. Comprueba ese proceso antes de iniciar otro.'
    }
    if ($proceso -and $proceso.Name -eq 'php.exe' -and
        [string]$proceso.CommandLine -like ('*' + $Artisan + '*') -and
        [string]$proceso.CommandLine -like ('*queue:work database --queue=' + $Colas + '*')) {
        return $activo
    }
    return $null
}
