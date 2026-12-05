$ErrorActionPreference = 'Stop'

$postgresBin = 'D:\postgresq\bin'
$backendDir = 'D:\JEWELOS\backend'
$frontendDir = 'D:\JEWELOS\frontend'
$dumpFile = 'D:\JEWELOS\backups\jewelos-supabase-backup.dump'
$databaseName = 'jewelos'
$hostName = '127.0.0.1'
$port = 5432
$migrationNames = @(
    '20261002211000_existing_schema_baseline',
    '20261002211100_company_branch_permissions',
    '20261002213000_seed_core_permissions',
    '20261002220000_owner_password_reset_audit',
    '20261003100000_employee_onboarding',
    '20261004120000_onboarding_rate_limits',
    '20261004130000_public_api_lockdown',
    '20261004200500_customer_mutation_permissions'
)
$stages = @(
    'Local PostgreSQL',
    'Local PostgreSQL authentication and database safety gate',
    'Backup restore',
    'Prisma migrations',
    'Schema verification',
    'Data verification',
    'Local-only environment configuration',
    'Prisma validate',
    'Prisma generate',
    'TypeScript check',
    'Node unit tests',
    'Node integration tests',
    'Frontend tests',
    'Frontend build'
)
$stageResults = [ordered]@{}
foreach ($stage in $stages) {
    $stageResults[$stage] = 'SKIPPED'
}
$currentStage = $stages[0]
$savedEnvironment = @{}
$securePassword = $null
$plainPassword = $null
$encodedPassword = $null
$localDatabaseUrl = $null
$failureDiagnostic = $null
$safetyStop = $false
$filteredTocPath = $null
$excludedTocCategories = [ordered]@{}

function Get-SafeDiagnostic {
    param([Parameter(Mandatory = $true)][object]$Value)

    $text = [string]$Value
    foreach ($secret in @($script:plainPassword, $script:encodedPassword, $script:localDatabaseUrl)) {
        if (-not [string]::IsNullOrEmpty($secret)) {
            $text = $text.Replace($secret, '[REDACTED]')
        }
    }
    $text = [regex]::Replace($text, '(?i)(postgres(?:ql)?://)[^\s''"<>]+', '$1[REDACTED]')
    $text = [regex]::Replace($text, '(?i)(password\s*[=:]\s*)[^\s;''"]+', '$1[REDACTED]')
    return $text
}

function Write-SafeCommandDiagnostics {
    param([object[]]$Output)

    foreach ($item in $Output) {
        $line = Get-SafeDiagnostic -Value $item
        if (-not [string]::IsNullOrWhiteSpace($line)) {
            Write-Output ("  {0}" -f $line)
        }
    }
}

function Invoke-CheckedCommand {
    param(
        [Parameter(Mandatory = $true)][string]$Executable,
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [Parameter(Mandatory = $true)][string]$WorkingDirectory
    )

    Push-Location -LiteralPath $WorkingDirectory
    try {
        $output = @(& $Executable @Arguments 2>&1)
        $exitCode = $LASTEXITCODE
        if ($exitCode -ne 0) {
            Write-SafeCommandDiagnostics -Output $output
            throw ("Command failed with exit code {0}." -f $exitCode)
        }
    }
    finally {
        Pop-Location
    }
}

function Invoke-LocalQuery {
    param(
        [Parameter(Mandatory = $true)][string]$Database,
        [Parameter(Mandatory = $true)][string]$Query
    )

    $output = @(& $script:psqlPath -X -A -t -F '|' -w `
        --host=$script:hostName --port=$script:port --username=postgres `
        --dbname=$Database --no-password --set=ON_ERROR_STOP=1 `
        --command=$Query 2>&1)

    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
        Write-SafeCommandDiagnostics -Output $output
        throw ("Local PostgreSQL query failed with exit code {0}." -f $exitCode)
    }

    return (($output -join "`n").Trim())
}

function Set-EnvironmentEntry {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Key,
        [Parameter(Mandatory = $true)][string]$Value
    )

    $lines = [System.IO.File]::ReadAllLines($Path)
    $pattern = '^\s*' + [regex]::Escape($Key) + '\s*='
    $matches = @($lines | Where-Object { $_ -match $pattern })
    if ($matches.Count -ne 1) {
        throw 'Environment file did not contain exactly one expected setting.'
    }

    $replacement = @(
        foreach ($line in $lines) {
            if ($line -match $pattern) {
                '{0}="{1}"' -f $Key, $Value
            }
            else {
                $line
            }
        }
    )
    $encoding = New-Object System.Text.UTF8Encoding -ArgumentList $false
    [System.IO.File]::WriteAllLines($Path, [string[]]$replacement, $encoding)
}

