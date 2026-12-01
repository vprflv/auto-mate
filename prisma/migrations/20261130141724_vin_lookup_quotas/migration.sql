-- CreateTable
CREATE TABLE "vin_lookup_quotas" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vin_lookup_quotas_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "vin_lookup_quotas_expiresAt_idx" ON "vin_lookup_quotas"("expiresAt");
