ALTER TABLE "User"
ADD COLUMN "pincode" TEXT,
ADD COLUMN "signupLatitude" DOUBLE PRECISION,
ADD COLUMN "signupLongitude" DOUBLE PRECISION,
ADD COLUMN "dpdpConsentAt" TIMESTAMP(3);

CREATE TABLE "RegistrationOtp" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegistrationOtp_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RegistrationOtp_email_expiresAt_idx" ON "RegistrationOtp"("email", "expiresAt");
