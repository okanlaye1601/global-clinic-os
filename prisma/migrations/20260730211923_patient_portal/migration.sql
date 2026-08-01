-- CreateEnum
CREATE TYPE "PatientPortalStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'PATIENT_PORTAL_ACTIVATED';
ALTER TYPE "AuditAction" ADD VALUE 'PATIENT_PORTAL_DEACTIVATED';
ALTER TYPE "AuditAction" ADD VALUE 'PATIENT_PORTAL_RESET';

-- CreateTable
CREATE TABLE "PatientPortalAccount" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "status" "PatientPortalStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientPortalAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientPortalSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientPortalSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PatientPortalAccount_patientId_key" ON "PatientPortalAccount"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "PatientPortalAccount_email_key" ON "PatientPortalAccount"("email");

-- CreateIndex
CREATE INDEX "PatientPortalAccount_organizationId_clinicId_idx" ON "PatientPortalAccount"("organizationId", "clinicId");

-- CreateIndex
CREATE UNIQUE INDEX "PatientPortalSession_tokenHash_key" ON "PatientPortalSession"("tokenHash");

-- CreateIndex
CREATE INDEX "PatientPortalSession_accountId_idx" ON "PatientPortalSession"("accountId");

-- CreateIndex
CREATE INDEX "PatientPortalSession_organizationId_clinicId_patientId_idx" ON "PatientPortalSession"("organizationId", "clinicId", "patientId");

-- AddForeignKey
ALTER TABLE "PatientPortalAccount" ADD CONSTRAINT "PatientPortalAccount_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientPortalSession" ADD CONSTRAINT "PatientPortalSession_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PatientPortalAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
