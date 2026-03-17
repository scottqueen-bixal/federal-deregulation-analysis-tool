-- Add precomputed complexity metric columns on sections.
ALTER TABLE "sections"
ADD COLUMN "crossReferenceCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "technicalTermCount" INTEGER NOT NULL DEFAULT 0;
