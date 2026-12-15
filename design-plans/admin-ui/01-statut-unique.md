# Un seul vocabulaire et un seul rendu de statut

Written against: 3521b78 (arbre de travail modifié)

## Evidence chain

- Surface: `/admin/deployments`, `/admin/deployments/[id]`, `/admin/projects`, `/admin/projects/[id]`, `/admin/users`, `/admin/organizations`, `/admin/organizations/[id]`, `/admin/payments`, `/admin/support`, `/admin/support/[id]` ; plus les consommateurs de `StatusPill` dans `/dashboard/*` et `components/project/*`.
- Problem: la même clé de statut ne s'affiche pas pareil selon l'écran. `building` = « Build en cours » via `statusInfo` (`lib/project-status.ts:12`) mais « En construction » via `STATUS_LABELS` (`components/ui/status-badge.tsx:19`) et « Construction de l'image » via `lib/deployment-state.ts:60`. `queued` = « En file d'attente » / « En file » / « En file d'attente ». Les deux pages Support dupliquent leurs fonctions `statusVariant`/`priorityVariant` (`support/page.tsx:15-42`, `support/[id]/page.tsx:15-42`).
- Design evidence: ADR-0019, décisions du lot 0 §1 : « `lib/project-status.ts` est l'unique source des libellés d'affichage [...] `lib/deployment-state.ts` [...] ne porte plus de libellés français : `STATUS_LABELS` y est supprimé ». Décision acceptée mais non appliquée.
- Owner: `portail/src/lib/project-status.ts` (libellés), `portail/src/components/ui/status-badge.tsx` (rendu), `portail/src/components/dashboard/status-pill.tsx` (alias de compatibilité).
- Scope and affected surfaces: tous les appelants de `StatusPill` (14 fichiers) et de `StatusBadge` (7 fichiers), les routes API qui importent `STATUS_LABELS` de `deployment-state`, et les deux pages Support.
- Uncertainty: aucune sur l'owner ; la forme visuelle finale est tranchée ci-dessous.

## Design decision

Achever ADR-0019 lot 0 §1 : `statusInfo()` devient la seule source des libellés de déploiement, `StatusBadge` le seul rendu visuel. `StatusPill` reste exporté mais délègue à `StatusBadge`, donc aucun appelant ne change. `STATUS_LABELS` est retiré de `deployment-state.ts`. Les tons du Support rejoignent `lib/support-tickets.ts`.

## Reuse

- `StatusBadge` : `tone`, `label`, `dot`, `title`, `className` (`components/ui/status-badge.tsx`).
- `statusInfo()` : `label`, `tone`, `inProgress` (`lib/project-status.ts`).
- `TimeFr`, `Badge`, `EmptyState` inchangés.
- Exemplaire de `StatusBadge` avec statut connu : `app/admin/users/page.tsx:219`.
- Aucune nouvelle primitive : `StatusBadge` reçoit seulement un emplacement d'icône optionnel.

## Changes

1. `portail/src/components/ui/status-badge.tsx`
   - Change: ajouter `icon?: LucideIcon` et `inProgress?: boolean`. Si `icon` est fourni, rendre l'icône à la place de la pastille, avec `animate-spin motion-reduce:animate-none` quand `inProgress`. Renommer la constante locale `STATUS_LABELS` en `PLATFORM_STATUS_PRESETS` et en retirer les clés déjà possédées par `statusInfo` (`pending`, `queued`, `live`, `failed`, `cancelled`) après vérification qu'aucun appelant ne dépend du preset.
   - Preserve: `tone`, `label`, `dot`, `title`, classes actuelles.
   - Verify: `grep -R "STATUS_LABELS" portail/src` ne renvoie plus de nom ambigu.

2. `portail/src/components/dashboard/status-pill.tsx`
   - Change: réimplémenter le corps avec `statusInfo(status)` puis `<StatusBadge label={info.label} tone={mapTone(info.tone)} icon={...} inProgress={info.inProgress} />`. `mapTone` : `success→success`, `warning→warning`, `danger→destructive`, `neutral→neutral`.
   - Preserve: signature `{ status, className }` et les exports `StatusPill`, `StatusDot`.
   - Verify: les 14 appelants compilent sans modification.

