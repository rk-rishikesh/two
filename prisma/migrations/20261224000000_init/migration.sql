-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "District" AS ENUM ('CORNER', 'OBSERVATORY');

-- CreateEnum
CREATE TYPE "ChatFormat" AS ENUM ('MESSENGER', 'CARDS');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('WOMAN', 'MAN', 'NON_BINARY');

-- CreateEnum
CREATE TYPE "SpiritOrigin" AS ENUM ('TOWN', 'MADE', 'TWIN', 'ARRIVAL');

-- CreateEnum
CREATE TYPE "AccountKind" AS ENUM ('GUEST', 'EMAIL', 'WALLET');

-- CreateEnum
CREATE TYPE "WalletChain" AS ENUM ('BASE', 'SOLANA');

-- CreateEnum
CREATE TYPE "SnapKind" AS ENUM ('STORY', 'POOL', 'GENERATED');

-- CreateEnum
CREATE TYPE "SnapStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('USER', 'SPIRIT');

-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('TEXT', 'SNAP', 'VOICE', 'CARDS');

-- CreateEnum
CREATE TYPE "MatchEvent" AS ENUM ('BONDED', 'SNAP_OPENED', 'VOICE_PLAYED', 'CHAT_OPENED', 'CHAT_SENT', 'SNAP_SENT');

-- CreateEnum
CREATE TYPE "VaultKind" AS ENUM ('SNAP', 'LORE');

-- CreateEnum
CREATE TYPE "CreditReason" AS ENUM ('WELCOME', 'PURCHASE', 'SNAP_REQUEST', 'REFUND', 'MESSAGES');

-- CreateEnum
CREATE TYPE "SafetyCategory" AS ENUM ('MINORS', 'REAL_PERSON', 'SELF_HARM');

-- CreateEnum
CREATE TYPE "SafetyDirection" AS ENUM ('INPUT', 'OUTPUT');

