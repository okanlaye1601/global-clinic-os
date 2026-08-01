-- CreateEnum
CREATE TYPE "TreatmentPlanStatus" AS ENUM ('DRAFT', 'PROPOSED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TreatmentProcedureStatus" AS ENUM ('PENDING', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('NONE', 'PERCENTAGE', 'FIXED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AppointmentStatus" ADD VALUE 'IN_PROGRESS';
ALTER TYPE "AppointmentStatus" ADD VALUE 'COMPLETED';
ALTER TYPE "AppointmentStatus" ADD VALUE 'NO_SHOW';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'APPOINTMENT_ARRIVED';
ALTER TYPE "AuditAction" ADD VALUE 'APPOINTMENT_STARTED';
ALTER TYPE "AuditAction" ADD VALUE 'APPOINTMENT_COMPLETED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PLAN_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PLAN_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PLAN_STATUS_CHANGED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PLAN_CANCELLED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PROCEDURE_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PROCEDURE_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PROCEDURE_STATUS_CHANGED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PROCEDURE_COMPLETED';

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "arrivedAt" TIMESTAMP(3),
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "startedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TreatmentPlan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "diagnosis" TEXT,
    "professionalId" TEXT,
    "status" "TreatmentPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TreatmentPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TreatmentProcedure" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "treatmentPlanId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "internalCode" TEXT,
    "description" TEXT,
    "toothNumber" INTEGER,
    "surface" "DentalSurface",
    "quantity" DECIMAL(10,2) NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "discountType" "DiscountType" NOT NULL DEFAULT 'NONE',
    "discountValue" DECIMAL(12,2),
    "total" DECIMAL(12,2) NOT NULL,
    "professionalId" TEXT,
    "status" "TreatmentProcedureStatus" NOT NULL DEFAULT 'PENDING',
    "estimatedDate" TIMESTAMP(3),
    "performedAt" TIMESTAMP(3),
    "notes" TEXT,
    "odontogramFindingId" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TreatmentProcedure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TreatmentPlan_organizationId_clinicId_patientId_status_idx" ON "TreatmentPlan"("organizationId", "clinicId", "patientId", "status");

-- CreateIndex
CREATE INDEX "TreatmentPlan_professionalId_status_idx" ON "TreatmentPlan"("professionalId", "status");

-- CreateIndex
CREATE INDEX "TreatmentProcedure_organizationId_clinicId_treatmentPlanId__idx" ON "TreatmentProcedure"("organizationId", "clinicId", "treatmentPlanId", "status");

-- CreateIndex
CREATE INDEX "TreatmentProcedure_odontogramFindingId_idx" ON "TreatmentProcedure"("odontogramFindingId");

-- CreateIndex
CREATE INDEX "TreatmentProcedure_professionalId_status_idx" ON "TreatmentProcedure"("professionalId", "status");

-- AddForeignKey
ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentProcedure" ADD CONSTRAINT "TreatmentProcedure_treatmentPlanId_fkey" FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentProcedure" ADD CONSTRAINT "TreatmentProcedure_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentProcedure" ADD CONSTRAINT "TreatmentProcedure_odontogramFindingId_fkey" FOREIGN KEY ("odontogramFindingId") REFERENCES "OdontogramEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentProcedure" ADD CONSTRAINT "TreatmentProcedure_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentProcedure" ADD CONSTRAINT "TreatmentProcedure_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
