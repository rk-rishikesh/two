-- After Dark: a chat has a night side, kept apart from the daytime one.
ALTER TABLE "Match" ADD COLUMN "night" TEXT;
ALTER TABLE "Message" ADD COLUMN "dark" BOOLEAN NOT NULL DEFAULT false;
