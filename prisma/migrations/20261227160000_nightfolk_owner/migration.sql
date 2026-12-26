-- The people of After Dark belong to everybody, like those of the town. On its own, because a
-- new enum value cannot be used in the migration that adds it.
ALTER TABLE "Spirit" DROP CONSTRAINT "Spirit_owned";
ALTER TABLE "Spirit" ADD CONSTRAINT "Spirit_owned" CHECK (("origin" IN ('TOWN', 'NIGHT')) = ("ownerId" IS NULL));
