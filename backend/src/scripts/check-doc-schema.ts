import { prisma } from '../lib/prisma'

async function check() {
  const cols = await prisma.$queryRawUnsafe('SELECT column_name, is_nullable, data_type FROM information_schema.columns WHERE table_name = \'OnboardingDocument\'')
  console.log('OnboardingDocument columns:', cols)
  const appCols = await prisma.$queryRawUnsafe('SELECT column_name, is_nullable, data_type FROM information_schema.columns WHERE table_name = \'OnboardingApplication\'')
  console.log('OnboardingApplication columns:', appCols)
}

check().finally(() => prisma.$disconnect())