3. `portail/src/lib/deployment-state.ts`
   - Change: supprimer `STATUS_LABELS` (lignes 56-65).
   - Preserve: la machine à états, `isDeploymentStatus`, `isTerminal`, `aggregateDeploymentGroup`.
   - Verify: plus aucune importation de `STATUS_LABELS` depuis ce module.

4. Consommateurs de `STATUS_LABELS`
   - Change: `app/admin/deployments/[id]/page.tsx:14,75`, `app/admin/infrastructure/page.tsx:9,415`, `app/api/deployments/[id]/route.ts:3,46`, `app/api/projects/[id]/deployments/route.ts:5,114`, `lib/project-transfer.ts:19,151`, `lib/project-deployments.ts:5,28` passent par `statusInfo(status).label` (et `statusInfo(...).label.toLowerCase()` pour le transfert).
   - Preserve: le repli sur la valeur brute pour un statut inconnu est déjà assuré par `statusInfo`.
   - Verify: `grep -R "STATUS_LABELS" portail/src` ne renvoie que les presets non-déploiement de `status-badge.tsx`.

5. `portail/src/lib/support-tickets.ts`
   - Change: ajouter `supportStatusTone(value): StatusTone` et `supportPriorityTone(value): StatusTone` avec les mêmes correspondances que les deux fonctions locales actuelles.
   - Preserve: les fonctions `support*Label` existantes.
   - Verify: les deux pages Support importent ces tons et n'ont plus de fonction locale.

6. `portail/src/app/admin/support/page.tsx` et `portail/src/app/admin/support/[id]/page.tsx`
   - Change: supprimer `statusVariant`/`priorityVariant` et leurs imports `BadgeVariant` ; rendre les statuts avec `StatusBadge` (`supportStatusLabel` + `supportStatusTone`) et les priorités avec `StatusBadge` (`supportPriorityLabel` + `supportPriorityTone`).
   - Preserve: colonnes, filtres, actions.
   - Verify: un statut « ouvert » a le même rendu sur les deux pages.

7. `portail/src/app/admin/payments/page.tsx`
   - Change: remplacer la table locale `STATUS_LABEL`/`statusTone` (lignes 18-31) par les presets de paiement de `StatusBadge` ou, à défaut, par des constantes nommées dans `lib/payments.ts`.
   - Preserve: libellés français et remboursements.

## Scope

- Inherit: tous les appelants de `StatusPill` reçoivent le nouveau rendu via l'alias ; toutes les routes API qui importaient `STATUS_LABELS` reçoivent `statusInfo`.
- Verify: `components/project/project-previews-tab.tsx:51` déclare un `StatusBadge` local qui masque l'import partagé ; vérifier qu'il ne crée pas un troisième langage et le remplacer si possible.
- Exclude: les badges de rôle (`admin`, `member`) qui ne sont pas des statuts d'état ; ils gardent un `label`/`tone` explicites.

## Validation

- Product: un même déploiement affiche le même libellé et la même forme dans la file admin, la fiche déploiement et la console client.
- Interface: routes citées à 360, 768 et 1440 px ; les statuts en cours s'animent encore et se figent sous `prefers-reduced-motion` ; aucune information portée par la couleur seule.
- System: une seule fonction produit le rendu visuel d'un statut ; aucune table de libellés de déploiement en double.
- Repository: `cd portail && npm run typecheck && npm run lint` → aucune erreur ; `pnpm test` depuis la racine → tests TS verts.

## Stop conditions

- Stop si un consommateur a besoin d'un libellé de déploiement absent de `statusInfo` : l'ajouter dans `project-status.ts`, jamais dans `deployment-state.ts`.
- Stop si retirer une clé des presets de `StatusBadge` casse un écran : conserver la clé et documenter l'exception.

## Design documentation

- Après acceptation : compléter ADR-0019, décisions du lot 0 §1, avec « `StatusBadge` est l'owner visuel ; `StatusPill` est un alias de compatibilité ; les presets hors déploiement sont nommés `PLATFORM_STATUS_PRESETS` ».
