const fs = require('fs');
const readline = require('readline');
const stream = fs.createReadStream('C:/Users/acer/.gemini/antigravity/brain/bbb027fe-2a7c-494c-af95-e506fdef969c/.system_generated/logs/transcript_full.jsonl');
const rl = readline.createInterface({ input: stream });

rl.on('line', (line) => {
  if (line.includes('"step_index":28148')) {
    const obj = JSON.parse(line);
    fs.writeFileSync('scratch/full_user_request.txt', obj.content);
    console.log('Saved to scratch/full_user_request.txt, length:', obj.content.length);
    process.exit(0);
  }
});

