import fs from 'fs'
import path from 'path'

function search(dir: string, term: string) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name)
    if (item.isDirectory() && item.name !== 'node_modules' && item.name !== '.git' && item.name !== 'dist') {
      search(full, term)
    } else if (item.isFile() && (item.name.endsWith('.ts') || item.name.endsWith('.tsx'))) {
      const content = fs.readFileSync(full, 'utf8')
      if (content.includes(term)) {
        console.log(`${full}: matches ${term}`)
      }
    }
  }
}

search('frontend/src', 'role ===')
search('frontend/src', 'user?.role')
search('frontend/src', 'user.role')

