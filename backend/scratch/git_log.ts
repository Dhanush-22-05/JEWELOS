import { execSync } from 'child_process'

try {
  const log = execSync('git log -n 5 --oneline backend/src/branches/branches.controller.ts', { encoding: 'utf8' })
  console.log('Git log:\n', log)
} catch (e: any) {
  console.log('Error:', e.message)
}

