# Audit du système de documentation EFLEX

Date : 31 décembre 2026 — comparaison aux standards des « grands du domaine »
(Stripe, Vercel, Supabase, GitLab, AWS, Cloudflare) et inventaire des écarts
de A à Z.

## 1. État des lieux

| Surface | Emplacement | Techno | Cible |
|---|---|---|---|
| Documentation interne | `docs/` (320 fichiers) | Markdown | Équipe EFLEX |
| Documentation publique | `docs-site/` (Astro Starlight, ~15 pages) | MDX/MD | Utilisateurs EFLEX (`docs.eflex.app`) |
| Référentiel architecture | `docs/architecture/eflex/` | Markdown | Équipe |
| ADR | `docs/adr/` (20 ADR) | Markdown | Équipe |
| Référence API | (aucune générée) | — | Externe/interne |

Forces constatées :
- Séparation interne/public claire (`docs/` vs `docs-site/`).
- ADR numérotés et indexés.
- Runbooks d'exploitation nombreux et détaillés.
- Référentiel architecture en 13 couches + matrice de capacités.

## 2. Comparaison aux standards du domaine

| Critère (standard industrie) | EFLEX | Écart |
|---|---|---|
| Getting started < 5 min | `docs-site/demarrer/` (3 pages) | Partiel — pas de « hello world » déployable en 1 clic |
| Référence API complète (OpenAPI) | Aucune doc API publique | **Manquant** |
| Guides par cas d'usage | 9 guides | Couvre l'essentiel, manque billing/paiements, sauvegardes client, monitoring |
| Troubleshooting structuré | `guides/depannage.md` | Basique, pas de codes d'erreur ni de matrice |
| Changelog / versions | `CHANGELOG.md` à la racine | Non lié à `docs-site` ni aux releases GitHub |
| Recherche full-text | Astro Starlight (Pagefind) | OK côté public |
| i18n | Français uniquement | OK pour la cible, mais pas de stratégie d'ajout de langue |
| Accessibilité doc | Non audité | **Manquant** |
| Exemples de code exécutables | Rares | **Manquant** |
| SDK / client libraries | Aucun | **Manquant** (pas de SDK public) |
| Webhooks documentés | `webhook-m3.1.md` interne | Pas de doc publique des webhooks GitHub/Resend |
| Statut / SLA | `operations/slo.md` interne | Pas de page publique de statut |
| Sécurité (disclosure) | `SECURITY.md` à la racine | Non exposé dans `docs-site` |
| Migration guides | `guides/migration-vercel.md` | Un seul ; manque migration depuis Heroku/Render/Railway |
| Glossaire | `comprendre/glossaire.md` | Présent mais minimal |
| Architecture decision records publics | Internes uniquement | OK (interne) |

## 3. Inventaire des écarts de A à Z

### A — API & intégrations
- A1. Pas de référence OpenAPI/Swagger publique ni interne générée (`/api/*`).
- A2. Pas de documentation des webhooks entrants (GitHub, Resend, Kkiapay, FedaPay) côté public.
- A3. Pas de guide d'intégration CI/CD (GitHub Actions → EFLEX).
- A4. Pas de SDK / client (aucun package npm publié).

### B — Billing & paiements
- B1. Aucun guide public sur les plans, quotas, facturation, paiements (Kkiapay/FedaPay), factures.
- B2. Pas de page « tarification » liée dans la navigation publique (existe mais déliée).
- B3. Pas de doc sur les abonnements, la grâce, le renouvellement.

### C — Configuration & environnement
- C1. `reference/variables-environnement.md` existe mais manque les variables récemment ajoutées (OPS_*, APP_LIMIT_*, COOLIFY_BACKUP_S3_STORAGE_UUID, etc.).
- C2. Pas de matrice « variable → service → défaut ».
- C3. Pas de guide de rotation des secrets côté utilisateur.

### D — Données & bases managées
- D1. Guide `guides/bases-de-donnees.md` existe mais ne couvre pas les sauvegardes/restauration côté client (`client-database-backups.md` est interne).
- D2. Pas de guide public sur les limites (PostgreSQL/Redis managés, tailles).

### E — Exploitation & runbooks
- E1. Runbooks internes nombreux mais pas de version publique (status page).
- E2. Pas de runbook « premier incident » pour les utilisateurs (que faire si le site est down).
- E3. `operations/astreinte-incidents.md` interne uniquement.

### F — Fonctionnalités produit
- F1. Multi-applications (lot C) non documenté côté public.
- F2. Domaines personnalisés : guide existe, mais pas de dépannage DNS/TLS détaillé côté public.
- F3. Monitoring des sites clients non documenté pour l'utilisateur.

