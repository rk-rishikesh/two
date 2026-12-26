-- Asked when someone starts to chat, not at the door.
ALTER TABLE "User" ALTER COLUMN "ageConfirmedAt" DROP NOT NULL;
