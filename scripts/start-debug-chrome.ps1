$chromeBin = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$profileDir = "C:\Users\acer\.chrome-dev-profile"
if (!(Test-Path $profileDir)) {
    New-Item -ItemType Directory -Path $profileDir -Force | Out-Null
}
Start-Process -FilePath $chromeBin -ArgumentList "--remote-debugging-port=9222 --user-data-dir=`"$profileDir`" --no-first-run --no-default-browser-check http://localhost:5174/crm-offers"
Start-Sleep -Seconds 4
$activePortSource = "$profileDir\DevToolsActivePort"
$activePortDest = "C:\Users\acer\AppData\Local\Google\Chrome\User Data\DevToolsActivePort"
if (Test-Path $activePortSource) {
    Write-Host "DevToolsActivePort generated successfully:"
    Get-Content $activePortSource
    Copy-Item -Path $activePortSource -Destination $activePortDest -Force
    Write-Host "Copied DevToolsActivePort to $activePortDest"
} else {
    Write-Host "DevToolsActivePort not generated yet"
}
