[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$psqlPath = 'D:\postgresq\bin\psql.exe'
$hostName = '127.0.0.1'
$port = 5432
$userName = 'postgres'
$databaseName = 'jewelos'

if (-not (Test-Path -LiteralPath $psqlPath)) {
    Write-Error "psql executable not found at: $psqlPath"
    exit 1
}

$service = Get-Service -Name 'postgresql-x64-17' -ErrorAction SilentlyContinue
if ($null -ne $service) {
    Write-Output "PostgreSQL Service Status: $($service.Status)"
}

Write-Output "Target Database: $databaseName on $hostName`:$port as user $userName"
Write-Output "PSQL Executable: $psqlPath"
Write-Output ""

$securePassword = Read-Host 'Enter the LOCAL PostgreSQL postgres password (input is masked)' -AsSecureString
if ($null -eq $securePassword -or $securePassword.Length -eq 0) {
    Write-Error 'A local PostgreSQL password was not supplied.'
    exit 1
}

$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
$plainPassword = $null
try {
    $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $passwordPointer = $null
}

$savedPgPassword = [Environment]::GetEnvironmentVariable('PGPASSWORD', 'Process')

function Invoke-RawPsqlQuery {
    param(
        [Parameter(Mandatory = $true)][string]$Query,
        [Parameter(Mandatory = $false)][string]$DatabaseName = $databaseName
    )

    $stdoutFile = [System.IO.Path]::GetTempFileName()
    $stderrFile = [System.IO.Path]::GetTempFileName()

    try {
        & $psqlPath --host=$hostName --port=$port --username=$userName --dbname=$DatabaseName --no-password -X --command=$Query 1>$stdoutFile 2>$stderrFile
        $exitCode = $LASTEXITCODE
        $stdoutContent = [System.IO.File]::ReadAllText($stdoutFile)
        $stderrContent = [System.IO.File]::ReadAllText($stderrFile)

        return [PSCustomObject]@{
            ExitCode = $exitCode
            Stdout   = $stdoutContent
            Stderr   = $stderrContent
        }
    }
    finally {
        if (Test-Path -LiteralPath $stdoutFile) {
            Remove-Item -LiteralPath $stdoutFile -Force -ErrorAction SilentlyContinue
        }
        if (Test-Path -LiteralPath $stderrFile) {
            Remove-Item -LiteralPath $stderrFile -Force -ErrorAction SilentlyContinue
        }
    }
}

try {
    $env:PGPASSWORD = $plainPassword

    Write-Output "============================================================"
    Write-Output "QUERY 1: PostgreSQL Connection & Database Identity"
    Write-Output "============================================================"
    $identitySql = @"
SELECT
    current_database() AS database_name,
    current_user AS database_user,
    inet_server_addr()::text AS server_address,
    inet_server_port() AS server_port,
    version() AS postgres_version;
"@

    $res1 = Invoke-RawPsqlQuery -Query $identitySql

    Write-Output ("PSQL Exit Code: {0}" -f $res1.ExitCode)
    Write-Output "--- STDOUT BEGIN ---"
    [Console]::Out.Write($res1.Stdout)
    if (-not $res1.Stdout.EndsWith("`n")) { Write-Output "" }
    Write-Output "--- STDOUT END ---"

    Write-Output "--- STDERR BEGIN ---"
    [Console]::Out.Write($res1.Stderr)
    if (-not $res1.Stderr.EndsWith("`n")) { Write-Output "" }
    Write-Output "--- STDERR END ---"
    Write-Output ""

    if ($res1.ExitCode -ne 0) {
        Write-Output "Identity query returned non-zero exit code. Stopping further queries."
        return
    }

    Write-Output "============================================================"
    Write-Output "QUERY 2: Non-system Schemas"
    Write-Output "============================================================"
    $schemaSql = @"
SELECT schema_name
FROM information_schema.schemata
ORDER BY schema_name;
"@
    $res2 = Invoke-RawPsqlQuery -Query $schemaSql
    Write-Output ("PSQL Exit Code: {0}" -f $res2.ExitCode)
    Write-Output "--- STDOUT BEGIN ---"
    [Console]::Out.Write($res2.Stdout)
    if (-not $res2.Stdout.EndsWith("`n")) { Write-Output "" }
    Write-Output "--- STDOUT END ---"
    if (-not [string]::IsNullOrWhiteSpace($res2.Stderr)) {
        Write-Output "--- STDERR BEGIN ---"
        [Console]::Out.Write($res2.Stderr)
        if (-not $res2.Stderr.EndsWith("`n")) { Write-Output "" }
        Write-Output "--- STDERR END ---"
    }
    Write-Output ""

    Write-Output "============================================================"
    Write-Output "QUERY 3: Tables in 'public' Schema"
    Write-Output "============================================================"
    $tablesSql = @"
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;
"@
    $res3 = Invoke-RawPsqlQuery -Query $tablesSql
    Write-Output ("PSQL Exit Code: {0}" -f $res3.ExitCode)
    Write-Output "--- STDOUT BEGIN ---"
    [Console]::Out.Write($res3.Stdout)
    if (-not $res3.Stdout.EndsWith("`n")) { Write-Output "" }
    Write-Output "--- STDOUT END ---"
    if (-not [string]::IsNullOrWhiteSpace($res3.Stderr)) {
        Write-Output "--- STDERR BEGIN ---"
        [Console]::Out.Write($res3.Stderr)
        if (-not $res3.Stderr.EndsWith("`n")) { Write-Output "" }
        Write-Output "--- STDERR END ---"
    }
    Write-Output ""

    Write-Output "============================================================"
    Write-Output "QUERY 4: Prisma Migrations Log (_prisma_migrations)"
    Write-Output "============================================================"
    $migrationsSql = @"
SELECT migration_name, finished_at
FROM public."_prisma_migrations"
ORDER BY started_at;
"@
    $res4 = Invoke-RawPsqlQuery -Query $migrationsSql
    Write-Output ("PSQL Exit Code: {0}" -f $res4.ExitCode)
    Write-Output "--- STDOUT BEGIN ---"
    [Console]::Out.Write($res4.Stdout)
    if (-not $res4.Stdout.EndsWith("`n")) { Write-Output "" }
    Write-Output "--- STDOUT END ---"
    if (-not [string]::IsNullOrWhiteSpace($res4.Stderr)) {
        Write-Output "--- STDERR BEGIN ---"
        [Console]::Out.Write($res4.Stderr)
        if (-not $res4.Stderr.EndsWith("`n")) { Write-Output "" }
        Write-Output "--- STDERR END ---"
    }
    Write-Output ""

    Write-Output "============================================================"
    Write-Output "QUERY 5: Application Table Row Counts"
    Write-Output "============================================================"
    $appTables = @(
        'User',
        'Company',
        'Branch',
        'Customer',
        'Role',
        'Permission',
        'RolePermission',
        'UserCompanyMembership',
        'UserBranchMembership',
        'SecurityAuditEvent',
        'Tag',
        'OnboardingInvite',
        'OnboardingApplication',
        'OnboardingRateLimitWindow',
        '_prisma_migrations'
    )

    foreach ($tbl in $appTables) {
        $countSql = "SELECT count(*) AS total_rows FROM public.`"$tbl`";"
        $resCount = Invoke-RawPsqlQuery -Query $countSql
        if ($resCount.ExitCode -eq 0) {
            $lines = ($resCount.Stdout -split "`r?`n") | Where-Object { $_ -match '^\s*\d+\s*$' }
            $cnt = if ($lines) { ($lines[0]).Trim() } else { $resCount.Stdout.Trim() }
            Write-Output ("  Table public.`"{0}`": {1} rows" -f $tbl, $cnt)
        }
        else {
            Write-Output ("  Table public.`"{0}`": DOES NOT EXIST or query error (Exit Code {1})" -f $tbl, $resCount.ExitCode)
        }
    }
    Write-Output ""

}
finally {
    $plainPassword = $null
    if ($null -ne $savedPgPassword) {
        $env:PGPASSWORD = $savedPgPassword
    }
    else {
        Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
    }
}

