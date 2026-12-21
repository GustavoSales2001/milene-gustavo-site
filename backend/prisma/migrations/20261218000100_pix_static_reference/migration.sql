ALTER TABLE "Payment" ADD COLUMN "reference" TEXT;
CREATE UNIQUE INDEX "Payment_reference_key" ON "Payment"("reference");
