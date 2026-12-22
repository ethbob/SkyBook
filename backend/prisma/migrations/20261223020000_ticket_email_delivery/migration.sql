CREATE TYPE "TicketEmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

ALTER TABLE "bookings"
ADD COLUMN "ticketEmailStatus" "TicketEmailStatus",
ADD COLUMN "ticketEmailFirstAttemptAt" TIMESTAMPTZ(3),
ADD COLUMN "ticketEmailLastAttemptAt" TIMESTAMPTZ(3);

CREATE INDEX "bookings_ticketEmailStatus_ticketEmailLastAttemptAt_idx"
  ON "bookings"("ticketEmailStatus", "ticketEmailLastAttemptAt");
