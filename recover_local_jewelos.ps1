[CmdletBinding()]
param(
    [switch]$InspectOnly
)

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
$failureStage = 'Preflight'
$failureMessage = $null
$securePassword = $null
$plainPassword = $null
$encodedPassword = $null
$databaseUrl = $null
$tempToc = $null
$savedEnvironment = @{}

function Write-SafeOutput {
    param([Parameter(Mandatory = $true)][object]$Value)

    $text = [string]$Value
    foreach ($secret in @($script:plainPassword, $script:encodedPassword, $script:databaseUrl)) {
        if (-not [string]::IsNullOrEmpty($secret)) {
            $text = $text.Replace($secret, '[REDACTED]')
        }
    }
    $text = [regex]::Replace($text, '(?i)(postgres(?:ql)?://)[^\s''"<>]+', '$1[REDACTED]')
    Write-Output $text
}

function Invoke-NativeChecked {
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
            foreach ($line in $output) {
                Write-SafeOutput -Value ("  {0}" -f $line)
            }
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
        foreach ($line in $output) {
            Write-SafeOutput -Value ("  {0}" -f $line)
        }
        throw ("Local PostgreSQL query failed with exit code {0}." -f $exitCode)
    }
    return (($output -join "`n").Trim())
}

function Invoke-ReadOnlyLocalQuery {
    param(
        [Parameter(Mandatory = $true)][string]$Database,
        [Parameter(Mandatory = $true)][string]$Query
    )

    $readOnlyQuery = @"
BEGIN TRANSACTION READ ONLY;
$Query
COMMIT;
"@
    return Invoke-LocalQuery -Database $Database -Query $readOnlyQuery
}

function Invoke-InspectionOnly {
    $script:failureStage = 'Read-only database inspection'
    $connection = Invoke-ReadOnlyLocalQuery -Database $script:databaseName -Query @'
SELECT current_database(), current_setting('server_version');
'@
    $connectionParts = $connection -split '\|', 2
    if ($connectionParts.Count -ne 2 -or $connectionParts[0] -ne $script:databaseName) {
        throw 'Connected database did not match the requested local database.'
    }

    Write-Output ("PostgreSQL version: {0}" -f $connectionParts[1])
    Write-Output ("Database: {0}" -f $connectionParts[0])

    $schemas = Invoke-ReadOnlyLocalQuery -Database $script:databaseName -Query @'
SELECT schema_name
FROM information_schema.schemata
WHERE schema_name NOT IN ('pg_catalog', 'information_schema')
  AND schema_name NOT LIKE 'pg_toast%'
  AND schema_name NOT LIKE 'pg_temp_%'
ORDER BY schema_name;
'@
    Write-Output 'Schemas:'
    if ($schemas) {
        foreach ($schema in ($schemas -split "`n")) {
            Write-Output ("  {0}" -f $schema)
        }
    }
    else {
        Write-Output '  (none)'
    }

    $applicationTables = @(
        'User', 'Company', 'Branch', 'Customer', 'Role', 'Permission',
        'RolePermission', 'UserCompanyMembership', 'UserBranchMembership',
        'SecurityAuditEvent', 'Tag', '_prisma_migrations'
    )
    $onboardingTables = @(
        'OnboardingInvite', 'OnboardingApplication', 'OnboardingRateLimitWindow'
    )
    $existingTablesJson = Invoke-ReadOnlyLocalQuery -Database $script:databaseName -Query @'
SELECT COALESCE(json_agg(table_name ORDER BY table_name)::text, '[]')
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE';
'@
    $existingTables = @($existingTablesJson | ConvertFrom-Json)
    Write-Output 'Application tables and row counts:'
    foreach ($table in $applicationTables) {
        if ($table -notin $existingTables) {
            Write-Output ("  {0}: MISSING" -f $table)
            continue
        }

        $quotedTable = '"' + $table.Replace('"', '""') + '"'
        $count = Invoke-ReadOnlyLocalQuery -Database $script:databaseName `
            -Query ("SELECT count(*) FROM public.{0};" -f $quotedTable)
        Write-Output ("  {0}: {1}" -f $table, $count)
    }

    Write-Output 'Onboarding table existence:'
    foreach ($table in $onboardingTables) {
        $existenceQuery = 'SELECT to_regclass(''public."' + $table + '"'') IS NOT NULL;'
        $exists = Invoke-ReadOnlyLocalQuery -Database $script:databaseName `
            -Query $existenceQuery
        Write-Output ("  {0}: {1}" -f $table, $exists)
    }

    Write-Output 'Applied Prisma migrations:'
    if ('_prisma_migrations' -notin $existingTables) {
        Write-Output '  _prisma_migrations: MISSING'
        return
    }
    $migrations = Invoke-ReadOnlyLocalQuery -Database $script:databaseName -Query @'
SELECT migration_name || '|' || COALESCE(finished_at::text, 'NULL')
FROM public."_prisma_migrations"
ORDER BY started_at;
'@
    if ($migrations) {
        foreach ($migration in ($migrations -split "`n")) {
            $parts = $migration -split '\|', 2
            Write-Output ("  migration_name: {0}; finished_at: {1}" -f $parts[0], $parts[1])
        }
    }
    else {
        Write-Output '  (none)'
    }
}

