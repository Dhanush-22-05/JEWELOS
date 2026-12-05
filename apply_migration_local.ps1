[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$PostgresPassword = $null
)

$ErrorActionPreference = 'Stop'

$postgresBin = 'D:\postgresq\bin'
$psqlPath = Join-Path $postgresBin 'psql.exe'
$backendDir = 'D:\JEWELOS\backend'
$prismaCmd = Join-Path $backendDir 'node_modules\.bin\prisma.cmd'
$envFilePath = Join-Path $backendDir '.env'
$databaseName = 'jewelos'
$hostName = '127.0.0.1'
$port = 5432
$userName = 'postgres'

if (-not (Test-Path -LiteralPath $psqlPath)) {
    Write-Error "psql executable not found at: $psqlPath"
    exit 1
}

# 1. Ask for password using Read-Host -AsSecureString
$plainPassword = $PostgresPassword
if ([string]::IsNullOrEmpty($plainPassword)) {
    $securePassword = Read-Host 'Enter LOCAL PostgreSQL postgres password' -AsSecureString
    if ($null -eq $securePassword -or $securePassword.Length -eq 0) {
        Write-Error 'A local PostgreSQL password was not supplied.'
        exit 1
    }
    # 2. Convert to process-local value
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    try {
        $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
        $passwordPointer = $null
    }
}

$encodedPassword = [Uri]::EscapeDataString($plainPassword)
$localDatabaseUrl = "postgresql://${userName}:${encodedPassword}@${hostName}:${port}/${databaseName}?schema=public"

$savedPgPassword = [Environment]::GetEnvironmentVariable('PGPASSWORD', 'Process')
$savedDatabaseUrl = [Environment]::GetEnvironmentVariable('DATABASE_URL', 'Process')
$savedDirectUrl = [Environment]::GetEnvironmentVariable('DIRECT_URL', 'Process')

# Read current .env content to backup and temporarily inject authenticated local url for Prisma CLI
$originalEnvContent = $null
if (Test-Path -LiteralPath $envFilePath) {
    $originalEnvContent = [System.IO.File]::ReadAllText($envFilePath, [System.Text.Encoding]::UTF8)
}

