ALTER TABLE "payments" ADD COLUMN "refundAmount" DECIMAL(12, 2);

-- Preserve the full refunds that were completed or initiated under the previous policy.
UPDATE "payments" SET "refundAmount" = "amount"
WHERE "status" = 'REFUNDED' OR "refundRequestedAt" IS NOT NULL;

ALTER TABLE "payments" ADD CONSTRAINT "payments_refundAmount_range_check"
CHECK ("refundAmount" IS NULL OR ("refundAmount" >= 0 AND "refundAmount" <= "amount"));