try {
    $currentStage = $stages[0]

    $psqlPath = Join-Path $postgresBin 'psql.exe'
    $createdbPath = Join-Path $postgresBin 'createdb.exe'
    $restorePath = Join-Path $postgresBin 'pg_restore.exe'
    $pgIsReadyPath = Join-Path $postgresBin 'pg_isready.exe'
    foreach ($toolPath in @($psqlPath, $createdbPath, $restorePath)) {
        if (-not (Test-Path -LiteralPath $toolPath -PathType Leaf)) {
            throw 'A required PostgreSQL 17 executable is missing.'
        }
    }
    if (-not (Test-Path -LiteralPath $pgIsReadyPath -PathType Leaf)) {
        throw 'pg_isready.exe is missing from the PostgreSQL installation.'
    }
    if (-not (Test-Path -LiteralPath $dumpFile -PathType Leaf)) {
        throw 'The specified backup file is missing.'
    }
    $backupArchiveList = @(& $restorePath --list $dumpFile 2>&1)
    $backupListExitCode = $LASTEXITCODE
    if ($backupListExitCode -ne 0 -or $backupArchiveList.Count -eq 0) {
        Write-SafeCommandDiagnostics -Output $backupArchiveList
        throw 'The specified backup is not a readable PostgreSQL archive.'
    }

    $filteredTocPath = Join-Path $env:TEMP ('jewelos-local-restore-{0}.list' -f [guid]::NewGuid().ToString('N'))
    $filteredToc = [System.Collections.Generic.List[string]]::new()
    $platformSchemaPattern = '\b(?:SCHEMA|TABLE DATA|TABLE|SEQUENCE OWNED BY|SEQUENCE SET|SEQUENCE|FUNCTION|PROCEDURE|TYPE|DOMAIN|VIEW|MATERIALIZED VIEW|INDEX|CONSTRAINT|FK CONSTRAINT|TRIGGER|POLICY|ACL|COMMENT|DEFAULT|CHECK CONSTRAINT|ROW SECURITY|SECURITY LABEL)\s+(?:-\s+)?(?:auth|storage|realtime|vault|graphql|graphql_public|pgbouncer)\b|\bCOMMENT\s+-\s+(?:TABLE|SEQUENCE|FUNCTION|PROCEDURE|TYPE|DOMAIN|VIEW|MATERIALIZED VIEW|INDEX|CONSTRAINT|TRIGGER|POLICY)\s+(?:auth|storage|realtime|vault|graphql|graphql_public|pgbouncer)\b'
    $supabaseExtensionFunctions = @(
        'grant_pg_cron_access',
        'grant_pg_graphql_access',
        'grant_pg_net_access',
        'pgrst_ddl_watch',
        'pgrst_drop_watch',
        'set_graphql_placeholder'
    )
    $excludedTocEntries = 0
    foreach ($tocLine in $backupArchiveList) {
        $category = $null
        if ($tocLine -match '^\s*\d+;') {
            if ($tocLine -match '\bEXTENSION - supabase_vault\b|\bCOMMENT - EXTENSION supabase_vault\b') {
                $category = 'supabase_vault extension metadata'
            }
            elseif ($tocLine -match $platformSchemaPattern) {
                $category = 'Supabase platform schemas and their objects'
            }
            elseif ($tocLine -match '\bPUBLICATION - supabase_realtime\b') {
                $category = 'Supabase realtime publication'
            }
            elseif ($tocLine -match '\bEVENT TRIGGER - (?:ensure_rls|issue_graphql_placeholder|issue_pg_cron_access|issue_pg_graphql_access|issue_pg_net_access|pgrst_ddl_watch|pgrst_drop_watch)\b') {
                $category = 'Supabase platform event triggers'
            }
            elseif ($tocLine -match '\bFUNCTION public rls_auto_enable\(' -or
                $tocLine -match '\bpublic FUNCTION rls_auto_enable\(') {
                $category = 'Supabase platform RLS bootstrap function'
            }
            else {
                foreach ($functionName in $supabaseExtensionFunctions) {
                    $escapedFunctionName = [regex]::Escape($functionName)
                    if ($tocLine -match ('\bFUNCTION extensions ' + $escapedFunctionName + '\(') -or
                        $tocLine -match ('\bextensions FUNCTION ' + $escapedFunctionName + '\(')) {
                        $category = 'Supabase platform extension helper functions'
                        break
                    }
                }
            }
        }

        if ($category) {
            $filteredToc.Add(';' + $tocLine)
            $excludedTocEntries++
            if (-not $excludedTocCategories.Contains($category)) {
                $excludedTocCategories[$category] = 0
            }
            $excludedTocCategories[$category]++
        }
        else {
            $filteredToc.Add($tocLine)
        }
    }
    if ($excludedTocEntries -eq 0) {
        throw 'The backup TOC contained none of the expected Supabase-only entries; refusing an unfiltered restore.'
    }
    $remainingPlatformEntries = @(
        $filteredToc | Where-Object {
            $_ -notmatch '^\s*;' -and (
                $_ -match $platformSchemaPattern -or
                $_ -match '\bEXTENSION - supabase_vault\b|\bCOMMENT - EXTENSION supabase_vault\b' -or
                $_ -match '\bPUBLICATION - supabase_realtime\b' -or
                $_ -match '\bEVENT TRIGGER - (?:ensure_rls|issue_graphql_placeholder|issue_pg_cron_access|issue_pg_graphql_access|issue_pg_net_access|pgrst_ddl_watch|pgrst_drop_watch)\b' -or
                $_ -match '\bFUNCTION public rls_auto_enable\(' -or
                $_ -match '\bpublic FUNCTION rls_auto_enable\(' -or
                $_ -match '\b(?:FUNCTION extensions|extensions FUNCTION) (?:grant_pg_cron_access|grant_pg_graphql_access|grant_pg_net_access|pgrst_ddl_watch|pgrst_drop_watch|set_graphql_placeholder)\('
            )
        }
    )
    if ($remainingPlatformEntries.Count -gt 0) {
        throw 'The restore TOC filter left a known Supabase-only object enabled.'
    }
    foreach ($standardExtension in @('pg_stat_statements', 'pgcrypto', 'uuid-ossp')) {
        $standardExtensionPattern = '^\s*\d+;.*\bEXTENSION - "?{0}"?\s*$' -f [regex]::Escape($standardExtension)
        if (-not ($filteredToc | Where-Object { $_ -match $standardExtensionPattern })) {
            throw ("The TOC filter unexpectedly excluded standard extension metadata: {0}." -f $standardExtension)
        }
    }
    if (-not ($backupArchiveList | Where-Object { $_ -match '^\s*\d+;.*\bTABLE DATA public User\b' }) -or
        -not ($backupArchiveList | Where-Object { $_ -match '^\s*\d+;.*\bTABLE DATA public _prisma_migrations\b' })) {
        throw 'The backup TOC is missing required JewelOS application or Prisma migration data.'
    }
    $requiredBaseTables = @(
        'User', 'Company', 'Branch', 'Role', 'Permission', 'RolePermission',
        'UserCompanyMembership', 'UserBranchMembership', 'Customer', 'Tag',
        'SecurityAuditEvent', '_prisma_migrations'
    )
    foreach ($tableName in $requiredBaseTables) {
        $tableTocPattern = '^\s*\d+;.*\bTABLE public ' + [regex]::Escape($tableName) + '\b'
        $dataTocPattern = '^\s*\d+;.*\bTABLE DATA public ' + [regex]::Escape($tableName) + '\b'
        if (-not ($filteredToc | Where-Object { $_ -match $tableTocPattern }) -or
            -not ($filteredToc | Where-Object { $_ -match $dataTocPattern })) {
            throw ("The restore filter would omit required JewelOS table data: {0}." -f $tableName)
        }
    }
    $tocEncoding = New-Object System.Text.UTF8Encoding -ArgumentList $false
    [System.IO.File]::WriteAllLines($filteredTocPath, [string[]]$filteredToc, $tocEncoding)
    if (-not (Test-Path -LiteralPath (Join-Path $backendDir 'package.json') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $backendDir 'prisma\schema.prisma') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $backendDir 'node_modules\.bin\prisma.cmd') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $backendDir 'node_modules\.bin\tsc.cmd') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $backendDir 'node_modules\.bin\tsx.cmd') -PathType Leaf)) {
        throw 'A required backend file or installed tool is missing.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'package.json') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $frontendDir '.env') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $frontendDir '.env.local') -PathType Leaf)) {
        throw 'A required frontend file is missing.'
    }

    $migrationRoot = Join-Path $backendDir 'prisma\migrations'
    $foundMigrations = @(
        Get-ChildItem -LiteralPath $migrationRoot -Directory |
            Select-Object -ExpandProperty Name |
            Sort-Object
    )
    $expectedMigrations = @($migrationNames | Sort-Object)
    if (($foundMigrations -join "`n") -ne ($expectedMigrations -join "`n")) {
        throw 'The Prisma migration directory set does not match the expected eight migrations.'
    }
    foreach ($migrationName in $migrationNames) {
        if (-not (Test-Path -LiteralPath (Join-Path $migrationRoot "$migrationName\migration.sql") -PathType Leaf)) {
            throw 'A required Prisma migration file is missing.'
        }
    }

    $backendEnvPath = Join-Path $backendDir '.env'
    if (-not (Test-Path -LiteralPath $backendEnvPath -PathType Leaf)) {
        throw 'The backend environment file is missing.'
    }
    foreach ($entry in @(
        @{ Path = $backendEnvPath; Key = 'DATABASE_URL' },
        @{ Path = $backendEnvPath; Key = 'DIRECT_URL' },
        @{ Path = (Join-Path $frontendDir '.env'); Key = 'VITE_API_BASE_URL' },
        @{ Path = (Join-Path $frontendDir '.env.local'); Key = 'VITE_API_BASE_URL' }
    )) {
        $pattern = '^\s*' + [regex]::Escape($entry.Key) + '\s*='
        $count = @([System.IO.File]::ReadAllLines($entry.Path) | Where-Object { $_ -match $pattern }).Count
        if ($count -ne 1) {
            throw 'An environment file is missing a unique required setting.'
        }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $backendDir 'src\app.test.ts') -PathType Leaf)) {
        throw 'The backend integration test entry point is missing.'
    }

    $service = Get-Service -Name 'postgresql-x64-17' -ErrorAction SilentlyContinue
    if ($null -eq $service -or $service.Status -ne 'Running') {
        throw 'The PostgreSQL 17 Windows service is not running.'
    }
    $psqlVersion = & $psqlPath --version 2>$null
    if ($LASTEXITCODE -ne 0 -or $psqlVersion -notmatch 'PostgreSQL\) 17\.') {
        throw 'The PostgreSQL client is not version 17.'
    }
    $readyOutput = @(& $pgIsReadyPath --host=$hostName --port=$port --timeout=3 2>&1)
    $readyExitCode = $LASTEXITCODE
    if ($readyExitCode -ne 0) {
        Write-SafeCommandDiagnostics -Output $readyOutput
        throw ("pg_isready reported PostgreSQL unavailable (exit code {0})." -f $readyExitCode)
    }
    $tcpProbe = Test-NetConnection -ComputerName $hostName -Port $port -WarningAction SilentlyContinue
    if (-not $tcpProbe.TcpTestSucceeded) {
        throw 'The local PostgreSQL endpoint is unreachable.'
    }
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[1]
    if ([Console]::IsInputRedirected) {
        throw 'This PowerShell session has redirected input, so it cannot safely collect the masked password. Rerun the script from an interactive PowerShell console.'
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

    foreach ($name in @('PGPASSWORD', 'DATABASE_URL', 'DIRECT_URL')) {
        $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
    }
    $env:PGPASSWORD = $plainPassword
    $encodedPassword = [System.Uri]::EscapeDataString($plainPassword)
    $localDatabaseUrl = 'postgresql://postgres:{0}@127.0.0.1:5432/jewelos?schema=public' -f $encodedPassword
    $env:DATABASE_URL = $localDatabaseUrl
    $env:DIRECT_URL = $localDatabaseUrl

    $serverMetadata = Invoke-LocalQuery -Database 'postgres' -Query @'
SELECT current_user,
       EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres'),
       current_setting('server_version_num')::integer / 10000,
       EXISTS (SELECT 1 FROM pg_database WHERE datname = 'jewelos');
'@
    $metadata = $serverMetadata -split '\|'
    if ($metadata.Count -ne 4 -or $metadata[0] -ne 'postgres' -or
        $metadata[1] -ne 't' -or $metadata[2] -ne '17') {
        throw 'Authentication succeeded, but the local server, authenticated role, or server version did not match expectations.'
    }
    if ($metadata[3] -eq 't') {
        $safetyStop = $true
        throw 'The local jewelos database already exists; stopped without modifying it.'
    }
    if ($metadata[3] -ne 'f') {
        throw 'The local database existence check returned an unexpected result.'
    }

    $createOutput = @(& $createdbPath --host=$hostName --port=$port --username=postgres --no-password $databaseName 2>&1)
    $createExitCode = $LASTEXITCODE
    if ($createExitCode -ne 0) {
        Write-SafeCommandDiagnostics -Output $createOutput
        throw ("Local database creation failed with exit code {0}." -f $createExitCode)
    }
    Write-Output 'Database creation: PASS'
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[2]
    $backupHash = (Get-FileHash -LiteralPath $dumpFile -Algorithm SHA256).Hash
    Write-Output 'Supabase-specific objects excluded from this local restore:'
    foreach ($category in $excludedTocCategories.Keys) {
        Write-Output ("  {0}: {1} TOC entries" -f $category, $excludedTocCategories[$category])
    }
    $restoreOutput = @(& $restorePath --exit-on-error --no-owner --no-privileges `
        --host=$hostName --port=$port --username=postgres --dbname=$databaseName `
        --no-password --use-list=$filteredTocPath $dumpFile 2>&1)
    $restoreExitCode = $LASTEXITCODE
    if ($restoreExitCode -ne 0) {
        Write-SafeCommandDiagnostics -Output $restoreOutput
        throw ("Backup restore failed with exit code {0}." -f $restoreExitCode)
    }

    $baselineCountsJson = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT json_build_object(
    'User', (SELECT count(*) FROM "User"),
    'Company', (SELECT count(*) FROM "Company"),
    'Branch', (SELECT count(*) FROM "Branch"),
    'Role', (SELECT count(*) FROM "Role"),
    'Permission', (SELECT count(*) FROM "Permission"),
    'RolePermission', (SELECT count(*) FROM "RolePermission"),
    'UserCompanyMembership', (SELECT count(*) FROM "UserCompanyMembership"),
    'UserBranchMembership', (SELECT count(*) FROM "UserBranchMembership"),
    'Customer', (SELECT count(*) FROM "Customer"),
    'Tag', (SELECT count(*) FROM "Tag"),
    'SecurityAuditEvent', (SELECT count(*) FROM "SecurityAuditEvent")
)::text;
'@
    $baselineCounts = $baselineCountsJson | ConvertFrom-Json
    $expectedBaseline = @{
        User = 1; Company = 1; Branch = 1; Role = 1; Permission = 2
        RolePermission = 2; UserCompanyMembership = 1; UserBranchMembership = 1
        Customer = 0; Tag = 0; SecurityAuditEvent = 1
    }
    foreach ($tableName in $expectedBaseline.Keys) {
        if ([long]$baselineCounts.$tableName -ne [long]$expectedBaseline[$tableName]) {
            throw 'Restored backup baseline row counts do not match the verified baseline.'
        }
    }
    if ((Get-FileHash -LiteralPath $dumpFile -Algorithm SHA256).Hash -ne $backupHash) {
        throw 'The backup file changed during restore.'
    }
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[3]
    $baselineRoles = Invoke-LocalQuery -Database $databaseName -Query `
        'SELECT string_agg("code", '','' ORDER BY "code" COLLATE "C") FROM "Role";'
    $baselinePermissions = Invoke-LocalQuery -Database $databaseName -Query `
        'SELECT string_agg("code", '','' ORDER BY "code" COLLATE "C") FROM "Permission";'
    if ($baselineRoles -ne 'OWNER' -or
        $baselinePermissions -ne 'customers:read,tags:read') {
        throw 'The restored schema does not match the expected migration 1-4 baseline.'
    }

    $baselineColumns = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT count(*)
FROM (VALUES
    ('User', 'id'), ('User', 'email'), ('User', 'password'), ('User', 'name'),
    ('User', 'role'), ('User', 'permissions'), ('User', 'tokenVersion'),
    ('Company', 'id'), ('Company', 'name'), ('Company', 'status'),
    ('Branch', 'id'), ('Branch', 'companyId'), ('Branch', 'code'), ('Branch', 'name'),
    ('Role', 'id'), ('Role', 'companyId'), ('Role', 'code'), ('Role', 'name'),
    ('Permission', 'code'), ('RolePermission', 'roleId'), ('RolePermission', 'permissionCode'),
    ('UserCompanyMembership', 'userId'), ('UserCompanyMembership', 'companyId'), ('UserCompanyMembership', 'roleId'),
    ('UserBranchMembership', 'userId'), ('UserBranchMembership', 'companyId'), ('UserBranchMembership', 'branchId'), ('UserBranchMembership', 'roleId'),
    ('Customer', 'id'), ('Customer', 'customerNo'), ('Customer', 'companyId'), ('Customer', 'branchId'),
    ('Tag', 'id'), ('Tag', 'tagNumber'), ('Tag', 'companyId'), ('Tag', 'branchId'),
    ('SecurityAuditEvent', 'id'), ('SecurityAuditEvent', 'userId'), ('SecurityAuditEvent', 'action'),
    ('SecurityAuditEvent', 'actor'), ('SecurityAuditEvent', 'createdAt'),
    ('SecurityAuditEvent', 'targetType'), ('SecurityAuditEvent', 'targetId'),
    ('SecurityAuditEvent', 'details')
) AS expected(table_name, column_name)
JOIN information_schema.columns AS actual
  ON actual.table_schema = 'public'
 AND actual.table_name = expected.table_name
 AND actual.column_name = expected.column_name;
'@
    if ($baselineColumns -ne '44') {
        throw 'The restored schema is missing columns from the expected migration 1-4 baseline.'
    }

    $nullableAuditUserId = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'SecurityAuditEvent'
  AND column_name = 'userId';
'@
    if ($nullableAuditUserId -ne 'YES') {
        throw 'The restored SecurityAuditEvent.userId does not reflect the expected baseline.'
    }

    $baselineIndexes = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT count(*)
FROM (VALUES
    ('User_email_key'), ('Customer_customerNo_key'), ('Customer_mobile_key'), ('Tag_tagNumber_key'),
    ('Branch_companyId_status_idx'), ('Branch_id_companyId_key'), ('Branch_companyId_code_key'),
    ('Role_id_companyId_key'), ('Role_companyId_code_key'), ('RolePermission_permissionCode_idx'),
    ('UserCompanyMembership_companyId_roleId_idx'), ('UserBranchMembership_companyId_userId_idx'),
    ('UserBranchMembership_branchId_roleId_idx'), ('Customer_companyId_branchId_idx'),
    ('Tag_companyId_branchId_idx'), ('SecurityAuditEvent_userId_createdAt_idx'),
    ('SecurityAuditEvent_action_createdAt_idx')
) AS expected(index_name)
JOIN pg_indexes AS actual
  ON actual.schemaname = 'public'
 AND actual.indexname = expected.index_name;
'@
    $baselineForeignKeys = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT count(*)
FROM (VALUES
    ('Branch_companyId_fkey'), ('Role_companyId_fkey'),
    ('RolePermission_roleId_fkey'), ('RolePermission_permissionCode_fkey'),
    ('UserCompanyMembership_userId_fkey'), ('UserCompanyMembership_companyId_fkey'),
    ('UserCompanyMembership_roleId_companyId_fkey'), ('UserBranchMembership_userId_fkey'),
    ('UserBranchMembership_companyId_fkey'), ('UserBranchMembership_branchId_companyId_fkey'),
    ('UserBranchMembership_roleId_companyId_fkey'), ('Customer_companyId_fkey'),
    ('Customer_branchId_companyId_fkey'), ('Tag_companyId_fkey'),
    ('Tag_branchId_companyId_fkey'), ('SecurityAuditEvent_userId_fkey')
) AS expected(constraint_name)
JOIN pg_constraint AS actual
  ON actual.connamespace = 'public'::regnamespace
 AND actual.conname = expected.constraint_name
 AND actual.contype = 'f';
'@
    $baselineRlsTables = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT count(*)
FROM (VALUES
    ('User'), ('Customer'), ('Tag'), ('Company'), ('Branch'), ('Role'),
    ('Permission'), ('RolePermission'), ('UserCompanyMembership'),
    ('UserBranchMembership'), ('SecurityAuditEvent')
) AS expected(table_name)
JOIN pg_class AS actual
  ON actual.relnamespace = 'public'::regnamespace
 AND actual.relname = expected.table_name
 AND actual.relrowsecurity;
'@
    if ($baselineIndexes -ne '17' -or $baselineForeignKeys -ne '16' -or
        $baselineRlsTables -ne '11') {
        throw 'The restored schema does not contain the expected migration 1-4 indexes, constraints, or row security.'
    }

    $migrationTableAbsent = Invoke-LocalQuery -Database $databaseName -Query `
        "SELECT (to_regclass('public._prisma_migrations') IS NULL)::text;"
    $hasBaselineMigrationHistory = $false
    if ($migrationTableAbsent -eq 'false') {
        $existingMigrationNames = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(string_agg("migration_name", ',' ORDER BY "migration_name"), '')
FROM "_prisma_migrations"
WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL;
'@
        $incompleteMigrationRows = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT count(*) FROM "_prisma_migrations"
WHERE "finished_at" IS NULL OR "rolled_back_at" IS NOT NULL;
'@
        if ($existingMigrationNames -ne (($migrationNames[0..3] | Sort-Object) -join ',') -or
            $incompleteMigrationRows -ne '0') {
            throw 'The restored database contains unexpected or incomplete Prisma migration history.'
        }
        $hasBaselineMigrationHistory = $true
    }
    elseif ($migrationTableAbsent -ne 'true') {
        throw 'The restored database migration history check returned an unexpected result.'
    }

    $backendPrisma = Join-Path $backendDir 'node_modules\.bin\prisma.cmd'
    if (-not $hasBaselineMigrationHistory) {
        # Record the verified restored baseline without re-running its non-idempotent SQL.
        foreach ($baselineMigration in $migrationNames[0..3]) {
            Invoke-CheckedCommand -Executable $backendPrisma `
                -Arguments @('migrate', 'resolve', '--applied', $baselineMigration) `
                -WorkingDirectory $backendDir
        }
    }
    Invoke-CheckedCommand -Executable $backendPrisma `
        -Arguments @('migrate', 'deploy') `
        -WorkingDirectory $backendDir
    $appliedMigrations = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(string_agg("migration_name", ',' ORDER BY "migration_name"), '')
FROM "_prisma_migrations"
WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL;
'@
    if ($appliedMigrations -ne (($migrationNames | Sort-Object) -join ',')) {
        throw 'The local database does not have exactly the expected eight applied migrations.'
    }
    $migrationRecordCount = Invoke-LocalQuery -Database $databaseName -Query `
        'SELECT count(*) FROM "_prisma_migrations";'
    if ($migrationRecordCount -ne '8') {
        throw ("Expected 8 migration records, found {0}." -f $migrationRecordCount)
    }
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[4]
    $tablesJson = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(json_agg(table_name ORDER BY table_name)::text, '[]')
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
  AND table_name IN (
    'User', 'Company', 'Branch', 'Role', 'Permission', 'RolePermission',
    'UserCompanyMembership', 'UserBranchMembership', 'Customer', 'Tag',
    'SecurityAuditEvent', 'OnboardingInvite', 'OnboardingApplication',
    'OnboardingRateLimitWindow'
  );
'@
    $actualTables = @($tablesJson | ConvertFrom-Json | Sort-Object)
    $expectedTables = @(
        'Branch', 'Company', 'Customer', 'OnboardingApplication', 'OnboardingInvite',
        'OnboardingRateLimitWindow', 'Permission', 'Role', 'RolePermission',
        'SecurityAuditEvent', 'Tag', 'User', 'UserBranchMembership',
        'UserCompanyMembership'
    )
    if (($actualTables -join "`n") -ne ($expectedTables -join "`n")) {
        throw 'The local database does not contain exactly the 14 expected application tables.'
    }

    $userColumnsJson = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(json_agg(column_name ORDER BY column_name)::text, '[]')
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'User'
  AND column_name IN ('mustSetPassword', 'activationTokenHash', 'activationExpiresAt', 'authUserId');
'@
    $expectedUserColumns = @('activationExpiresAt', 'activationTokenHash', 'authUserId', 'mustSetPassword')
    $actualUserColumns = @($userColumnsJson | ConvertFrom-Json | Sort-Object)
    if (($actualUserColumns -join "`n") -ne ($expectedUserColumns -join "`n")) {
        throw 'Required User columns are missing.'
    }

    $auditColumnsJson = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(json_agg(column_name ORDER BY column_name)::text, '[]')
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'SecurityAuditEvent'
  AND column_name IN ('targetType', 'targetId', 'details');
'@
    $actualAuditColumns = @($auditColumnsJson | ConvertFrom-Json | Sort-Object)
    $expectedAuditColumns = @('details', 'targetId', 'targetType')
    if (($actualAuditColumns -join "`n") -ne ($expectedAuditColumns -join "`n")) {
        throw 'Required SecurityAuditEvent columns are missing.'
    }
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[5]
    $finalCountsJson = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT json_build_object(
    'User', (SELECT count(*) FROM "User"),
    'Company', (SELECT count(*) FROM "Company"),
    'Branch', (SELECT count(*) FROM "Branch"),
    'Role', (SELECT count(*) FROM "Role"),
    'Permission', (SELECT count(*) FROM "Permission"),
    'RolePermission', (SELECT count(*) FROM "RolePermission"),
    'UserCompanyMembership', (SELECT count(*) FROM "UserCompanyMembership"),
    'UserBranchMembership', (SELECT count(*) FROM "UserBranchMembership"),
    'Customer', (SELECT count(*) FROM "Customer"),
    'Tag', (SELECT count(*) FROM "Tag"),
    'SecurityAuditEvent', (SELECT count(*) FROM "SecurityAuditEvent"),
    'OnboardingInvite', (SELECT count(*) FROM "OnboardingInvite"),
    'OnboardingApplication', (SELECT count(*) FROM "OnboardingApplication"),
    'OnboardingRateLimitWindow', (SELECT count(*) FROM "OnboardingRateLimitWindow")
)::text;
'@
    $finalCounts = $finalCountsJson | ConvertFrom-Json
    $expectedFinalCounts = @{
        User = 1; Company = 1; Branch = 1; Role = 5; Permission = 4
        RolePermission = 11; UserCompanyMembership = 1; UserBranchMembership = 1
        Customer = 0; Tag = 0; SecurityAuditEvent = 1; OnboardingInvite = 0
        OnboardingApplication = 0; OnboardingRateLimitWindow = 0
    }
    $countDifferences = @()
    foreach ($tableName in $expectedFinalCounts.Keys) {
        if ([long]$finalCounts.$tableName -ne [long]$expectedFinalCounts[$tableName]) {
            $countDifferences += '{0}: expected {1}, actual {2}' -f `
                $tableName, $expectedFinalCounts[$tableName], $finalCounts.$tableName
        }
    }
    if ($countDifferences.Count -gt 0) {
        $countDifferences | ForEach-Object { Write-Output $_ }
        throw 'Final local database row counts differ from the expected values.'
    }
    $actualRoles = Invoke-LocalQuery -Database $databaseName -Query `
        'SELECT string_agg("code", '','' ORDER BY "code" COLLATE "C") FROM (SELECT DISTINCT "code" FROM "Role") AS roles;'
    $actualPermissions = Invoke-LocalQuery -Database $databaseName -Query `
        'SELECT string_agg("code", '','' ORDER BY "code" COLLATE "C") FROM "Permission";'
    if ($actualRoles -ne 'ADMIN,EMPLOYEE,MANAGER,OWNER,WATCHMAN' -or
        $actualPermissions -ne 'DELETE,WRITE,customers:read,tags:read') {
        throw 'Final local role or permission codes differ from the expected values.'
    }
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[6]
    $localUrlWithoutCredentials = 'postgresql://postgres@127.0.0.1:5432/jewelos?schema=public'
    Set-EnvironmentEntry -Path $backendEnvPath -Key 'DATABASE_URL' -Value $localUrlWithoutCredentials
    Set-EnvironmentEntry -Path $backendEnvPath -Key 'DIRECT_URL' -Value $localUrlWithoutCredentials
    Set-EnvironmentEntry -Path (Join-Path $frontendDir '.env') `
        -Key 'VITE_API_BASE_URL' -Value 'http://localhost:3000/api/v1'
    Set-EnvironmentEntry -Path (Join-Path $frontendDir '.env.local') `
        -Key 'VITE_API_BASE_URL' -Value 'http://localhost:3000/api/v1'
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[7]
    Invoke-CheckedCommand -Executable $backendPrisma `
        -Arguments @('validate') -WorkingDirectory $backendDir
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[8]
    Invoke-CheckedCommand -Executable $backendPrisma `
        -Arguments @('generate') -WorkingDirectory $backendDir
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[9]
    Invoke-CheckedCommand -Executable (Join-Path $backendDir 'node_modules\.bin\tsc.cmd') `
        -Arguments @('--noEmit') -WorkingDirectory $backendDir
    $stageResults[$currentStage] = 'PASS'

    $npmPath = (Get-Command 'npm.cmd' -ErrorAction Stop).Source
    $currentStage = $stages[10]
    Invoke-CheckedCommand -Executable $npmPath `
        -Arguments @('test') -WorkingDirectory $backendDir
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[11]
    Invoke-CheckedCommand -Executable (Join-Path $backendDir 'node_modules\.bin\tsx.cmd') `
        -Arguments @('--test', 'src/app.test.ts') -WorkingDirectory $backendDir
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[12]
    Invoke-CheckedCommand -Executable $npmPath `
        -Arguments @('test') -WorkingDirectory $frontendDir
    $stageResults[$currentStage] = 'PASS'

    $currentStage = $stages[13]
    Invoke-CheckedCommand -Executable $npmPath `
        -Arguments @('run', 'build') -WorkingDirectory $frontendDir
    $stageResults[$currentStage] = 'PASS'
}
catch {
    $failureDiagnostic = Get-SafeDiagnostic -Value $_.Exception.Message
    if ($safetyStop) {
        $stageResults[$currentStage] = 'STOPPED'
    }
    else {
        $stageResults[$currentStage] = 'FAIL'
    }
}
finally {
    if ($filteredTocPath -and
        [System.IO.Path]::GetDirectoryName($filteredTocPath) -eq [System.IO.Path]::GetFullPath($env:TEMP) -and
        [System.IO.Path]::GetFileName($filteredTocPath) -like 'jewelos-local-restore-*.list' -and
        (Test-Path -LiteralPath $filteredTocPath -PathType Leaf)) {
        Remove-Item -LiteralPath $filteredTocPath -Force
    }
    if ($savedEnvironment.ContainsKey('PGPASSWORD')) {
        [Environment]::SetEnvironmentVariable('PGPASSWORD', $savedEnvironment['PGPASSWORD'], 'Process')
    }
    if ($savedEnvironment.ContainsKey('DATABASE_URL')) {
        [Environment]::SetEnvironmentVariable('DATABASE_URL', $savedEnvironment['DATABASE_URL'], 'Process')
    }
    if ($savedEnvironment.ContainsKey('DIRECT_URL')) {
        [Environment]::SetEnvironmentVariable('DIRECT_URL', $savedEnvironment['DIRECT_URL'], 'Process')
    }
    $savedEnvironment.Clear()
    if ($null -ne $securePassword) {
        $securePassword.Dispose()
    }
    foreach ($name in @('plainPassword', 'encodedPassword', 'localDatabaseUrl', 'passwordPointer')) {
        Remove-Variable -Name $name -ErrorAction SilentlyContinue
    }

    if ($failureDiagnostic) {
        Write-Output ("ROOT CAUSE: {0}" -f $failureDiagnostic)
    }
    foreach ($stage in $stages) {
        '{0}: {1}' -f $stage, $stageResults[$stage]
    }
}

if (@($stageResults.Values | Where-Object { $_ -notin @('PASS') }).Count -gt 0) {
    exit 1
}
