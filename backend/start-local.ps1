$ErrorActionPreference = 'Stop'

$backendDir = 'D:\JEWELOS\backend'
$hostName = '127.0.0.1'
$port = 5432
$databaseName = 'jewelos'
$securePassword = $null
$plainPassword = $null
$encodedPassword = $null
$localDatabaseUrl = $null
$savedDatabaseUrl = [Environment]::GetEnvironmentVariable('DATABASE_URL', 'Process')
$savedDirectUrl = [Environment]::GetEnvironmentVariable('DIRECT_URL', 'Process')

try {
    if ([Console]::IsInputRedirected) {
        throw 'This PowerShell session has redirected input. Start the backend from an interactive PowerShell console.'
    }

    $securePassword = Read-Host 'Enter the LOCAL PostgreSQL postgres password (input is masked)' -AsSecureString
    if ($null -eq $securePassword -or $securePassword.Length -eq 0) {
        throw 'A local PostgreSQL password was not supplied.'
    }

    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    try {
        $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
        $passwordPointer = $null
    }

    $encodedPassword = [System.Uri]::EscapeDataString($plainPassword)
    $localDatabaseUrl = 'postgresql://postgres:{0}@{1}:{2}/{3}?schema=public' -f `
        $encodedPassword, $hostName, $port, $databaseName
    $env:DATABASE_URL = $localDatabaseUrl
    $env:DIRECT_URL = $localDatabaseUrl

    Push-Location -LiteralPath $backendDir
    try {
        & npm.cmd run dev
        if ($LASTEXITCODE -ne 0) {
            throw ("Node backend exited with code {0}." -f $LASTEXITCODE)
        }
    }
    finally {
        Pop-Location
    }
}
catch {
    $message = [string]$_.Exception.Message
    foreach ($secret in @($plainPassword, $encodedPassword, $localDatabaseUrl)) {
        if (-not [string]::IsNullOrEmpty($secret)) {
            $message = $message.Replace($secret, '[REDACTED]')
        }
    }
    $message = [regex]::Replace($message, '(?i)(postgres(?:ql)?://)[^\s''"<>]+', '$1[REDACTED]')
    Write-Output ("ROOT CAUSE: {0}" -f $message)
    exit 1
}
finally {
    [Environment]::SetEnvironmentVariable('DATABASE_URL', $savedDatabaseUrl, 'Process')
    [Environment]::SetEnvironmentVariable('DIRECT_URL', $savedDirectUrl, 'Process')
    if ($null -ne $securePassword) {
        $securePassword.Dispose()
    }
    foreach ($name in @('plainPassword', 'encodedPassword', 'localDatabaseUrl', 'passwordPointer')) {
        Remove-Variable -Name $name -ErrorAction SilentlyContinue
    }
}
