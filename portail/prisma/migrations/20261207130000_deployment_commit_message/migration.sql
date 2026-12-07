-- #331 : message du commit déployé, affiché sur la carte projet.
ALTER TABLE "Deployment" ADD COLUMN "commitMessage" TEXT;
