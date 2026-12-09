-- Données (DBaaS) : exposition publique opt-in d'une base managée.
-- Additif uniquement (colonnes nullable ou avec défaut) : aucune donnée existante touchée.
ALTER TABLE "ProjectDatabase" ADD COLUMN "publicExposed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ProjectDatabase" ADD COLUMN "publicPort" INTEGER;
ALTER TABLE "ProjectDatabase" ADD COLUMN "publicHost" TEXT;
