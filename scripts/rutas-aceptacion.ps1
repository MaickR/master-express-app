function Resolver-DirectorioFisico([string]$Ruta) {
    $directorio = Get-Item -LiteralPath $Ruta -Force -ErrorAction Stop
    if ($directorio -isnot [IO.DirectoryInfo]) { throw 'Se esperaba un directorio de Windows.' }
    $rutaFisica = $directorio.FullName
    for ($padre = $directorio; $padre; $padre = $padre.Parent) {
        if ($padre.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'El directorio persistente y sus padres deben ser rutas físicas.'
        }
    }
    return $rutaFisica.TrimEnd('\', '/')
}

function Proteger-RaizAceptacion([string]$Ruta) {
    $fisica = Resolver-DirectorioFisico $Ruta
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $derechos = [Security.AccessControl.FileSystemRights]::Delete -bor
        [Security.AccessControl.FileSystemRights]::DeleteSubdirectoriesAndFiles
    $original = Get-Acl -LiteralPath $fisica
    $acl = [Security.AccessControl.DirectorySecurity]::new()
    $acl.SetSecurityDescriptorBinaryForm($original.GetSecurityDescriptorBinaryForm(), 'Access')
    $regla = [Security.AccessControl.FileSystemAccessRule]::new(
        $sid, $derechos, 'None', 'None', 'Deny')
    $acl.AddAccessRule($regla)
    $directorio = Get-Item -LiteralPath $fisica -Force
    if ($PSVersionTable.PSEdition -eq 'Desktop') {
        $directorio.SetAccessControl($acl)
    } else {
        [IO.FileSystemAclExtensions]::SetAccessControl($directorio, $acl)
    }
    $verificacion = (Get-Acl -LiteralPath $fisica).GetAccessRules($true, $false, [Security.Principal.SecurityIdentifier])
    if (-not ($verificacion | Where-Object {
        $_.IdentityReference -eq $sid -and $_.AccessControlType -eq 'Deny' -and
            ($_.FileSystemRights -band $derechos) -eq $derechos -and $_.InheritanceFlags -eq 'None'
    })) { throw 'Windows no conservó la protección de la carpeta.' }
}
