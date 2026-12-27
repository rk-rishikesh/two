-- The paper makes way for Murmur. Its daily question goes on as the Conductor's challenge.
ALTER TABLE "TownPaper" RENAME TO "TownTwist";
ALTER TABLE "TownTwist" RENAME CONSTRAINT "TownPaper_pkey" TO "TownTwist_pkey";
ALTER TABLE "TownTwist" RENAME COLUMN "headline" TO "title";
ALTER TABLE "TownTwist" RENAME COLUMN "lead" TO "brief";
ALTER TABLE "TownTwist" DROP COLUMN "items", ADD COLUMN "kind" TEXT NOT NULL DEFAULT '';

CREATE TABLE "TownPost" (
    "id" UUID NOT NULL,
    "key" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'say',
    "parentId" UUID,
    "toId" UUID,
    "author" TEXT,
    "userId" UUID,
    "text" TEXT NOT NULL DEFAULT '',
    "at" INTEGER NOT NULL,
    "lovedBy" TEXT[],
    "about" TEXT[],
    "sceneId" UUID,
    "plotId" UUID,
    "storyId" UUID,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TownPost_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TownHeart" (
    "postId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TownHeart_pkey" PRIMARY KEY ("postId","userId")
);
CREATE TABLE "TownReport" (
    "postId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    CONSTRAINT "TownReport_pkey" PRIMARY KEY ("postId","userId")
);
CREATE TABLE "TownFollow" (
    "userId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    CONSTRAINT "TownFollow_pkey" PRIMARY KEY ("userId","slug")
);
CREATE UNIQUE INDEX "TownPost_key_key" ON "TownPost"("key");
CREATE INDEX "TownPost_parentId_at_idx" ON "TownPost"("parentId", "at");
CREATE INDEX "TownPost_author_at_idx" ON "TownPost"("author", "at");
CREATE INDEX "TownPost_userId_idx" ON "TownPost"("userId");
CREATE INDEX "TownPost_createdAt_idx" ON "TownPost"("createdAt");
ALTER TABLE "TownPost" ADD CONSTRAINT "TownPost_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "TownPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TownPost" ADD CONSTRAINT "TownPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TownHeart" ADD CONSTRAINT "TownHeart_postId_fkey" FOREIGN KEY ("postId") REFERENCES "TownPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TownHeart" ADD CONSTRAINT "TownHeart_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TownReport" ADD CONSTRAINT "TownReport_postId_fkey" FOREIGN KEY ("postId") REFERENCES "TownPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TownReport" ADD CONSTRAINT "TownReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TownFollow" ADD CONSTRAINT "TownFollow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
