CREATE TABLE "moderated_catalog_modifications" (
    "id" TEXT NOT NULL,
    "brandSlug" TEXT NOT NULL,
    "brandName" TEXT NOT NULL,
    "modelSlug" TEXT NOT NULL,
    "modelName" TEXT NOT NULL,
    "years" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "attributes" JSONB NOT NULL,
    CONSTRAINT "moderated_catalog_modifications_pkey" PRIMARY KEY ("id")
);