### G — Getting started & onboarding
- G1. Pas de tutoriel « déployer en 2 minutes » avec un dépôt d'exemple.
- G2. Pas de checklist de pré-requis (compte GitHub, permissions).
- G3. Pas de vidéo/GIF de démonstration dans la doc (la démo animée est sur la landing uniquement).

### H — Historique & versions
- H1. `CHANGELOG.md` à la racine non intégré à `docs-site`.
- H2. Pas de page « nouveautés / release notes » publique.
- H3. Pas de politique de versioning documentée (semver ?).

### I — Images & assets
- I1. Pas de guide d'optimisation des images (sharp, next/image).
- I2. Pas de doc sur les logos/marque pour les partenaires.

### J — Juridique & conformité
- J1. Pages légales (`conditions`, `confidentialite`, `sous-traitants`) existent dans le portail mais pas dans `docs-site`.
- J2. Pas de page RGPD / DPA publique.

### K — (réservé) — couvert par d'autres sections.

### L — Logs & observabilité
- L1. `guides/journaux-et-redeploiement.md` existe mais ne couvre pas les logs d'exécution (runtime) ni les métriques.
- L2. Pas de guide sur l'interprétation des codes d'erreur.

### M — Migration
- M1. Un seul guide de migration (Vercel). Manque : Heroku, Render, Railway, Netlify, AWS Amplify.
- M2. Pas de guide de migration de base de données (import/export).
- M3. Pas de guide de sortie (export de données, suppression de compte).

### N — Notifications
- N1. Préférences de notification (type × canal) non documentées pour l'utilisateur.
- N2. Pas de guide sur les e-mails transactionnels et la délivrabilité.

### O — Organisation & équipes
- O1. Modèle agence/client documenté en interne mais pas côté public.
- O2. Pas de guide sur la gestion des membres et des rôles (owner/admin/member).
- O3. Pas de guide sur l'impersonation admin (interne, mais utile pour le support).

### P — Performance
- P1. Pas de guide sur l'optimisation des builds (cache, Dockerfile).
- P2. Pas de benchmarks / SLO publics.
- P3. Pas de guide sur les limites de ressources (mémoire, CPU) et comment les ajuster.

### Q — Qualité & tests
- Q1. Pas de guide de contribution (CONTRIBUTING.md existe à la racine ? à vérifier).
- Q2. Pas de doc sur les tests E2E / accessibilité.

### R — Référence & schémas
- R1. `schema/v1.json` (BuildPlan) non exposé dans `docs-site`.
- R2. Pas de référence des frameworks détectés avec leurs commandes générées.
- R3. Pas de doc sur le détecteur (comment il fonctionne, comment l'étendre).

### S — Sécurité
- S1. `SECURITY.md` à la racine non exposé dans `docs-site`.
- S2. Pas de page sur la sécurité des déploiements (compose safety, isolation).
- S3. Pas de guide sur la gestion des secrets et des variables.
- S4. Pas de politique de divulgation de vulnérabilité publique.

### T — Tarification & quotas
- T1. Page tarifs existe mais n'est plus liée dans la navigation publique.
- T2. Pas de doc sur les quotas par plan et le comportement au dépassement.

### U — UX & accessibilité de la doc
- U1. Pas d'audit WCAG de `docs-site`.
- U2. Pas de mode sombre pour la doc (Starlight le supporte).
- U3. Pas de versioning de la doc par version produit.

### V — Vidéos & médias
- V1. Aucune vidéo de démonstration.
- V2. Pas de screenshots annotés dans les guides.

### W — Workflows & automatisation
- W1. Pas de doc sur les webhooks GitHub (configuration, événements).
- W2. Pas de doc sur l'API de redéploiement automatisé.

### X — (réservé)

### Y — (réservé)

### Z — Zéro-downtime & rollback
- Z1. `operations/deployment-rollback.md` interne ; pas de guide public de rollback.
- Z2. Pas de guide sur le blue/green et les déploiements sans interruption.

## 4. Priorités recommandées (par impact/effort)

1. **P0** — Référence API publique (OpenAPI) + page statut + page sécurité.
2. **P1** — Guides billing/paiements, sauvegardes client, migration (Heroku/Render/Railway), rollback public.
3. **P2** — Getting started < 5 min avec dépôt d'exemple, codes d'erreur, glossaire enrichi.
4. **P3** — SDK, vidéos, versioning de la doc, i18n.

## 5. Métriques proposées

- Couverture des endpoints API documentés : 0 % → objectif 100 %.
- Pages `docs-site` : 15 → objectif 40+.
- Temps médian « premier déploiement réussi » : à mesurer (objectif < 10 min).
- Taux de tickets support liés à la doc : à mesurer.

---

Audit réalisé sur la base du dépôt au 31/12/2026. État observé dans le code et
les tests prévaut sur toute vision cible.
EOF
echo done