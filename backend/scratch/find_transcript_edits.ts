import fs from 'fs'

const transcript = fs.readFileSync('C:/Users/acer/.gemini/antigravity/brain/bbb027fe-2a7c-494c-af95-e506fdef969c/.system_generated/logs/transcript.jsonl', 'utf8')
const lines = transcript.split('\n')
for (const line of lines) {
  if (!line.trim()) continue
  try {
    const step = JSON.parse(line)
    const str = JSON.stringify(step)
    if (str.includes('getAuthorizedBranches') || str.includes('isOrganizationAdmin')) {
      console.log(`Step ${step.step_index} (${step.type}): ${str.slice(0, 150)}...`)
    }
  } catch {}
}

