-- #337 : premier passage au valide du certificat (durée bascule DNS → TLS).
ALTER TABLE "ProjectDomain" ADD COLUMN "tlsValidAt" TIMESTAMP(3);
