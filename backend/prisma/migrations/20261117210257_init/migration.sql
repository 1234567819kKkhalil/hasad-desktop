-- CreateEnum
CREATE TYPE "MaritalStatus" AS ENUM ('SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWER');

-- CreateEnum
CREATE TYPE "Classification" AS ENUM ('NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('DEATH_CERT', 'MARTYR_ID', 'GUARDIAN_ID', 'BIRTH_CERT', 'WIFE_ID', 'OTHER');

-- CreateEnum
CREATE TYPE "RecipientType" AS ENUM ('WIFE', 'CHILD', 'GUARDIAN', 'FAMILY');

-- CreateEnum
CREATE TYPE "BackupKind" AS ENUM ('DAILY', 'MONTHLY', 'MANUAL');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "martyrs" (
    "id" UUID NOT NULL,
    "fileNumber" SERIAL NOT NULL,
    "fullName" TEXT NOT NULL,
    "nameNorm" TEXT NOT NULL,
    "nationalId" VARCHAR(9) NOT NULL,
    "birthDate" DATE,
    "martyrdomDate" DATE,
    "maritalStatus" "MaritalStatus" NOT NULL DEFAULT 'SINGLE',
    "classification" "Classification" NOT NULL DEFAULT 'MEDIUM',
    "address" TEXT,
    "notes" TEXT,
    "guardianName" TEXT,
    "guardianRelation" TEXT,
    "guardianNationalId" VARCHAR(9),
    "guardianPhone" TEXT,
    "guardianAltPhone" TEXT,
    "palpayWallet" TEXT,
    "bankName" TEXT,
    "bankAccount" TEXT,
    "jawwalPay" TEXT,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "martyrs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wives" (
    "id" UUID NOT NULL,
    "martyrId" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "nameNorm" TEXT NOT NULL,
    "nationalId" VARCHAR(9),
    "birthDate" DATE,
    "phone" TEXT,
    "walletNumber" TEXT,
    "isRemarried" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "wives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "children" (
    "id" UUID NOT NULL,
    "martyrId" UUID NOT NULL,
    "motherId" UUID,
    "fullName" TEXT NOT NULL,
    "nameNorm" TEXT NOT NULL,
    "nationalId" VARCHAR(9),
    "birthDate" DATE,
    "gender" "Gender" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "children_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "martyrId" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "ownerId" UUID,
    "fileName" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "benefit_types" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "isCash" BOOLEAN NOT NULL DEFAULT false,
    "isOther" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "benefit_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donors" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "donors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "benefits" (
    "id" UUID NOT NULL,
    "martyrId" UUID NOT NULL,
    "recipientType" "RecipientType" NOT NULL DEFAULT 'FAMILY',
    "recipientId" UUID,
    "recipientName" TEXT NOT NULL,
    "relation" TEXT NOT NULL,
    "benefitTypeId" UUID NOT NULL,
    "otherTypeText" TEXT,
    "amount" DECIMAL(12,2),
    "currency" VARCHAR(3),
    "quantity" INTEGER,
    "donorId" UUID,
    "date" DATE NOT NULL,
    "notes" TEXT,
    "batchId" UUID,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "benefits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "userName" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backup_records" (
    "id" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "size" INTEGER NOT NULL DEFAULT 0,
    "kind" "BackupKind" NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "backup_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "martyrs_fileNumber_key" ON "martyrs"("fileNumber");

-- CreateIndex
CREATE UNIQUE INDEX "martyrs_nationalId_key" ON "martyrs"("nationalId");

-- CreateIndex
CREATE INDEX "martyrs_nameNorm_idx" ON "martyrs"("nameNorm");

-- CreateIndex
CREATE INDEX "martyrs_createdAt_idx" ON "martyrs"("createdAt");

-- CreateIndex
CREATE INDEX "martyrs_deletedAt_idx" ON "martyrs"("deletedAt");

-- CreateIndex
CREATE INDEX "wives_martyrId_idx" ON "wives"("martyrId");

-- CreateIndex
CREATE INDEX "wives_nameNorm_idx" ON "wives"("nameNorm");

-- CreateIndex
CREATE INDEX "wives_nationalId_idx" ON "wives"("nationalId");

-- CreateIndex
CREATE INDEX "children_martyrId_idx" ON "children"("martyrId");

-- CreateIndex
CREATE INDEX "children_nameNorm_idx" ON "children"("nameNorm");

-- CreateIndex
CREATE INDEX "children_nationalId_idx" ON "children"("nationalId");

-- CreateIndex
CREATE INDEX "children_birthDate_idx" ON "children"("birthDate");

-- CreateIndex
CREATE INDEX "documents_martyrId_idx" ON "documents"("martyrId");

-- CreateIndex
CREATE INDEX "documents_ownerId_idx" ON "documents"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "benefit_types_name_key" ON "benefit_types"("name");

-- CreateIndex
CREATE UNIQUE INDEX "donors_name_key" ON "donors"("name");

-- CreateIndex
CREATE INDEX "benefits_martyrId_date_idx" ON "benefits"("martyrId", "date");

-- CreateIndex
CREATE INDEX "benefits_benefitTypeId_idx" ON "benefits"("benefitTypeId");

-- CreateIndex
CREATE INDEX "benefits_donorId_idx" ON "benefits"("donorId");

-- CreateIndex
CREATE INDEX "benefits_date_idx" ON "benefits"("date");

-- CreateIndex
CREATE INDEX "benefits_batchId_idx" ON "benefits"("batchId");

-- CreateIndex
CREATE INDEX "audit_logs_entity_entityId_idx" ON "audit_logs"("entity", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_userId_idx" ON "audit_logs"("userId");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "backup_records_createdAt_idx" ON "backup_records"("createdAt");

-- AddForeignKey
ALTER TABLE "wives" ADD CONSTRAINT "wives_martyrId_fkey" FOREIGN KEY ("martyrId") REFERENCES "martyrs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "children" ADD CONSTRAINT "children_martyrId_fkey" FOREIGN KEY ("martyrId") REFERENCES "martyrs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "children" ADD CONSTRAINT "children_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "wives"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_martyrId_fkey" FOREIGN KEY ("martyrId") REFERENCES "martyrs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "benefits" ADD CONSTRAINT "benefits_martyrId_fkey" FOREIGN KEY ("martyrId") REFERENCES "martyrs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "benefits" ADD CONSTRAINT "benefits_benefitTypeId_fkey" FOREIGN KEY ("benefitTypeId") REFERENCES "benefit_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "benefits" ADD CONSTRAINT "benefits_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "donors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