function Set-EnvironmentEntry {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Key,
        [Parameter(Mandatory = $true)][string]$Value
    )

    $lines = [IO.File]::ReadAllLines($Path)
    $pattern = '^\s*' + [regex]::Escape($Key) + '\s*='
    $matches = @($lines | Where-Object { $_ -match $pattern })
    if ($matches.Count -ne 1) {
        throw ("{0} must contain exactly one {1} setting." -f $Path, $Key)
    }
    $updated = @(
        foreach ($line in $lines) {
            if ($line -match $pattern) { '{0}="{1}"' -f $Key, $Value }
            else { $line }
        }
    )
    [IO.File]::WriteAllLines($Path, [string[]]$updated, (New-Object Text.UTF8Encoding -ArgumentList $false))
}

try {
    if ([Console]::IsInputRedirected) {
        throw 'Interactive input is required. Start this script from a PowerShell console.'
    }
    $requiredPaths = @(
        (Join-Path $postgresBin 'psql.exe'),
        (Join-Path $postgresBin 'pg_isready.exe')
    )
    if (-not $InspectOnly) {
        $requiredPaths += @(
            (Join-Path $postgresBin 'createdb.exe'),
            (Join-Path $postgresBin 'dropdb.exe'),
            (Join-Path $postgresBin 'pg_restore.exe'),
            (Join-Path $backendDir 'package.json'),
            (Join-Path $backendDir 'prisma\schema.prisma'),
            (Join-Path $backendDir 'node_modules\.bin\prisma.cmd'),
            (Join-Path $backendDir 'node_modules\.bin\tsc.cmd'),
            (Join-Path $frontendDir 'package.json'),
            (Join-Path $backendDir '.env'),
            (Join-Path $frontendDir '.env'),
            (Join-Path $frontendDir '.env.local'),
            $dumpFile
        )
    }
    foreach ($path in $requiredPaths) {
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
            throw ("Required file is missing: {0}" -f $path)
        }
    }
    $service = Get-Service -Name 'postgresql-x64-17' -ErrorAction SilentlyContinue
    if ($null -eq $service -or $service.Status -ne 'Running') {
        throw 'PostgreSQL 17 service is not running.'
    }
    $psqlPath = Join-Path $postgresBin 'psql.exe'
    $restorePath = Join-Path $postgresBin 'pg_restore.exe'
    $createdbPath = Join-Path $postgresBin 'createdb.exe'
    $dropdbPath = Join-Path $postgresBin 'dropdb.exe'
    $psqlVersion = & $psqlPath --version 2>$null
    if ($LASTEXITCODE -ne 0 -or $psqlVersion -notmatch 'PostgreSQL\) 17\.') {
        throw 'PostgreSQL client version is not 17.'
    }
    $readyOutput = @(& (Join-Path $postgresBin 'pg_isready.exe') --host=$hostName --port=$port --timeout=3 2>&1)
    if ($LASTEXITCODE -ne 0) {
        foreach ($line in $readyOutput) { Write-SafeOutput -Value $line }
        throw 'Local PostgreSQL is not accepting connections.'
    }

    if (-not $InspectOnly) {
        $archiveToc = @(& $restorePath --list $dumpFile 2>&1)
        if ($LASTEXITCODE -ne 0 -or $archiveToc.Count -eq 0) {
            foreach ($line in $archiveToc) { Write-SafeOutput -Value $line }
            throw 'Backup archive TOC inspection failed.'
        }
        $initialBackupHash = (Get-FileHash -LiteralPath $dumpFile -Algorithm SHA256).Hash
        $tempToc = Join-Path $env:TEMP ('jewelos-recovery-{0}.list' -f [guid]::NewGuid().ToString('N'))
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
    if (-not $InspectOnly) {
        $encodedPassword = [Uri]::EscapeDataString($plainPassword)
        $databaseUrl = 'postgresql://postgres:{0}@127.0.0.1:5432/jewelos?schema=public' -f $encodedPassword
        $env:DATABASE_URL = $databaseUrl
        $env:DIRECT_URL = $databaseUrl
    }

    if ($InspectOnly) {
        Invoke-InspectionOnly
        Write-Output 'Database changes: NONE (read-only inspection mode)'
        Write-Output 'Migrations executed: NO'
        Write-Output 'Backup restore executed: NO'
        Write-Output 'Database recreated: NO'
    }
    else {
    $failureStage = 'Existing database inspection'
    $exists = Invoke-LocalQuery -Database 'postgres' -Query @'
SELECT current_user,
       current_setting('server_version_num')::integer / 10000,
       EXISTS (SELECT 1 FROM pg_database WHERE datname = 'jewelos');
'@
    $connectionInfo = $exists -split '\|'
    if ($connectionInfo.Count -ne 3 -or $connectionInfo[0] -ne 'postgres' -or $connectionInfo[1] -ne '17') {
        throw 'Connected server or role does not match local PostgreSQL 17/postgres.'
    }
    if ($connectionInfo[2] -ne 't') {
        throw 'Database jewelos does not exist; this recovery script only handles the partially created database.'
    }

    $schemas = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(string_agg(nspname, ',' ORDER BY nspname), '')
FROM pg_namespace
WHERE nspname NOT IN ('pg_catalog', 'information_schema')
  AND nspname NOT LIKE 'pg_toast%'
  AND nspname NOT LIKE 'pg_temp_%';
'@
    $relations = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(string_agg(n.nspname::text || '.' || c.relname::text || ':' || c.relkind::text, ',' ORDER BY n.nspname::text, c.relname::text), '')
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
  AND n.nspname NOT LIKE 'pg_toast%'
  AND n.nspname NOT LIKE 'pg_temp_%'
  AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
  AND NOT EXISTS (
      SELECT 1
      FROM pg_depend d
      WHERE d.classid = 'pg_class'::regclass
        AND d.objid = c.oid
        AND d.refclassid = 'pg_extension'::regclass
        AND d.deptype = 'e'
  );
'@
    $extensionList = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(string_agg(extname, ',' ORDER BY extname), '')
FROM pg_extension;
'@
    $customRoutineCount = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT count(*)
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
  AND n.nspname NOT LIKE 'pg_toast%'
  AND NOT EXISTS (
      SELECT 1 FROM pg_depend d
      WHERE d.classid = 'pg_proc'::regclass
        AND d.objid = p.oid
        AND d.refclassid = 'pg_extension'::regclass
        AND d.deptype = 'e'
  );
'@
    $eventTriggerCount = Invoke-LocalQuery -Database $databaseName -Query `
        'SELECT count(*) FROM pg_event_trigger;'
    $knownPlatformSchemas = @(
        'auth', 'extensions', 'graphql', 'graphql_public',
        'pgbouncer', 'public', 'realtime', 'storage', 'vault'
    )
    $unexpectedSchemas = @($schemas -split ',' | Where-Object {
        $_ -and $_ -notin $knownPlatformSchemas
    })
    $unexpectedRelations = @($relations -split ',' | Where-Object { $_ })
    $allowedExtensions = @('plpgsql', 'pg_stat_statements', 'pgcrypto', 'uuid-ossp')
    $unexpectedExtensions = @($extensionList -split ',' | Where-Object { $_ -and $_ -notin $allowedExtensions })
    Write-Output ("Existing database: jewelos; non-system schemas: {0}" -f $(if ($schemas) { $schemas } else { '(none)' }))
    Write-Output ("User relations: {0}" -f $(if ($unexpectedRelations.Count) { $unexpectedRelations -join ', ' } else { '(none)' }))
    Write-Output ("Non-extension user routines: {0}; event triggers: {1}" -f $customRoutineCount, $eventTriggerCount)
    Write-Output ("Installed extensions: {0}" -f $(if ($extensionList) { $extensionList } else { '(none)' }))

    $hasPublicSchema = @($schemas -split ',' | Where-Object { $_ -eq 'public' }).Count -eq 1
    $safeEmpty = ($unexpectedSchemas.Count -eq 0 -and
        $hasPublicSchema -and
        $unexpectedRelations.Count -eq 0 -and
        $unexpectedExtensions.Count -eq 0 -and
        $customRoutineCount -eq '0' -and
        $eventTriggerCount -eq '0')
    if (-not $safeEmpty) {
        throw 'Existing database contains non-empty or unexpected schema objects; stopped without deleting or modifying it.'
    }
    Write-Output 'Existing database classification: EMPTY FAILED-SETUP DATABASE (no user relations or unexpected schemas/extensions).'
    $confirmation = Read-Host 'To remove and recreate only this verified empty local database, type RECREATE JEWELOS'
    if ($confirmation -cne 'RECREATE JEWELOS') {
        throw 'Recreation was not explicitly confirmed; database was not modified.'
    }

    $failureStage = 'Recreate confirmed empty database'
    Invoke-NativeChecked -Executable $dropdbPath `
        -Arguments @('--host=127.0.0.1', '--port=5432', '--username=postgres', '--no-password', '--if-exists', 'jewelos') `
        -WorkingDirectory 'D:\JEWELOS'
    Invoke-NativeChecked -Executable $createdbPath `
        -Arguments @('--host=127.0.0.1', '--port=5432', '--username=postgres', '--no-password', 'jewelos') `
        -WorkingDirectory 'D:\JEWELOS'

    $failureStage = 'Filtered backup restore'
    $platformSchemaPattern = '\b(?:SCHEMA|TABLE DATA|TABLE|SEQUENCE OWNED BY|SEQUENCE SET|SEQUENCE|FUNCTION|PROCEDURE|TYPE|DOMAIN|VIEW|MATERIALIZED VIEW|INDEX|CONSTRAINT|FK CONSTRAINT|TRIGGER|POLICY|ACL|COMMENT|DEFAULT|CHECK CONSTRAINT|ROW SECURITY|SECURITY LABEL)\s+(?:-\s+)?(?:auth|storage|realtime|vault|graphql|graphql_public|pgbouncer)\b|\bCOMMENT\s+-\s+(?:TABLE|SEQUENCE|FUNCTION|PROCEDURE|TYPE|DOMAIN|VIEW|MATERIALIZED VIEW|INDEX|CONSTRAINT|TRIGGER|POLICY)\s+(?:auth|storage|realtime|vault|graphql|graphql_public|pgbouncer)\b'
    $helperNames = @('grant_pg_cron_access', 'grant_pg_graphql_access', 'grant_pg_net_access', 'pgrst_ddl_watch', 'pgrst_drop_watch', 'set_graphql_placeholder')
    $filteredToc = [Collections.Generic.List[string]]::new()
    $excludedCategories = [ordered]@{}
    foreach ($line in $archiveToc) {
        $category = $null
        if ($line -match '^\s*\d+;') {
            if ($line -match '\bEXTENSION - supabase_vault\b|\bCOMMENT - EXTENSION supabase_vault\b') {
                $category = 'supabase_vault extension metadata'
            }
            elseif ($line -match $platformSchemaPattern) {
                $category = 'Supabase platform schemas and objects'
            }
            elseif ($line -match '\bPUBLICATION - supabase_realtime\b') {
                $category = 'Supabase realtime publication'
            }
            elseif ($line -match '\bEVENT TRIGGER - (?:ensure_rls|issue_graphql_placeholder|issue_pg_cron_access|issue_pg_graphql_access|issue_pg_net_access|pgrst_ddl_watch|pgrst_drop_watch)\b') {
                $category = 'Supabase platform event triggers'
            }
            elseif ($line -match '\bFUNCTION public rls_auto_enable\(') {
                $category = 'Supabase platform RLS bootstrap function'
            }
            else {
                foreach ($helper in $helperNames) {
                    $name = [regex]::Escape($helper)
                    if ($line -match ('\b(?:FUNCTION extensions|extensions FUNCTION) ' + $name + '\(')) {
                        $category = 'Supabase platform extension helpers'
                        break
                    }
                }
            }
        }
        if ($category) {
            $filteredToc.Add(';' + $line)
            if (-not $excludedCategories.Contains($category)) { $excludedCategories[$category] = 0 }
            $excludedCategories[$category]++
        }
        else {
            $filteredToc.Add($line)
        }
    }
    if ($excludedCategories.Count -eq 0) {
        throw 'No known Supabase-only archive entries matched; refusing unfiltered restore.'
    }
    foreach ($requiredTable in @('User', 'Company', 'Branch', 'Role', 'Permission', 'RolePermission', 'UserCompanyMembership', 'UserBranchMembership', 'Customer', 'Tag', 'SecurityAuditEvent', '_prisma_migrations')) {
        $escaped = [regex]::Escape($requiredTable)
        if (-not ($filteredToc | Where-Object { $_ -match ('^\s*\d+;.*\bTABLE public ' + $escaped + '\b') }) -or
            -not ($filteredToc | Where-Object { $_ -match ('^\s*\d+;.*\bTABLE DATA public ' + $escaped + '\b') })) {
            throw ("Filtered restore would omit required table/data: {0}." -f $requiredTable)
        }
    }
    [IO.File]::WriteAllLines($tempToc, [string[]]$filteredToc, (New-Object Text.UTF8Encoding -ArgumentList $false))
    $afterTocHash = (Get-FileHash -LiteralPath $dumpFile -Algorithm SHA256).Hash
    if ($afterTocHash -ne $initialBackupHash) { throw 'Original backup hash changed before restore; stopped.' }
    Write-Output 'Supabase-specific TOC categories excluded:'
    foreach ($category in $excludedCategories.Keys) {
        Write-Output ("  {0}: {1}" -f $category, $excludedCategories[$category])
    }
    Invoke-NativeChecked -Executable $restorePath `
        -Arguments @('--exit-on-error', '--no-owner', '--no-privileges', '--host=127.0.0.1', '--port=5432', '--username=postgres', '--dbname=jewelos', '--no-password', "--use-list=$tempToc", $dumpFile) `
        -WorkingDirectory 'D:\JEWELOS'
    if ((Get-FileHash -LiteralPath $dumpFile -Algorithm SHA256).Hash -ne $initialBackupHash) {
        throw 'Original backup changed during restore.'
    }

    $failureStage = 'Restored baseline verification'
    $baselineJson = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT json_build_object(
 'User',(SELECT count(*) FROM "User"),
 'Company',(SELECT count(*) FROM "Company"),
 'Branch',(SELECT count(*) FROM "Branch"),
 'Role',(SELECT count(*) FROM "Role"),
 'Permission',(SELECT count(*) FROM "Permission"),
 'RolePermission',(SELECT count(*) FROM "RolePermission"),
 'UserCompanyMembership',(SELECT count(*) FROM "UserCompanyMembership"),
 'UserBranchMembership',(SELECT count(*) FROM "UserBranchMembership"),
 'Customer',(SELECT count(*) FROM "Customer"),
 'Tag',(SELECT count(*) FROM "Tag"),
 'SecurityAuditEvent',(SELECT count(*) FROM "SecurityAuditEvent")
)::text;
'@
    $baseline = $baselineJson | ConvertFrom-Json
    $expectedBaseline = @{ User=1; Company=1; Branch=1; Role=1; Permission=2; RolePermission=2; UserCompanyMembership=1; UserBranchMembership=1; Customer=0; Tag=0; SecurityAuditEvent=1 }
    foreach ($table in $expectedBaseline.Keys) {
        if ([long]$baseline.$table -ne [long]$expectedBaseline[$table]) {
            throw ("Baseline count mismatch for {0}: expected {1}, actual {2}." -f $table, $expectedBaseline[$table], $baseline.$table)
        }
    }
    $baselineMigrationNames = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(string_agg("migration_name", ',' ORDER BY "migration_name"), '')
FROM "_prisma_migrations"
WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL;
'@
    if ($baselineMigrationNames -ne (($migrationNames[0..3] | Sort-Object) -join ',')) {
        throw 'Restored backup does not contain exactly the four expected completed baseline migrations.'
    }
    Write-Output 'Restore and baseline verification: PASS'

    $failureStage = 'Migrations 5-8'
    Invoke-NativeChecked -Executable (Join-Path $backendDir 'node_modules\.bin\prisma.cmd') `
        -Arguments @('migrate', 'deploy') -WorkingDirectory $backendDir
    $allMigrationNames = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(string_agg("migration_name", ',' ORDER BY "migration_name"), '')
FROM "_prisma_migrations"
WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL;
'@
    $migrationCount = Invoke-LocalQuery -Database $databaseName -Query 'SELECT count(*) FROM "_prisma_migrations";'
    if ($allMigrationNames -ne (($migrationNames | Sort-Object) -join ',') -or $migrationCount -ne '8') {
        throw 'Final Prisma migration history is not exactly the expected eight migrations.'
    }
    Write-Output 'Migrations 1-8 verification: PASS'

    $failureStage = 'Final schema and data verification'
    $actualTablesJson = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT COALESCE(json_agg(table_name ORDER BY table_name)::text, '[]')
FROM information_schema.tables
WHERE table_schema='public' AND table_type='BASE TABLE'
AND table_name IN ('User','Company','Branch','Role','Permission','RolePermission','UserCompanyMembership','UserBranchMembership','Customer','Tag','SecurityAuditEvent','OnboardingInvite','OnboardingApplication','OnboardingRateLimitWindow');
'@
    $actualTables = @($actualTablesJson | ConvertFrom-Json | Sort-Object)
    $expectedTables = @('Branch','Company','Customer','OnboardingApplication','OnboardingInvite','OnboardingRateLimitWindow','Permission','Role','RolePermission','SecurityAuditEvent','Tag','User','UserBranchMembership','UserCompanyMembership')
    if (($actualTables -join "`n") -ne ($expectedTables -join "`n")) { throw 'Final database is missing one or more of the 14 application tables.' }
    $userColumnCount = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT count(*) FROM information_schema.columns
WHERE table_schema='public' AND table_name='User'
AND column_name IN ('mustSetPassword','activationTokenHash','activationExpiresAt','authUserId');
'@
    $auditColumnCount = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT count(*) FROM information_schema.columns
WHERE table_schema='public' AND table_name='SecurityAuditEvent'
AND column_name IN ('targetType','targetId','details');
'@
    if ($userColumnCount -ne '4' -or $auditColumnCount -ne '3') {
        throw 'Required User or SecurityAuditEvent columns are missing.'
    }
    $countsJson = Invoke-LocalQuery -Database $databaseName -Query @'
SELECT json_build_object(
 'User',(SELECT count(*) FROM "User"),
 'Company',(SELECT count(*) FROM "Company"),
 'Branch',(SELECT count(*) FROM "Branch"),
 'Role',(SELECT count(*) FROM "Role"),
 'Permission',(SELECT count(*) FROM "Permission"),
 'RolePermission',(SELECT count(*) FROM "RolePermission"),
 'UserCompanyMembership',(SELECT count(*) FROM "UserCompanyMembership"),
 'UserBranchMembership',(SELECT count(*) FROM "UserBranchMembership"),
 'Customer',(SELECT count(*) FROM "Customer"),
 'Tag',(SELECT count(*) FROM "Tag"),
 'SecurityAuditEvent',(SELECT count(*) FROM "SecurityAuditEvent"),
 'OnboardingInvite',(SELECT count(*) FROM "OnboardingInvite"),
 'OnboardingApplication',(SELECT count(*) FROM "OnboardingApplication"),
 'OnboardingRateLimitWindow',(SELECT count(*) FROM "OnboardingRateLimitWindow")
)::text;
'@
    $counts = $countsJson | ConvertFrom-Json
    $expectedCounts = @{ User=1; Company=1; Branch=1; Role=5; Permission=4; RolePermission=11; UserCompanyMembership=1; UserBranchMembership=1; Customer=0; Tag=0; SecurityAuditEvent=1; OnboardingInvite=0; OnboardingApplication=0; OnboardingRateLimitWindow=0 }
    foreach ($table in $expectedCounts.Keys) {
        if ([long]$counts.$table -ne [long]$expectedCounts[$table]) {
            throw ("Final count mismatch for {0}: expected {1}, actual {2}." -f $table, $expectedCounts[$table], $counts.$table)
        }
    }
    Write-Output '14 application tables and final data counts: PASS'

    $localUrlWithoutCredentials = 'postgresql://postgres@127.0.0.1:5432/jewelos?schema=public'
    Set-EnvironmentEntry -Path (Join-Path $backendDir '.env') -Key 'DATABASE_URL' -Value $localUrlWithoutCredentials
    Set-EnvironmentEntry -Path (Join-Path $backendDir '.env') -Key 'DIRECT_URL' -Value $localUrlWithoutCredentials
    Set-EnvironmentEntry -Path (Join-Path $frontendDir '.env') -Key 'VITE_API_BASE_URL' -Value 'http://localhost:3000/api/v1'
    Set-EnvironmentEntry -Path (Join-Path $frontendDir '.env.local') -Key 'VITE_API_BASE_URL' -Value 'http://localhost:3000/api/v1'

    $failureStage = 'Prisma validate'
    Invoke-NativeChecked -Executable (Join-Path $backendDir 'node_modules\.bin\prisma.cmd') -Arguments @('validate') -WorkingDirectory $backendDir
    Write-Output 'Prisma validate: PASS'
    $failureStage = 'Prisma generate'
    Invoke-NativeChecked -Executable (Join-Path $backendDir 'node_modules\.bin\prisma.cmd') -Arguments @('generate') -WorkingDirectory $backendDir
    Write-Output 'Prisma generate: PASS'
    $failureStage = 'TypeScript check'
    Invoke-NativeChecked -Executable (Join-Path $backendDir 'node_modules\.bin\tsc.cmd') -Arguments @('--noEmit') -WorkingDirectory $backendDir
    Write-Output 'TypeScript check: PASS'
    $npm = (Get-Command 'npm.cmd' -ErrorAction Stop).Source
    $failureStage = 'Node unit tests'
    Invoke-NativeChecked -Executable $npm -Arguments @('test') -WorkingDirectory $backendDir
    Write-Output 'Node unit tests: PASS'
    $failureStage = 'Node integration tests'
    Invoke-NativeChecked -Executable (Join-Path $backendDir 'node_modules\.bin\tsx.cmd') -Arguments @('--test','src/app.test.ts') -WorkingDirectory $backendDir
    Write-Output 'Node integration tests: PASS'
    $failureStage = 'Frontend tests'
    Invoke-NativeChecked -Executable $npm -Arguments @('test') -WorkingDirectory $frontendDir
    Write-Output 'Frontend tests: PASS'
    $failureStage = 'Frontend build'
    Invoke-NativeChecked -Executable $npm -Arguments @('run','build') -WorkingDirectory $frontendDir
    Write-Output 'Frontend build: PASS'
    if ((Get-FileHash -LiteralPath $dumpFile -Algorithm SHA256).Hash -ne $initialBackupHash) {
        throw 'Original backup hash changed during the workflow.'
    }
    }
}
catch {
    $failureMessage = [string]$_.Exception.Message
}
finally {
    if ($tempToc -and (Test-Path -LiteralPath $tempToc -PathType Leaf)) {
        Remove-Item -LiteralPath $tempToc -Force
    }
    foreach ($name in @('PGPASSWORD', 'DATABASE_URL', 'DIRECT_URL')) {
        if ($savedEnvironment.ContainsKey($name)) {
            [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process')
        }
    }
    $savedEnvironment.Clear()
    if ($null -ne $securePassword) { $securePassword.Dispose() }
    foreach ($name in @('plainPassword', 'encodedPassword', 'databaseUrl', 'passwordPointer')) {
        Remove-Variable -Name $name -ErrorAction SilentlyContinue
    }
    if ($failureMessage) {
        Write-SafeOutput -Value ("ROOT CAUSE ({0}): {1}" -f $failureStage, $failureMessage)
    }
    Write-Output 'Supabase production: UNTOUCHED'
    Write-Output 'Original backup: PRESERVED'
    Write-Output ("Spring backend: {0}" -f $(if (Test-Path -LiteralPath 'D:\JEWELOS\spring-backend') { 'PRESERVED' } else { 'MISSING' }))
}

if ($failureMessage) { exit 1 }
