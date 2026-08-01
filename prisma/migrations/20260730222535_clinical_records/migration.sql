-- CreateEnum
CREATE TYPE "ClinicalAttachmentType" AS ENUM ('DOCUMENT', 'IMAGE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'CLINICAL_RECORD_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'CLINICAL_RECORD_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'CLINICAL_NOTE_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'CLINICAL_ATTACHMENT_ADDED';

-- CreateTable
CREATE TABLE "ClinicalRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "consultationReason" TEXT NOT NULL DEFAULT '',
    "medicalHistory" TEXT NOT NULL DEFAULT '',
    "allergies" TEXT NOT NULL DEFAULT '',
    "currentMedication" TEXT NOT NULL DEFAULT '',
    "systemicDiseases" TEXT NOT NULL DEFAULT '',
    "relevantHabits" TEXT NOT NULL DEFAULT '',
    "generalObservations" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicalRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicalRecordVersion" (
    "id" TEXT NOT NULL,
    "clinicalRecordId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "changedByUserId" TEXT,
    "changeReason" TEXT,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalRecordVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicalEvolutionNote" (
    "id" TEXT NOT NULL,
    "clinicalRecordId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalEvolutionNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicalAttachment" (
    "id" TEXT NOT NULL,
    "clinicalRecordId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "type" "ClinicalAttachmentType" NOT NULL,
    "fileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClinicalRecord_patientId_key" ON "ClinicalRecord"("patientId");

-- CreateIndex
CREATE INDEX "ClinicalRecord_organizationId_clinicId_idx" ON "ClinicalRecord"("organizationId", "clinicId");

-- CreateIndex
CREATE INDEX "ClinicalRecord_clinicId_patientId_idx" ON "ClinicalRecord"("clinicId", "patientId");

-- CreateIndex
CREATE INDEX "ClinicalRecordVersion_organizationId_clinicId_patientId_cre_idx" ON "ClinicalRecordVersion"("organizationId", "clinicId", "patientId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClinicalRecordVersion_clinicalRecordId_versionNumber_key" ON "ClinicalRecordVersion"("clinicalRecordId", "versionNumber");

-- CreateIndex
CREATE INDEX "ClinicalEvolutionNote_organizationId_clinicId_patientId_cre_idx" ON "ClinicalEvolutionNote"("organizationId", "clinicId", "patientId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicalEvolutionNote_authorUserId_createdAt_idx" ON "ClinicalEvolutionNote"("authorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicalAttachment_organizationId_clinicId_patientId_create_idx" ON "ClinicalAttachment"("organizationId", "clinicId", "patientId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicalAttachment_uploadedByUserId_createdAt_idx" ON "ClinicalAttachment"("uploadedByUserId", "createdAt");

-- AddForeignKey
ALTER TABLE "ClinicalRecord" ADD CONSTRAINT "ClinicalRecord_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalRecord" ADD CONSTRAINT "ClinicalRecord_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalRecordVersion" ADD CONSTRAINT "ClinicalRecordVersion_clinicalRecordId_fkey" FOREIGN KEY ("clinicalRecordId") REFERENCES "ClinicalRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalRecordVersion" ADD CONSTRAINT "ClinicalRecordVersion_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalRecordVersion" ADD CONSTRAINT "ClinicalRecordVersion_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalEvolutionNote" ADD CONSTRAINT "ClinicalEvolutionNote_clinicalRecordId_fkey" FOREIGN KEY ("clinicalRecordId") REFERENCES "ClinicalRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalEvolutionNote" ADD CONSTRAINT "ClinicalEvolutionNote_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalEvolutionNote" ADD CONSTRAINT "ClinicalEvolutionNote_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalAttachment" ADD CONSTRAINT "ClinicalAttachment_clinicalRecordId_fkey" FOREIGN KEY ("clinicalRecordId") REFERENCES "ClinicalRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalAttachment" ADD CONSTRAINT "ClinicalAttachment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalAttachment" ADD CONSTRAINT "ClinicalAttachment_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
