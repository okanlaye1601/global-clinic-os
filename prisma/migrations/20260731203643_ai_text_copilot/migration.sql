-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'AI_REGENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_CONTENT_SHARED_WITH_PATIENT';
ALTER TYPE "AuditAction" ADD VALUE 'AI_PROVIDER_UNAVAILABLE';
ALTER TYPE "AuditAction" ADD VALUE 'AI_CONSENT_MISSING';

-- AlterTable
ALTER TABLE "AISuggestion" ADD COLUMN     "sharedWithPatient" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sharedWithPatientAt" TIMESTAMP(3),
ADD COLUMN     "sourceInput" JSONB,
ADD COLUMN     "usefulness" TEXT;
