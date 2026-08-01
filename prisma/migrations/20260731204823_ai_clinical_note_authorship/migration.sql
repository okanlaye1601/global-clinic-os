-- CreateEnum
CREATE TYPE "ClinicalNoteAuthorship" AS ENUM ('HUMAN', 'AI_ASSISTED');

-- AlterTable
ALTER TABLE "ClinicalEvolutionNote" ADD COLUMN     "aiSuggestionId" TEXT,
ADD COLUMN     "authorship" "ClinicalNoteAuthorship" NOT NULL DEFAULT 'HUMAN';

-- CreateIndex
CREATE INDEX "ClinicalEvolutionNote_aiSuggestionId_idx" ON "ClinicalEvolutionNote"("aiSuggestionId");
