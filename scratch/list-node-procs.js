const { execSync } = require('child_process')
try {
  const out = execSync('powershell "Get-CimInstance Win32_Process -Filter \\"name = \'node.exe\'\\" | Select-Object ProcessId, CommandLine | Format-List"', { encoding: 'utf8' })
  console.log(out)
} catch (e) {
  console.error(e)
}

