$currentPid = $PID
Get-Process -Name node -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.Id -ne $currentPid) {
        Write-Host "Killing node process $($_.Id)"
        Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    }
}
Start-Sleep -Seconds 1
& npx --prefix backend prisma generate --schema backend/prisma/schema.prisma
