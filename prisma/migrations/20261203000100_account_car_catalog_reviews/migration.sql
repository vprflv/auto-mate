ALTER TABLE "cars" ADD COLUMN "catalogReviewRequestedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX "cars_catalogReviewRequestedAt_id_idx" ON "cars"("catalogReviewRequestedAt", "id");
