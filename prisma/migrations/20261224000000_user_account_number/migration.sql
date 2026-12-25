BEGIN;

CREATE SEQUENCE "users_accountNumber_seq" AS INTEGER START WITH 1001;

ALTER TABLE "users"
    ADD COLUMN "accountNumber" INTEGER NOT NULL DEFAULT nextval('"users_accountNumber_seq"');

ALTER SEQUENCE "users_accountNumber_seq" OWNED BY "users"."accountNumber";
CREATE UNIQUE INDEX "users_accountNumber_key" ON "users"("accountNumber");

COMMIT;
