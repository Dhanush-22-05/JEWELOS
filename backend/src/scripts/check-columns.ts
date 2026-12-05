import { prisma } from '../lib/prisma'

async function main() {
  const qhlCols = await prisma.$queryRaw`
    SELECT column_name, data_type, is_nullable, column_default 
    FROM information_schema.columns 
    WHERE table_name = 'QualityHallmarkLog'
    ORDER BY ordinal_position;
  `
  console.log('QualityHallmarkLog columns:', JSON.stringify(qhlCols, null, 2))

  const tagCols = await prisma.$queryRaw`
    SELECT column_name, data_type, is_nullable, column_default 
    FROM information_schema.columns 
    WHERE table_name = 'Tag'
    ORDER BY ordinal_position;
  `
  console.log('Tag columns:', JSON.stringify(tagCols, null, 2))
}

main().finally(() => prisma.$disconnect())
