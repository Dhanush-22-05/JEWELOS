const { execSync } = require('child_process');
try {
  const out = execSync('wmic process where "name=\'node.exe\'" get ProcessId,ParentProcessId,CommandLine /format:csv', { encoding: 'utf8' });
  console.log(out);
} catch (e) {
  console.error(e.message);
}
