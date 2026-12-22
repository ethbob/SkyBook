ALTER TABLE "payments" ADD COLUMN "refundRequestedAt" TIMESTAMPTZ(3),
ADD COLUMN "stripeRefundId" TEXT;

CREATE UNIQUE INDEX "payments_stripeRefundId_key" ON "payments"("stripeRefundId");
