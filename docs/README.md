# Documentation E-FLEX

Ce dossier contient la documentation **unique** du dépôt E-FLEX. Toutes les documents sont centralisés ici, remplaçant l'ancienne structure séparée `docs-site/`.

La documentation publique précédente sur <https://docs.eflex.app> fait désormais référence à cette centralisation.

Le corpus contient :

- la documentation **E-FLEX courante** (produit en production : portail Next.js + Coolify) ;
- la documentation **historique Axiom** (moteur Go gelé), conservée pour référence ;
- la documentation **CLI npm eflex-cli** nouvellement centralisée.

En cas de doute, l'état observé dans le code et les tests actuels prévaut sur une vision cible.

## Par où commencer

| Besoin | Document |
|---|---|
| Vue d'ensemble du dépôt et commandes | [README](../README.md), [AGENTS.md](../AGENTS.md) |
| Documentation CLI eflex-cli | [eflex-cli/installation.md](/eflex-cli/installation.md) |
| Comprendre l'architecture produit | [Référentiel E-FLEX](architecture/eflex/README.md) |
| Ce qui est réellement livré | [Matrice des capacités](architecture/eflex/20-capability-matrix.md) |
| Ordre de réalisation | [Roadmap E-FLEX](architecture/eflex/19-roadmap.md) |
| Décisions d'architecture | [Index des ADR](adr/README.md) |
| Types de projets détectés | [reference/frameworks.md](/reference/frameworks/) |
| Développement / production | [DEV.md](../DEV.md), [PROD.md](../PROD.md) |
| Historique des versions | [CHANGELOG](../CHANGELOG.md) |
| Politique de sécurité | [SECURITY.md](../SECURITY.md) |

## Référentiel produit E-FLEX

- [Architecture E-FLEX](architecture/eflex/README.md) : vision, contexte, 13 couches, fondations, topologie, flux, roadmap, matrice.
- [Modèle agence / client](architecture/eflex/agency-client-model.md) et [support monorepo](architecture/eflex/monorepo-support.md), [matrice de support](architecture/eflex/support-matrix.md).
- Contrats : [déployabilité du BuildPlan](architecture/eflex/contracts/buildplan-deployability.md), [Build Fleet v1](architecture/eflex/contracts/build-fleet-v1.openapi.yaml).
- Détails du chemin de déploiement : [monorepos et volumes](architecture/deployment-monorepos-volumes.md), [multi-services](architecture/multi-service-deployment.md), [multi-applications](architecture/monorepo-multi-app.md), [capacités de l'API Coolify](architecture/coolify-api-capacites.md).

## Référence

- [Configuration de la plateforme (variables d'environnement)](reference/configuration.md).

## Exploitation

Tous les runbooks sont dans [`operations/`](operations/).

- Déploiement et release : [deployments](operations/deployments.md), [rollback](operations/deployment-rollback.md), [releases](operations/releases.md), [CD](operations/cd-deploy.md), [staging](operations/staging.md), [mise à jour Coolify](operations/mise-a-jour-coolify.md).
- Incidents et astreinte : [astreinte et niveaux d'incident](operations/astreinte-incidents.md), [SLO](operations/slo.md), [plan d'essais staging](operations/plan-essais-staging.md).
- Sauvegardes : [backups portail](operations/backups.md), [bases clientes](operations/client-database-backups.md), [volumes](operations/volumes.md), [séquestre des clés](operations/sequestre-cles.md).
- Données et réseau : [rétention des logs](operations/retention-logs.md), [hygiène de croissance](operations/hygiene-croissance.md), [domaines sans coupure](operations/migration-domaines-sans-coupure.md), [réseau par organisation](operations/reseau-par-organisation.md), [CrowdSec](operations/crowdsec.md), [CSP](operations/csp.md).
- Facturation et clients : [facturation](operations/billing.md), [délivrabilité e-mail](operations/email-deliverabilite.md), [analytics](operations/analytics.md), [suivi des sites d'agences](operations/suivi-sites-agences.md).

## Sécurité, conformité et accessibilité

- [Modèle de menaces du portail](security/portail-threat-model.md), [RBAC admin](security/admin-rbac.md), [rate limiting](security/rate-limiting-portail.md), [rotation des secrets](security/secrets-rotation.md), [politique de passphrase](security/passphrase-policy.md), [audit du 16 novembre 2026](security/audit-2026-11-16.md).
- [Validation des pages légales](legal/validation-pages-legales.md).
- [Audit d'accessibilité](accessibility/audit-wcag.md).

## Décisions d'architecture

[`adr/`](adr/README.md) : 20 ADR numérotés. ADR-0012 fixe le chemin de production actuel (portail + Coolify, Axiom en pause) ; les ADR 0001–0011 relèvent de l'histoire Axiom et de la plateforme sauf remplacement explicite.

## Documentation historique Axiom (gelée)

Ces documents décrivent le sous-système Axiom conservé mais **gelé** ([ADR-0012](adr/0012-eflex-production-coolify-axiom-paused.md), [ADR-0016](adr/0016-axiom-paused-keep-readonly.md)). Ne pas les étendre ni les utiliser comme description du produit actuel sans décision de réouverture :

- [`agents/`](agents/README.md), [`orchestrator/`](orchestrator/README.md) ;
- [`product/`](product/vision.md), [`design/`](design/README.md), [`roadmap/parallel-plan.md`](roadmap/parallel-plan.md) ;
- [`architecture/overview.md`](architecture/overview.md), [`api-contract.md`](architecture/api-contract.md), [`contracts.md`](architecture/contracts.md), [`axiom-yaml.md`](architecture/axiom-yaml.md) ;
- [`axiom-engine.md`](axiom-engine.md), [`cli.md`](cli.md), [`runbook.md`](operations/runbook.md) (runbook du moteur Axiom, pas du portail) ;
- documents de statut intermédiaires (`m12.*`, `webhook-m3.1.md`, `tech-stack-2024-2025.md`).

## Règles de maintenance

1. Un document qui décrit une capacité doit suivre la règle « en place / partiel / à construire / différé » et être mis à jour avec la [matrice des capacités](architecture/eflex/20-capability-matrix.md).
2. Une décision qui change une frontière, un moteur, une donnée persistée ou une frontière de sécurité donne lieu à un ADR.
3. Les liens relatifs sont vérifiés à la main : contrôler les chemins après un déplacement de fichier.
4. Jamais de secret, de donnée client ou de sauvegarde dans ce dossier.
