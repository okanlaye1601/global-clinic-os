-- CreateEnum
CREATE TYPE "DentalSurface" AS ENUM ('VESTIBULAR', 'LINGUAL_PALATAL', 'MESIAL', 'DISTAL', 'OCCLUSAL_INCISAL');

-- CreateEnum
CREATE TYPE "DentalFindingStatus" AS ENUM ('HEALTHY', 'CARIES', 'FILLING', 'CROWN', 'IMPLANT', 'MISSING', 'EXTRACTION_INDICATED', 'ROOT_CANAL', 'FRACTURE', 'OBSERVATION');

-- CreateEnum
CREATE TYPE "DentalFindingCategory" AS ENUM ('EXISTING', 'COMPLETED_TREATMENT');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'ODONTOGRAM_ENTRY_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'ODONTOGRAM_ENTRY_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'ODONTOGRAM_ENTRY_DELETED';

-- CreateTable
CREATE TABLE "OdontogramEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "toothNumber" INTEGER NOT NULL,
    "surface" "DentalSurface" NOT NULL,
    "status" "DentalFindingStatus" NOT NULL,
    "category" "DentalFindingCategory" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "professionalId" TEXT NOT NULL,
    "voidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OdontogramEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OdontogramEntryHistory" (
    "id" TEXT NOT NULL,
    "odontogramEntryId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "changedByUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OdontogramEntryHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OdontogramEntry_organizationId_clinicId_patientId_voidedAt_idx" ON "OdontogramEntry"("organizationId", "clinicId", "patientId", "voidedAt");

-- CreateIndex
CREATE INDEX "OdontogramEntry_clinicId_toothNumber_surface_idx" ON "OdontogramEntry"("clinicId", "toothNumber", "surface");

-- CreateIndex
CREATE INDEX "OdontogramEntry_professionalId_createdAt_idx" ON "OdontogramEntry"("professionalId", "createdAt");

-- CreateIndex
CREATE INDEX "OdontogramEntryHistory_organizationId_clinicId_patientId_cr_idx" ON "OdontogramEntryHistory"("organizationId", "clinicId", "patientId", "createdAt");

-- CreateIndex
CREATE INDEX "OdontogramEntryHistory_changedByUserId_createdAt_idx" ON "OdontogramEntryHistory"("changedByUserId", "createdAt");

-- AddForeignKey
ALTER TABLE "OdontogramEntry" ADD CONSTRAINT "OdontogramEntry_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OdontogramEntry" ADD CONSTRAINT "OdontogramEntry_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OdontogramEntry" ADD CONSTRAINT "OdontogramEntry_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OdontogramEntryHistory" ADD CONSTRAINT "OdontogramEntryHistory_odontogramEntryId_fkey" FOREIGN KEY ("odontogramEntryId") REFERENCES "OdontogramEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OdontogramEntryHistory" ADD CONSTRAINT "OdontogramEntryHistory_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OdontogramEntryHistory" ADD CONSTRAINT "OdontogramEntryHistory_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