-- CreateEnum
CREATE TYPE "StoryStatus" AS ENUM ('MAKING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "kind" "AccountKind" NOT NULL DEFAULT 'GUEST',
    "email" TEXT,
    "walletAddress" TEXT,
    "walletChain" "WalletChain",
    "credits" INTEGER NOT NULL DEFAULT 0,
    "timezone" TEXT,
    "ageConfirmedAt" TIMESTAMP(3) NOT NULL,
    "gender" "Gender",
    "meets" "Gender"[] DEFAULT ARRAY[]::"Gender"[],
    "vibes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "intents" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tasteAt" TIMESTAMP(3),
    "chatDay" TEXT,
    "chatUsed" INTEGER NOT NULL DEFAULT 0,
    "paidMessages" INTEGER NOT NULL DEFAULT 0,
    "textsFirst" BOOLEAN NOT NULL DEFAULT true,
    "minorsStrikes" INTEGER NOT NULL DEFAULT 0,
    "lockedAt" TIMESTAMP(3),
    "seenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Spirit" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "age" INTEGER NOT NULL,
    "gender" "Gender" NOT NULL,
    "tagline" TEXT NOT NULL,
    "district" "District" NOT NULL,
    "vibeTags" TEXT[],
    "vibes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "intents" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "format" "ChatFormat" NOT NULL DEFAULT 'MESSENGER',
    "deck" TEXT,
    "quickReplies" TEXT[],
    "accent" TEXT NOT NULL,
    "accentAlt" TEXT NOT NULL,
    "avatarUrl" TEXT NOT NULL,
    "teaserSnapUrl" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "greeting" TEXT NOT NULL,
    "voiceLine" TEXT NOT NULL,
    "voicePitch" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "voiceRate" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "voiceUrl" TEXT,
    "voiceMs" INTEGER,
    "systemPrompt" TEXT NOT NULL,
    "look" TEXT NOT NULL,
    "mapX" DOUBLE PRECISION NOT NULL,
    "mapY" DOUBLE PRECISION NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "origin" "SpiritOrigin" NOT NULL DEFAULT 'TOWN',
    "ownerId" UUID,
    "dna" JSONB,
    "routine" JSONB,
    "voice" TEXT,
    "face" INTEGER NOT NULL DEFAULT 0,
    "makingAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Spirit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Match" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "spiritId" UUID NOT NULL,
    "streakCount" INTEGER NOT NULL DEFAULT 0,
    "streakDay" TEXT,
    "lastEvent" "MatchEvent" NOT NULL DEFAULT 'BONDED',
    "lastEventAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saidAt" TIMESTAMP(3),
    "textedAt" TIMESTAMP(3),
    "closeness" INTEGER NOT NULL DEFAULT 0,
    "closeDay" TEXT,
    "closeDone" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Introduction" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "byId" UUID NOT NULL,
    "spiritId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Introduction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Snap" (
    "id" UUID NOT NULL,
    "spiritId" UUID NOT NULL,
    "ownerId" UUID,
    "kind" "SnapKind" NOT NULL,
    "status" "SnapStatus" NOT NULL DEFAULT 'READY',
    "caption" TEXT NOT NULL,
    "mediaKey" TEXT,
    "blurredUrl" TEXT,
    "durationMs" INTEGER NOT NULL DEFAULT 8000,
    "vibe" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Snap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "role" "MessageRole" NOT NULL,
    "kind" "MessageKind" NOT NULL DEFAULT 'TEXT',
    "text" TEXT,
    "snapId" UUID,
    "cards" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "offer" TEXT,
    "reaction" TEXT,
    "openedAt" TIMESTAMP(3),
    "savedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoiceNote" (
    "messageId" UUID NOT NULL,
    "audio" BYTEA NOT NULL,
    "ms" INTEGER NOT NULL,

    CONSTRAINT "VoiceNote_pkey" PRIMARY KEY ("messageId")
);

-- CreateTable
CREATE TABLE "VaultItem" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "spiritId" UUID NOT NULL,
    "kind" "VaultKind" NOT NULL,
    "snapId" UUID,
    "messageId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VaultItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditTransaction" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" "CreditReason" NOT NULL,
    "ref" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SafetyEvent" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "category" "SafetyCategory" NOT NULL,
    "direction" "SafetyDirection" NOT NULL,
    "rule" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SafetyEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthChallenge" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "secretHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateBucket" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RateBucket_pkey" PRIMARY KEY ("key","windowStart")
);

-- CreateTable
CREATE TABLE "Story" (
    "id" UUID NOT NULL,
    "spiritId" UUID NOT NULL,
    "userId" UUID,
    "scope" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "status" "StoryStatus" NOT NULL DEFAULT 'MAKING',
    "shot" TEXT,
    "caption" TEXT,
    "mediaKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TownScene" (
    "id" UUID NOT NULL,
    "day" TEXT NOT NULL,
    "hour" INTEGER NOT NULL,
    "seat" INTEGER NOT NULL,
    "place" TEXT NOT NULL,
    "who" TEXT[],
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "lines" JSONB NOT NULL DEFAULT '[]',
    "happened" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL DEFAULT '',
    "plotId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TownScene_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TownTie" (
    "a" TEXT NOT NULL,
    "b" TEXT NOT NULL,
    "warmth" INTEGER NOT NULL,
    "note" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TownTie_pkey" PRIMARY KEY ("a","b")
);

-- CreateTable
CREATE TABLE "TownPlan" (
    "id" UUID NOT NULL,
    "day" TEXT NOT NULL,
    "part" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "who" TEXT[],
    "what" TEXT NOT NULL,
    "plotId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TownPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TownPaper" (
    "day" TEXT NOT NULL,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "headline" TEXT NOT NULL DEFAULT '',
    "lead" TEXT NOT NULL DEFAULT '',
    "items" JSONB NOT NULL DEFAULT '[]',
    "question" TEXT NOT NULL DEFAULT '',
    "choices" TEXT[],
    "about" TEXT[],
    "decided" INTEGER,
    "sceneId" UUID,
    "plotId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TownPaper_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "TownBulletin" (
    "day" TEXT NOT NULL,
    "hour" INTEGER NOT NULL,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "parts" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TownBulletin_pkey" PRIMARY KEY ("day","hour")
);

-- CreateTable
CREATE TABLE "TownVoice" (
    "day" TEXT NOT NULL,
    "hour" INTEGER NOT NULL,
    "part" INTEGER NOT NULL,
    "audio" BYTEA NOT NULL,
    "ms" INTEGER NOT NULL,

    CONSTRAINT "TownVoice_pkey" PRIMARY KEY ("day","hour","part")
);

-- CreateTable
CREATE TABLE "TownVote" (
    "day" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "choice" INTEGER NOT NULL,

    CONSTRAINT "TownVote_pkey" PRIMARY KEY ("day","userId")
);

-- CreateTable
CREATE TABLE "TownTable" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "sceneId" UUID,
    "planId" UUID,
    "day" TEXT NOT NULL,
    "part" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "who" TEXT[],
    "joinedAt" TIMESTAMP(3),
    "spokeAt" TIMESTAMP(3),
    "via" TEXT,
    "choices" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "over" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TownTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TableLine" (
    "id" UUID NOT NULL,
    "seq" SERIAL NOT NULL,
    "tableId" UUID NOT NULL,
    "who" TEXT,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TableLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TownPlot" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "who" TEXT[],
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "title" TEXT NOT NULL DEFAULT '',
    "premise" TEXT NOT NULL DEFAULT '',
    "chapters" JSONB NOT NULL DEFAULT '[]',
    "question" TEXT NOT NULL DEFAULT '',
    "choices" TEXT[],
    "endings" JSONB NOT NULL DEFAULT '[]',
    "step" INTEGER NOT NULL DEFAULT 0,
    "nextDay" TEXT,
    "nextPart" TEXT,
    "claimedAt" TIMESTAMP(3),
    "decided" INTEGER,
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TownPlot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_walletChain_walletAddress_key" ON "User"("walletChain", "walletAddress");

-- CreateIndex
CREATE UNIQUE INDEX "Spirit_slug_key" ON "Spirit"("slug");

-- CreateIndex
CREATE INDEX "Spirit_ownerId_idx" ON "Spirit"("ownerId");

-- CreateIndex
CREATE INDEX "Match_saidAt_idx" ON "Match"("saidAt");

-- CreateIndex
CREATE UNIQUE INDEX "Match_userId_spiritId_key" ON "Match"("userId", "spiritId");

-- CreateIndex
CREATE UNIQUE INDEX "Introduction_userId_spiritId_key" ON "Introduction"("userId", "spiritId");

-- CreateIndex
CREATE INDEX "Snap_spiritId_kind_idx" ON "Snap"("spiritId", "kind");

-- CreateIndex
CREATE INDEX "Message_matchId_createdAt_idx" ON "Message"("matchId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "VaultItem_messageId_key" ON "VaultItem"("messageId");

-- CreateIndex
CREATE INDEX "VaultItem_userId_createdAt_idx" ON "VaultItem"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "VaultItem_userId_snapId_key" ON "VaultItem"("userId", "snapId");

-- CreateIndex
CREATE UNIQUE INDEX "CreditTransaction_idempotencyKey_key" ON "CreditTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "CreditTransaction_userId_createdAt_idx" ON "CreditTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SafetyEvent_userId_createdAt_idx" ON "SafetyEvent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AuthChallenge_userId_kind_idx" ON "AuthChallenge"("userId", "kind");

-- CreateIndex
CREATE INDEX "Story_createdAt_idx" ON "Story"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Story_scope_spiritId_slot_key" ON "Story"("scope", "spiritId", "slot");

-- CreateIndex
CREATE INDEX "TownScene_createdAt_idx" ON "TownScene"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TownScene_day_hour_seat_key" ON "TownScene"("day", "hour", "seat");

-- CreateIndex
CREATE INDEX "TownPlan_day_idx" ON "TownPlan"("day");

-- CreateIndex
CREATE UNIQUE INDEX "TownTable_userId_key_key" ON "TownTable"("userId", "key");

-- CreateIndex
CREATE INDEX "TableLine_tableId_seq_idx" ON "TableLine"("tableId", "seq");

-- CreateIndex
CREATE INDEX "TownPlot_endedAt_idx" ON "TownPlot"("endedAt");

-- AddForeignKey
ALTER TABLE "Spirit" ADD CONSTRAINT "Spirit_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_spiritId_fkey" FOREIGN KEY ("spiritId") REFERENCES "Spirit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Introduction" ADD CONSTRAINT "Introduction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Introduction" ADD CONSTRAINT "Introduction_byId_fkey" FOREIGN KEY ("byId") REFERENCES "Spirit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Introduction" ADD CONSTRAINT "Introduction_spiritId_fkey" FOREIGN KEY ("spiritId") REFERENCES "Spirit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Snap" ADD CONSTRAINT "Snap_spiritId_fkey" FOREIGN KEY ("spiritId") REFERENCES "Spirit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Snap" ADD CONSTRAINT "Snap_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_snapId_fkey" FOREIGN KEY ("snapId") REFERENCES "Snap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceNote" ADD CONSTRAINT "VoiceNote_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultItem" ADD CONSTRAINT "VaultItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultItem" ADD CONSTRAINT "VaultItem_spiritId_fkey" FOREIGN KEY ("spiritId") REFERENCES "Spirit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultItem" ADD CONSTRAINT "VaultItem_snapId_fkey" FOREIGN KEY ("snapId") REFERENCES "Snap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultItem" ADD CONSTRAINT "VaultItem_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuthChallenge" ADD CONSTRAINT "AuthChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_spiritId_fkey" FOREIGN KEY ("spiritId") REFERENCES "Spirit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TownVoice" ADD CONSTRAINT "TownVoice_day_hour_fkey" FOREIGN KEY ("day", "hour") REFERENCES "TownBulletin"("day", "hour") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TownVote" ADD CONSTRAINT "TownVote_day_fkey" FOREIGN KEY ("day") REFERENCES "TownPaper"("day") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TownVote" ADD CONSTRAINT "TownVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TownTable" ADD CONSTRAINT "TownTable_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TableLine" ADD CONSTRAINT "TableLine_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "TownTable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Someone made for one person belongs to them, and nobody in town is under 18, whatever the code says.
ALTER TABLE "Spirit" ADD CONSTRAINT "Spirit_owned" CHECK (("origin" = 'TOWN') = ("ownerId" IS NULL));
ALTER TABLE "Spirit" ADD CONSTRAINT "Spirit_adult" CHECK ("age" >= 18);
