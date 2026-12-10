# Migration vers lesaint — Coolify-first (dossier local)

> **STATUT : MIGRATION TERMINÉE (10/12/2026).** L'ancien VPS `72.61.90.216`
> est décommissionné : tous les enregistrements DNS de `eflex.app` pointent
> vers `lesaint` (`169.58.240.214`). Ne jamais re-créer d'enregistrement vers
> l'ancienne IP ; le wildcard `*.eflex.app` suffit. Audit : `scripts/audit-sites.sh`.
> Les documents ci-dessous sont historiques.
>
> Objectif : simplifier la vie. Tout ce qui tourne encore sur l'ancien VPS est migré **une app à la fois vers Coolify sur lesaint**. Plus de gestion manuelle Traefik/compose à la main après migration.
>
> Serveurs :
> - Ancien : ce VPS (`/home/fantome`, `72.61.90.216`)
> - Nouveau : `lesaint` = `lesaint@100.119.132.45` (`vmi3782410`, publique `169.58.240.214`), accès via `~/.ssh/lesaint_100_119_132_45`

## Contenu

1. `00-inventaire.md` — ce qui reste sur l'ancien, ce qui est déjà sur lesaint.
2. `01-strategie-coolify-first.md` — règles simples : ce qu'on ne fait plus à la main.
3. `02-adaptations-par-app.md` — par projet (hors WordPress pour l'instant) : stack, repo Git, friction Coolify.
4. `03-plan-migration.md` — étapes ordonnées par app : backup -> créer dans Coolify -> env -> restore -> tests -> DNS -> rodage.
5. `04-checklist-validation.md` — validation + rollback.

Voir aussi : `../migration-lesaint-2026-11-25.md` (migration E-FLEX + Coolify déjà faite, wildcard `*.eflex.app` encore vers ancien).
