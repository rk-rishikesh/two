-- After Dark has people of its own, so a chat no longer has a night side.
ALTER TYPE "SpiritOrigin" ADD VALUE 'NIGHT';
DELETE FROM "Message" WHERE "dark";
ALTER TABLE "Message" DROP COLUMN "dark";
ALTER TABLE "Match" DROP COLUMN "night";
