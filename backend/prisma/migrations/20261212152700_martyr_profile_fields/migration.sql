-- CreateEnum
CREATE TYPE "PersonStatus" AS ENUM ('MARTYR', 'PRISONER', 'MISSING');

-- CreateEnum
CREATE TYPE "IncomeSource" AS ENUM ('UNEMPLOYED', 'FULL_TIME', 'GOVERNMENT', 'PRIVATE', 'OTHER');

-- CreateEnum
CREATE TYPE "HousingType" AS ENUM ('CONCRETE', 'ZINC', 'TENT');

-- CreateEnum
CREATE TYPE "HousingOwnership" AS ENUM ('OWNED', 'RENTED', 'CAMP');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DocumentKind" ADD VALUE 'PHOTO';
ALTER TYPE "DocumentKind" ADD VALUE 'BIOGRAPHY';

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "title" TEXT;

-- AlterTable
ALTER TABLE "martyrs" ADD COLUMN     "employer" TEXT,
ADD COLUMN     "housingOwnership" "HousingOwnership",
ADD COLUMN     "housingType" "HousingType",
ADD COLUMN     "incomeSource" "IncomeSource",
ADD COLUMN     "personStatus" "PersonStatus" NOT NULL DEFAULT 'MARTYR',
ADD COLUMN     "rank" TEXT;
