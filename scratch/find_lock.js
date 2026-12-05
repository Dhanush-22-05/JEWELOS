const { execSync } = require('child_process');
const fs = require('fs');

try {
  const stdout = execSync('powershell -NoProfile -Command "Get-Process node | Select-Object -ExpandProperty Id"', { encoding: 'utf8' });
  const pids = stdout.trim().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  console.log('Running node PIDs:', pids);
  for (const pid of pids) {
    if (pid == process.pid) continue;
    try {
      const out = execSync(`powershell -NoProfile -Command "(Get-Process -Id ${pid}).Modules | Where-Object { $_.FileName -like '*query_engine*' } | Select-Object -ExpandProperty FileName"`, { encoding: 'utf8' });
      if (out.trim()) {
        console.log(`Process ${pid} has query_engine open! Killing it...`);
        execSync(`taskkill /F /PID ${pid}`);
      }
    } catch (e) {
      // ignore
    }
  }
} catch (e) {
  console.error(e.message);
}
