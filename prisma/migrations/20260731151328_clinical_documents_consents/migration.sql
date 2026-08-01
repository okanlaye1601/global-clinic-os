-- CreateEnum
CREATE TYPE "ClinicalDocumentCategory" AS ENUM ('CLINICAL_NOTE', 'INFORMED_CONSENT', 'EXAM_RESULT', 'RADIOGRAPH', 'IMAGE', 'PRESCRIPTION', 'CERTIFICATE', 'BUDGET', 'RECEIPT', 'IDENTIFICATION', 'INSURANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "ClinicalDocumentStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED', 'VOIDED');

-- CreateEnum
CREATE TYPE "ClinicalDocumentVisibility" AS ENUM ('INTERNAL', 'PATIENT_VISIBLE');

-- CreateEnum
CREATE TYPE "ClinicalDocumentSourceType" AS ENUM ('UPLOADED', 'GENERATED', 'SYSTEM');

-- CreateEnum
CREATE TYPE "InformedConsentStatus" AS ENUM ('DRAFT', 'PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_UPLOADED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_VERSION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_VIEWED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_DOWNLOADED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_PRINTED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_VISIBILITY_CHANGED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_ARCHIVED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCUMENT_VOIDED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSENT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSENT_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSENT_DECLINED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSENT_REVOKED';
ALTER TYPE "AuditAction" ADD VALUE 'TEMPLATE_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'TEMPLATE_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'TEMPLATE_DEACTIVATED';

-- CreateTable
CREATE TABLE "ClinicalDocument" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "category" "ClinicalDocumentCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "ClinicalDocumentStatus" NOT NULL DEFAULT 'ACTIVE',
    "visibility" "ClinicalDocumentVisibility" NOT NULL DEFAULT 'INTERNAL',
    "sourceType" "ClinicalDocumentSourceType" NOT NULL,
    "currentVersionId" TEXT,
    "relatedAppointmentId" TEXT,
    "relatedTreatmentPlanId" TEXT,
    "relatedBudgetId" TEXT,
    "relatedPaymentId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "ClinicalDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentVersion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicalDocumentId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "storageKey" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "checksum" TEXT,
    "content" TEXT,
    "generatedData" JSONB,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT,
    "name" TEXT NOT NULL,
    "category" "ClinicalDocumentCategory" NOT NULL,
    "description" TEXT,
    "content" TEXT NOT NULL,
    "variables" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InformedConsent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "clinicalDocumentId" TEXT NOT NULL,
    "acceptedVersionId" TEXT,
    "templateId" TEXT,
    "treatmentPlanId" TEXT,
    "treatmentProcedureId" TEXT,
    "status" "InformedConsentStatus" NOT NULL DEFAULT 'DRAFT',
    "acceptedAt" TIMESTAMP(3),
    "declinedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "acceptedByPatientName" TEXT,
    "patientDocumentNumber" TEXT,
    "witnessName" TEXT,
    "professionalId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "InformedConsent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClinicalDocument_organizationId_clinicId_patientId_status_idx" ON "ClinicalDocument"("organizationId", "clinicId", "patientId", "status");

-- CreateIndex
CREATE INDEX "ClinicalDocument_visibility_status_idx" ON "ClinicalDocument"("visibility", "status");

-- CreateIndex
CREATE INDEX "ClinicalDocument_relatedTreatmentPlanId_idx" ON "ClinicalDocument"("relatedTreatmentPlanId");

-- CreateIndex
CREATE INDEX "ClinicalDocument_relatedBudgetId_idx" ON "ClinicalDocument"("relatedBudgetId");

-- CreateIndex
CREATE INDEX "ClinicalDocument_relatedPaymentId_idx" ON "ClinicalDocument"("relatedPaymentId");

-- CreateIndex
CREATE INDEX "DocumentVersion_organizationId_clinicalDocumentId_idx" ON "DocumentVersion"("organizationId", "clinicalDocumentId");

-- CreateIndex
CREATE INDEX "DocumentVersion_storageKey_idx" ON "DocumentVersion"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_clinicalDocumentId_versionNumber_key" ON "DocumentVersion"("clinicalDocumentId", "versionNumber");

-- CreateIndex
CREATE INDEX "DocumentTemplate_organizationId_clinicId_active_idx" ON "DocumentTemplate"("organizationId", "clinicId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentTemplate_organizationId_clinicId_name_key" ON "DocumentTemplate"("organizationId", "clinicId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "InformedConsent_clinicalDocumentId_key" ON "InformedConsent"("clinicalDocumentId");

-- CreateIndex
CREATE INDEX "InformedConsent_organizationId_clinicId_patientId_status_idx" ON "InformedConsent"("organizationId", "clinicId", "patientId", "status");

-- CreateIndex
CREATE INDEX "InformedConsent_treatmentPlanId_idx" ON "InformedConsent"("treatmentPlanId");

-- CreateIndex
CREATE INDEX "InformedConsent_treatmentProcedureId_idx" ON "InformedConsent"("treatmentProcedureId");

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_relatedAppointmentId_fkey" FOREIGN KEY ("relatedAppointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_relatedTreatmentPlanId_fkey" FOREIGN KEY ("relatedTreatmentPlanId") REFERENCES "TreatmentPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_relatedBudgetId_fkey" FOREIGN KEY ("relatedBudgetId") REFERENCES "Budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_relatedPaymentId_fkey" FOREIGN KEY ("relatedPaymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "DocumentVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_clinicalDocumentId_fkey" FOREIGN KEY ("clinicalDocumentId") REFERENCES "ClinicalDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentTemplate" ADD CONSTRAINT "DocumentTemplate_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentTemplate" ADD CONSTRAINT "DocumentTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_clinicalDocumentId_fkey" FOREIGN KEY ("clinicalDocumentId") REFERENCES "ClinicalDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_acceptedVersionId_fkey" FOREIGN KEY ("acceptedVersionId") REFERENCES "DocumentVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "DocumentTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_treatmentPlanId_fkey" FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_treatmentProcedureId_fkey" FOREIGN KEY ("treatmentProcedureId") REFERENCES "TreatmentProcedure"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformedConsent" ADD CONSTRAINT "InformedConsent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
