-- #336 (MIG-5) : expiration des accès d'accompagnement d'agence.
-- Colonne additive et nullable : les membres existants restent permanents.
ALTER TABLE "Member" ADD COLUMN "expiresAt" TIMESTAMP(3);
CREATE INDEX "Member_expiresAt_idx" ON "Member"("expiresAt");
