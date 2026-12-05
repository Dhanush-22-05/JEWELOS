import { prisma } from '../lib/prisma'

async function check() {
  const docCount = await prisma.onboardingDocument.count()
  const appCount = await prisma.onboardingApplication.count()
  const empOnbCount = await prisma.employeeOnboarding.count()
  console.log({ docCount, appCount, empOnbCount })
}

check().finally(() => prisma.$disconnect())
