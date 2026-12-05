const { execSync } = require('child_process');

try {
  const stdout = execSync('powershell -NoProfile -Command "Get-Process | ForEach-Object { try { if ($_.Modules.FileName -like \'*query_engine*\') { Write-Output \\"$($_.Id) $($_.ProcessName)\\" } } catch {} }"', { encoding: 'utf8' });
  console.log('Processes with query_engine loaded:');
  console.log(stdout.trim());
  const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    const [pid, name] = line.trim().split(/\s+/);
    if (pid && pid != process.pid) {
      console.log(`Killing ${name} (${pid})...`);
      try {
        execSync(`taskkill /F /PID ${pid}`);
      } catch (err) {
        console.error(`Failed to kill ${pid}:`, err.message);
      }
    }
  }
} catch (e) {
  console.error(e.message);
}
