-- CreateEnum
CREATE TYPE "BudgetStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'PARTIALLY_ACCEPTED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "BudgetItemStatus" AS ENUM ('INCLUDED', 'ACCEPTED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_SENT';
ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_PARTIALLY_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_EXPIRED';
ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_PDF_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'BUDGET_VERSION_CREATED';

-- CreateTable
CREATE TABLE "Budget" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "treatmentPlanId" TEXT NOT NULL,
    "budgetNumber" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL,
    "tax" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'ARS',
    "status" "BudgetStatus" NOT NULL DEFAULT 'DRAFT',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "pdfGeneratedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BudgetItem" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "treatmentProcedureId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "status" "BudgetItemStatus" NOT NULL DEFAULT 'INCLUDED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BudgetItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Budget_organizationId_clinicId_patientId_status_idx" ON "Budget"("organizationId", "clinicId", "patientId", "status");

-- CreateIndex
CREATE INDEX "Budget_treatmentPlanId_version_idx" ON "Budget"("treatmentPlanId", "version");

-- CreateIndex
CREATE INDEX "Budget_expiresAt_status_idx" ON "Budget"("expiresAt", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Budget_clinicId_budgetNumber_version_key" ON "Budget"("clinicId", "budgetNumber", "version");

-- CreateIndex
CREATE INDEX "BudgetItem_budgetId_status_idx" ON "BudgetItem"("budgetId", "status");

-- CreateIndex
CREATE INDEX "BudgetItem_treatmentProcedureId_idx" ON "BudgetItem"("treatmentProcedureId");

-- CreateIndex
CREATE UNIQUE INDEX "BudgetItem_budgetId_treatmentProcedureId_key" ON "BudgetItem"("budgetId", "treatmentProcedureId");

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_treatmentPlanId_fkey" FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetItem" ADD CONSTRAINT "BudgetItem_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "Budget"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetItem" ADD CONSTRAINT "BudgetItem_treatmentProcedureId_fkey" FOREIGN KEY ("treatmentProcedureId") REFERENCES "TreatmentProcedure"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
