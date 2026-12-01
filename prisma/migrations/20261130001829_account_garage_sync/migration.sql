-- AlterTable
ALTER TABLE "cars" ADD COLUMN     "data" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "service_records" ADD COLUMN     "data" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "garageRevision" INTEGER NOT NULL DEFAULT 0;
