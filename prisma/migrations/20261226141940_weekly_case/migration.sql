-- CreateTable
CREATE TABLE "TownCase" (
    "week" TEXT NOT NULL,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "title" TEXT NOT NULL DEFAULT '',
    "brief" TEXT NOT NULL DEFAULT '',
    "opening" TEXT NOT NULL DEFAULT '',
    "place" TEXT NOT NULL DEFAULT '',
    "culprit" TEXT NOT NULL DEFAULT '',
    "truth" TEXT NOT NULL DEFAULT '',
    "witnesses" JSONB NOT NULL DEFAULT '[]',
    "sceneId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TownCase_pkey" PRIMARY KEY ("week")
);

-- CreateTable
CREATE TABLE "CaseQuestion" (
    "id" UUID NOT NULL,
    "week" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "who" TEXT NOT NULL,
    "nth" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaseQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseGuess" (
    "week" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "nth" INTEGER NOT NULL,
    "who" TEXT NOT NULL,
    "right" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaseGuess_pkey" PRIMARY KEY ("week","userId","nth")
);

-- CreateIndex
CREATE INDEX "CaseQuestion_createdAt_idx" ON "CaseQuestion"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CaseQuestion_week_userId_who_nth_key" ON "CaseQuestion"("week", "userId", "who", "nth");

-- AddForeignKey
ALTER TABLE "CaseQuestion" ADD CONSTRAINT "CaseQuestion_week_fkey" FOREIGN KEY ("week") REFERENCES "TownCase"("week") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseQuestion" ADD CONSTRAINT "CaseQuestion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseGuess" ADD CONSTRAINT "CaseGuess_week_fkey" FOREIGN KEY ("week") REFERENCES "TownCase"("week") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseGuess" ADD CONSTRAINT "CaseGuess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
