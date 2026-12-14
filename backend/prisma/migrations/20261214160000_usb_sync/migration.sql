-- CreateEnum
CREATE TYPE "SyncDirection" AS ENUM ('EXPORT', 'IMPORT');

-- AlterTable
ALTER TABLE "benefits" ADD COLUMN     "enteredBy" TEXT;

-- AlterTable
ALTER TABLE "martyrs" ADD COLUMN     "enteredBy" TEXT;

-- AlterTable
ALTER TABLE "visits" ADD COLUMN     "enteredBy" TEXT;

-- CreateTable
CREATE TABLE "sync_logs" (
    "id" UUID NOT NULL,
    "direction" "SyncDirection" NOT NULL,
    "sinceAt" TIMESTAMP(3),
    "packedAt" TIMESTAMP(3) NOT NULL,
    "fileName" TEXT NOT NULL,
    "userCode" TEXT,
    "userName" TEXT,
    "sourceId" TEXT,
    "summary" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sync_logs_direction_createdAt_idx" ON "sync_logs"("direction", "createdAt");
