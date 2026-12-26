-- CreateTable
CREATE TABLE "LlmCall" (
    "id" UUID NOT NULL,
    "job" TEXT NOT NULL,
    "subject" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "error" TEXT,
    "firstMs" INTEGER,
    "tookMs" INTEGER NOT NULL,
    "inputTokens" INTEGER NOT NULL,
    "outputTokens" INTEGER NOT NULL,
    "usd" DOUBLE PRECISION,
    "isEstimate" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LlmCall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LlmSpend" (
    "day" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "usd" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "LlmSpend_pkey" PRIMARY KEY ("day","scope")
);

-- CreateIndex
CREATE INDEX "LlmCall_subject_idx" ON "LlmCall"("subject");

-- CreateIndex
CREATE INDEX "LlmCall_createdAt_idx" ON "LlmCall"("createdAt");
