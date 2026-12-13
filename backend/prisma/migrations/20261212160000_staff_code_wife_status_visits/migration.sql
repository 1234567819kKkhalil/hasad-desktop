-- CreateEnum
CREATE TYPE "WifeStatus" AS ENUM ('WIDOW', 'REMARRIED', 'DECEASED');

-- CreateEnum
CREATE TYPE "VisitStatus" AS ENUM ('PLANNED', 'DONE', 'CANCELLED');

-- AlterEnum
ALTER TYPE "DocumentKind" ADD VALUE 'CHILD_PHOTO';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "code" TEXT;

-- AlterTable
ALTER TABLE "wives" ADD COLUMN     "deathDate" DATE,
ADD COLUMN     "remarriedAt" DATE,
ADD COLUMN     "status" "WifeStatus" NOT NULL DEFAULT 'WIDOW';

-- CreateTable
CREATE TABLE "visits" (
    "id" UUID NOT NULL,
    "martyrId" UUID NOT NULL,
    "visitDate" DATE NOT NULL,
    "visitTime" TEXT,
    "purpose" TEXT,
    "visitors" TEXT,
    "status" "VisitStatus" NOT NULL DEFAULT 'PLANNED',
    "outcome" TEXT,
    "notes" TEXT,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "visits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "visits_martyrId_idx" ON "visits"("martyrId");

-- CreateIndex
CREATE INDEX "visits_visitDate_idx" ON "visits"("visitDate");

-- CreateIndex
CREATE INDEX "visits_deletedAt_idx" ON "visits"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "users_code_key" ON "users"("code");

-- AddForeignKey
ALTER TABLE "visits" ADD CONSTRAINT "visits_martyrId_fkey" FOREIGN KEY ("martyrId") REFERENCES "martyrs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- البيانات القديمة: الزوجات المعلّمات "تزوجت" بتصير حالتهن REMARRIED
UPDATE "wives" SET "status" = 'REMARRIED' WHERE "isRemarried" = true;
