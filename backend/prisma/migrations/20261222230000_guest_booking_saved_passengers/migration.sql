ALTER TABLE "bookings" ALTER COLUMN "userId" DROP NOT NULL,
ADD COLUMN "guestEmail" TEXT,
ADD COLUMN "guestAccessTokenHash" TEXT;

CREATE UNIQUE INDEX "bookings_guestAccessTokenHash_key" ON "bookings"("guestAccessTokenHash");

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_owner_check"
CHECK (("userId" IS NOT NULL AND "guestEmail" IS NULL AND "guestAccessTokenHash" IS NULL)
    OR ("userId" IS NULL AND "guestEmail" IS NOT NULL AND "guestAccessTokenHash" IS NOT NULL));

CREATE TABLE "saved_passengers" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER NOT NULL,
  "label" TEXT,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "birthDate" DATE NOT NULL,
  "passportNumber" TEXT NOT NULL,
  "nationality" TEXT NOT NULL,
  "passportExpiryDate" DATE NOT NULL,
  CONSTRAINT "saved_passengers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "saved_passengers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "saved_passengers_userId_idx" ON "saved_passengers"("userId");
