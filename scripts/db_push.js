const { execSync } = require('child_process')
const path = require('path')

const prismaBin = path.resolve(__dirname, '../backend/node_modules/prisma/build/index.js')
const schemaPath = path.resolve(__dirname, '../backend/prisma/schema.prisma')

const env = {
  ...process.env,
  DATABASE_URL: 'postgresql://postgres@127.0.0.1:5432/jewelos?schema=public',
  DIRECT_URL: 'postgresql://postgres@127.0.0.1:5432/jewelos?schema=public',
}

console.log('Running prisma db push...')
execSync(`node "${prismaBin}" db push --accept-data-loss --schema="${schemaPath}"`, {
  stdio: 'inherit',
  env,
})

console.log('Prisma schema updated and client generated!')

