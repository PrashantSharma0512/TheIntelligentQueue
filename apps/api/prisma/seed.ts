import { PrismaClient } from '@prisma/client';
import { seedDatabase } from '../src/shared/db/seed';

const prisma = new PrismaClient();

seedDatabase(prisma)
  .then(() => {
    console.log('Seed completed successfully.');
  })
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
