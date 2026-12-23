CREATE TYPE "RefundEmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

ALTER TABLE "payments"
ADD COLUMN "refundEmailStatus" "RefundEmailStatus",
ADD COLUMN "refundEmailFirstAttemptAt" TIMESTAMPTZ(3),
ADD COLUMN "refundEmailLastAttemptAt" TIMESTAMPTZ(3);

CREATE INDEX "payments_refundEmailStatus_refundEmailLastAttemptAt_idx"
  ON "payments"("refundEmailStatus", "refundEmailLastAttemptAt");
