import { PrismaClient } from '@prisma/client';
import { officialEyeIcd10 } from './data/official-icd10-eye';

const prisma = new PrismaClient();

async function main() {
  console.log(`Seeding ${officialEyeIcd10.length} official eye ICD-10 codes (H00-H59 + T15)...`);

  // Remove legacy un-asterisked H00-H59 codes superseded by official manifestation (*) codes (e.g., H36.0 -> H36.0*)
  const supersededCodes = officialEyeIcd10
    .filter((icd) => icd.code.endsWith('*'))
    .map((icd) => icd.code.slice(0, -1));

  if (supersededCodes.length > 0) {
    const removed = await prisma.icd10Catalog.deleteMany({
      where: { code: { in: supersededCodes } },
    });
    if (removed.count > 0) {
      console.log(`Removed ${removed.count} legacy un-asterisked H00-H59 codes replaced by (*) codes.`);
    }
  }

  for (const icd of officialEyeIcd10) {
    await prisma.icd10Catalog.upsert({
      where: { code: icd.code },
      update: {
        nameVi: icd.nameVi,
        nameEn: icd.nameEn,
        chapter: icd.chapter,
        isActive: true,
      },
      create: icd,
    });
  }

  const totalCount = await prisma.icd10Catalog.count({ where: { isActive: true } });
  console.log(`Done! Active ICD-10 codes in icd10_catalog: ${totalCount}`);
}

main()
  .catch((err) => {
    console.error('ICD-10 seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
