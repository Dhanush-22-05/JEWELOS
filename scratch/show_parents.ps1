$nodes = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' }
foreach ($n in $nodes) {
    Write-Output "PID: $($n.ProcessId) Parent: $($n.ParentProcessId) CMD: $($n.CommandLine)"
}