try {
    # 3. Set process-local DATABASE_URL / DIRECT_URL / PGPASSWORD
    $env:PGPASSWORD = $plainPassword
    $env:DATABASE_URL = $localDatabaseUrl
    $env:DIRECT_URL = $localDatabaseUrl

    $tempEnvContent = @"
DATABASE_URL="$localDatabaseUrl"
DIRECT_URL="$localDatabaseUrl"
NODE_ENV="development"
PORT="4000"
JWT_SECRET="local_dev_secret_key_minimum_32_chars_jewelos"
"@
    [System.IO.File]::WriteAllText($envFilePath, $tempEnvContent, [System.Text.Encoding]::UTF8)

    # 4. Verify local connection using psql
    Write-Output "=== STEP 1: Verifying Local Database Connection ==="
    $verifyConnSql = "SELECT current_database(), current_user, version();"
    $tempSqlFile = [System.IO.Path]::GetTempFileName()
    [System.IO.File]::WriteAllText($tempSqlFile, $verifyConnSql, [System.Text.Encoding]::UTF8)
    try {
        $connOutput = & $psqlPath --host=$hostName --port=$port --username=$userName --dbname=$databaseName --no-password -X -t -A -f $tempSqlFile 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Local PostgreSQL password authentication failed.`n$connOutput"
            exit 1
        }
        Write-Output "Connected successfully: $connOutput"
    }
    finally {
        if (Test-Path -LiteralPath $tempSqlFile) {
            Remove-Item -LiteralPath $tempSqlFile -Force -ErrorAction SilentlyContinue
        }
    }

    # 5. Run prisma migrate status
    Write-Output "`n=== STEP 2: Checking Initial Prisma Migration Status ==="
    Push-Location -LiteralPath $backendDir
    try {
        if (Test-Path -LiteralPath $prismaCmd) {
            & $prismaCmd migrate status
        } else {
            & npx prisma migrate status
        }
    }
    finally {
        Pop-Location
    }

    # 6. Inspect _prisma_migrations for failed 20261003100000_employee_onboarding
    Write-Output "`n=== STEP 3: Inspecting _prisma_migrations for Failed Migration ==="
    $queryMigrationsSql = @"
SELECT migration_name, finished_at, rolled_back_at, applied_steps_count
FROM "_prisma_migrations"
ORDER BY migration_name;
"@
    $tempSqlFile = [System.IO.Path]::GetTempFileName()
    [System.IO.File]::WriteAllText($tempSqlFile, $queryMigrationsSql, [System.Text.Encoding]::UTF8)
    try {
        & $psqlPath --host=$hostName --port=$port --username=$userName --dbname=$databaseName --no-password -X -f $tempSqlFile
    }
    finally {
        if (Test-Path -LiteralPath $tempSqlFile) {
            Remove-Item -LiteralPath $tempSqlFile -Force -ErrorAction SilentlyContinue
        }
    }

    # 7. BEFORE migrate deploy, run prisma migrate resolve --rolled-back 20261003100000_employee_onboarding
    Write-Output "`n=== STEP 4: Resolving Failed Migration 20261003100000_employee_onboarding ==="
    Push-Location -LiteralPath $backendDir
    try {
        if (Test-Path -LiteralPath $prismaCmd) {
            & $prismaCmd migrate resolve --rolled-back 20261003100000_employee_onboarding
        } else {
            & npx prisma migrate resolve --rolled-back 20261003100000_employee_onboarding
        }
        # 8. Check exit code
        $resolveExitCode = $LASTEXITCODE
        Write-Output "Resolve command exit code: $resolveExitCode"
        if ($resolveExitCode -ne 0) {
            Write-Error "Prisma migrate resolve failed with exit code $resolveExitCode. STOPPING."
            exit $resolveExitCode
        }
    }
    finally {
        Pop-Location
    }

    # 9. Verify migration status again
    Write-Output "`n=== STEP 5: Verifying Migration Status After Resolve ==="
    Push-Location -LiteralPath $backendDir
    try {
        if (Test-Path -LiteralPath $prismaCmd) {
            & $prismaCmd migrate status
        } else {
            & npx prisma migrate status
        }
    }
    finally {
        Pop-Location
    }

    # 10. Run prisma migrate deploy
    Write-Output "`n=== STEP 6: Deploying All Pending Migrations Locally ==="
    Push-Location -LiteralPath $backendDir
    try {
        if (Test-Path -LiteralPath $prismaCmd) {
            & $prismaCmd migrate deploy
        } else {
            & npx prisma migrate deploy
        }
        # 11. Check exit code
        $deployExitCode = $LASTEXITCODE
        Write-Output "Prisma migrate deploy exit code: $deployExitCode"
        if ($deployExitCode -ne 0) {
            Write-Error "Prisma migrate deploy failed with exit code $deployExitCode. STOPPING."
            exit $deployExitCode
        }
    }
    finally {
        Pop-Location
    }

    # 12. Run prisma migrate status
    Write-Output "`n=== STEP 7: Final Migration Status Check ==="
    Push-Location -LiteralPath $backendDir
    try {
        if (Test-Path -LiteralPath $prismaCmd) {
            & $prismaCmd migrate status
        } else {
            & npx prisma migrate status
        }
    }
    finally {
        Pop-Location
    }

    # 13 & 14. Verify all 10 migrations in _prisma_migrations
    Write-Output "`n=== STEP 8: Verifying All 10 Migrations in _prisma_migrations ==="
    $tempSqlFile = [System.IO.Path]::GetTempFileName()
    [System.IO.File]::WriteAllText($tempSqlFile, $queryMigrationsSql, [System.Text.Encoding]::UTF8)
    try {
        & $psqlPath --host=$hostName --port=$port --username=$userName --dbname=$databaseName --no-password -X -f $tempSqlFile
    }
    finally {
        if (Test-Path -LiteralPath $tempSqlFile) {
            Remove-Item -LiteralPath $tempSqlFile -Force -ErrorAction SilentlyContinue
        }
    }

    Write-Output "`n=== STEP 9: Verifying Database Base Tables ==="
    $tablesSql = @"
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
"@
    $tempSqlFile = [System.IO.Path]::GetTempFileName()
    [System.IO.File]::WriteAllText($tempSqlFile, $tablesSql, [System.Text.Encoding]::UTF8)
    try {
        & $psqlPath --host=$hostName --port=$port --username=$userName --dbname=$databaseName --no-password -X -t -A -f $tempSqlFile
    }
    finally {
        if (Test-Path -LiteralPath $tempSqlFile) {
            Remove-Item -LiteralPath $tempSqlFile -Force -ErrorAction SilentlyContinue
        }
    }
}
finally {
    if ($null -ne $originalEnvContent) {
        [System.IO.File]::WriteAllText($envFilePath, $originalEnvContent, [System.Text.Encoding]::UTF8)
    }
    $env:PGPASSWORD = $savedPgPassword
    $env:DATABASE_URL = $savedDatabaseUrl
    $env:DIRECT_URL = $savedDirectUrl
    $plainPassword = $null
    $encodedPassword = $null
    $localDatabaseUrl = $null
}

