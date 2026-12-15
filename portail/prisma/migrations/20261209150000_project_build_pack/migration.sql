-- Constructeur de build choisi par projet (nixpacks|railpack).
-- Additif : colonne nullable, les projets existants gardent le comportement automatique.
ALTER TABLE "Project" ADD COLUMN "buildPack" TEXT;
