-- CreateEnum
CREATE TYPE "AICapabilityKey" AS ENUM ('CLINICAL_SUMMARY', 'EVOLUTION_DRAFT', 'TREATMENT_EXPLANATION', 'DAILY_OPERATIONAL_SUMMARY', 'DOCUMENT_DRAFT');

-- CreateEnum
CREATE TYPE "AIProviderStatus" AS ENUM ('ACTIVE', 'DEGRADED', 'DISABLED', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "AIFeatureFlagLevel" AS ENUM ('GLOBAL', 'ORGANIZATION', 'CLINIC', 'MODULE', 'CAPABILITY', 'PROVIDER');

-- CreateEnum
CREATE TYPE "AIFeatureFlagMode" AS ENUM ('ENABLED', 'DISABLED', 'EXPERIMENTAL');

-- CreateEnum
CREATE TYPE "AISuggestionStatus" AS ENUM ('SUGGESTED', 'ACCEPTED_UNCHANGED', 'ACCEPTED_MODIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AIUsageOutcome" AS ENUM ('SUCCESS', 'ERROR', 'BLOCKED');

-- CreateEnum
CREATE TYPE "AIUsageLimitScope" AS ENUM ('ORGANIZATION', 'CLINIC', 'CAPABILITY');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'AI_REQUESTED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_BLOCKED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_FAILED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_SUGGESTION_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_SUGGESTION_MODIFIED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_SUGGESTION_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_FEATURE_FLAG_CHANGED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_PROMPT_VERSION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_PROMPT_ACTIVATED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_PROVIDER_REGISTERED';
ALTER TYPE "AuditAction" ADD VALUE 'AI_PROVIDER_STATUS_CHANGED';

-- CreateTable
CREATE TABLE "AIProvider" (
    "id" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "status" "AIProviderStatus" NOT NULL DEFAULT 'DISABLED',
    "capabilities" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "experimental" BOOLEAN NOT NULL DEFAULT false,
    "configurationReference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AICapability" (
    "id" TEXT NOT NULL,
    "capability" "AICapabilityKey" NOT NULL,
    "module" TEXT NOT NULL,
    "allowedRoles" JSONB NOT NULL,
    "minimumContext" JSONB NOT NULL,
    "requiresHumanApproval" BOOLEAN NOT NULL DEFAULT true,
    "outputType" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "compatibleProviders" JSONB NOT NULL,
    "usageLimit" INTEGER,
    "activePromptVersion" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AICapability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIPromptVersion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "clinicId" TEXT,
    "capability" "AICapabilityKey" NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "systemInstruction" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "allowedVariables" JSONB NOT NULL,
    "outputSchema" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deactivatedAt" TIMESTAMP(3),

    CONSTRAINT "AIPromptVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIFeatureFlag" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "clinicId" TEXT,
    "level" "AIFeatureFlagLevel" NOT NULL,
    "module" TEXT,
    "capability" "AICapabilityKey",
    "providerKey" TEXT,
    "mode" "AIFeatureFlagMode" NOT NULL DEFAULT 'DISABLED',
    "providerPrimary" TEXT,
    "providerSecondary" TEXT,
    "providerForbidden" JSONB,
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIFeatureFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AISuggestion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT,
    "patientId" TEXT,
    "capability" "AICapabilityKey" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" INTEGER NOT NULL,
    "contextReference" JSONB NOT NULL,
    "generatedContent" TEXT NOT NULL,
    "status" "AISuggestionStatus" NOT NULL DEFAULT 'SUGGESTED',
    "requestedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "finalContent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "AISuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIUsageRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT,
    "userId" TEXT NOT NULL,
    "capability" "AICapabilityKey" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "requests" INTEGER NOT NULL DEFAULT 1,
    "inputUnits" INTEGER NOT NULL DEFAULT 0,
    "outputUnits" INTEGER NOT NULL DEFAULT 0,
    "estimatedCost" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "outcome" "AIUsageOutcome" NOT NULL,
    "fallbackUsed" BOOLEAN NOT NULL DEFAULT false,
    "suggestionId" TEXT,
    "errorCategory" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIUsageRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIUsageLimit" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clinicId" TEXT,
    "scope" "AIUsageLimitScope" NOT NULL,
    "capability" "AICapabilityKey",
    "softLimit" INTEGER NOT NULL,
    "hardLimit" INTEGER NOT NULL,
    "period" TEXT NOT NULL DEFAULT 'monthly',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIUsageLimit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AIProvider_providerKey_key" ON "AIProvider"("providerKey");

-- CreateIndex
CREATE INDEX "AIProvider_status_active_idx" ON "AIProvider"("status", "active");

-- CreateIndex
CREATE UNIQUE INDEX "AICapability_capability_key" ON "AICapability"("capability");

-- CreateIndex
CREATE INDEX "AICapability_module_enabled_idx" ON "AICapability"("module", "enabled");

-- CreateIndex
CREATE INDEX "AIPromptVersion_organizationId_clinicId_capability_active_idx" ON "AIPromptVersion"("organizationId", "clinicId", "capability", "active");

-- CreateIndex
CREATE UNIQUE INDEX "AIPromptVersion_organizationId_clinicId_capability_version_key" ON "AIPromptVersion"("organizationId", "clinicId", "capability", "version");

-- CreateIndex
CREATE INDEX "AIFeatureFlag_organizationId_clinicId_level_idx" ON "AIFeatureFlag"("organizationId", "clinicId", "level");

-- CreateIndex
CREATE INDEX "AIFeatureFlag_capability_idx" ON "AIFeatureFlag"("capability");

-- CreateIndex
CREATE INDEX "AIFeatureFlag_providerKey_idx" ON "AIFeatureFlag"("providerKey");

-- CreateIndex
CREATE INDEX "AISuggestion_organizationId_clinicId_patientId_idx" ON "AISuggestion"("organizationId", "clinicId", "patientId");

-- CreateIndex
CREATE INDEX "AISuggestion_capability_status_idx" ON "AISuggestion"("capability", "status");

-- CreateIndex
CREATE INDEX "AISuggestion_requestedById_idx" ON "AISuggestion"("requestedById");

-- CreateIndex
CREATE INDEX "AIUsageRecord_organizationId_clinicId_period_idx" ON "AIUsageRecord"("organizationId", "clinicId", "period");

-- CreateIndex
CREATE INDEX "AIUsageRecord_capability_provider_outcome_idx" ON "AIUsageRecord"("capability", "provider", "outcome");

-- CreateIndex
CREATE INDEX "AIUsageRecord_userId_period_idx" ON "AIUsageRecord"("userId", "period");

-- CreateIndex
CREATE INDEX "AIUsageLimit_organizationId_clinicId_scope_active_idx" ON "AIUsageLimit"("organizationId", "clinicId", "scope", "active");

-- CreateIndex
CREATE INDEX "AIUsageLimit_capability_idx" ON "AIUsageLimit"("capability");
