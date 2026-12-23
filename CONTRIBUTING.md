# Contribuer à E-FLEX

Merci de votre intérêt. Ce document complète [AGENTS.md](AGENTS.md) pour les contributeurs externes et les nouveaux arrivants.

## Avant de commencer

1. Lire [AGENTS.md](AGENTS.md) (commandes, règles de contribution, architecture).
2. Lire le référentiel E-FLEX : [docs/architecture/eflex/README.md](docs/architecture/eflex/README.md), notamment ADR-0012 (chemin de production : portail + Coolify, Axiom gelé).
3. Vérifier l'état du code et des flags avant d'affirmer qu'une capacité est livrée ; la [matrice des capacités](docs/architecture/eflex/20-capability-matrix.md) fait foi.

## Environnement de développement

```bash
pnpm install
cp .env.example .env   # puis adapter les valeurs
docker compose -f docker-compose.dev.yml up -d   # Postgres, Redis, MinIO
cd portail && npm install && npm run dev
```

Voir [DEV.md](DEV.md) pour les détails.

## Règles de contribution

1. **Une décision significative = un ADR.** Toute modification de frontière, de moteur, de persistance, de sécurité ou de contrat passe par un ADR dans `docs/adr/`.
2. **Isolation tenant.** Toute nouvelle route API doit appliquer `resolveOrganization(session)` et avoir des tests associés.
3. **Pas de secret dans Git.** `.env`, `.env.prod`, backups et données clients sont ignorés.
4. **Mise à jour de la matrice des capacités** après chaque livraison vérifiée.
5. **Langue.** Les chaînes utilisateur du détecteur sont en français ; les messages du portail sont en français.
6. **Tests.** `pnpm test`, `pnpm typecheck`, et pour le portail `npm run lint` et `npm run typecheck`. La CI exécute aussi `next build`.
7. **Liens.** Vérifier les liens Markdown avec `bash scripts/check-doc-links.sh`.

## Branches et commits

- Branches : `feature/…`, `fix/…`, `docs/…`, préfixées par le numéro d'issue quand applicable.
- Commits en [Conventional Commits](https://www.conventionalcommits.org/) (release-please génère le changelog et les versions).
- Une PR = un sujet cohérent. Lier l'issue correspondante.

## Pull requests

- Décrire le changement, les tests exécutés et les preuves (staging, capture).
- Pour une capacité nouvelle : mettre à jour la matrice des capacités et la documentation.
- Pour une route nouvelle : l'ajouter au manifeste d'isolation tenant (`api-tenant-isolation.integration.test.ts`).

## Ce qui est hors périmètre

Axiom (Go), Kubernetes, multi-cloud et multi-région sont gelés/différés (ADR-0012). Ne pas les étendre sans nouvel ADR et des preuves de production.

## Contact

Ouvrir une issue sur le dépôt. Pour une vulnérabilité, voir [SECURITY.md](SECURITY.md).