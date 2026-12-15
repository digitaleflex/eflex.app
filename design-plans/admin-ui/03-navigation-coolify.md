# Rendre le pilotage Coolify découvrable depuis la navigation d'administration

Written against: 3521b78 (arbre de travail modifié)

## Evidence chain

- Surface: l'ossature `/admin` et toutes ses pages (`components/admin/admin-shell.tsx`).
- Problem: `/admin/coolify` existe (`app/admin/coolify/page.tsx`) et son accès en lecture est accordé à `super_admin` et `exploitation` (`lib/admin-rbac.ts:57-58,74`), mais aucune entrée de `NAV_SECTIONS` n'y mène (`admin-shell.tsx:35-65`). Une recherche `/admin/coolify` dans `portail/src` ne renvoie que la page elle-même et la base d'API de `coolify-control.tsx:20` : aucune page admin ne la lie.
- Design evidence: `admin-shell.tsx` est l'unique owner de la navigation d'administration ; chaque section y énumère ses routes. La section « Plateforme » ne contient aujourd'hui que « Infrastructure ».
- Owner: `portail/src/components/admin/admin-shell.tsx`.
- Scope and affected surfaces: navigation desktop et tiroir mobile (même `NavLinks`), donc les deux rendus.
- Uncertainty: l'icône exacte disponible dans la version installée de `lucide-react`.

## Design decision

Ajouter l'entrée manquante dans la section « Plateforme », après « Infrastructure », avec la permission `admin.coolify.read`. Le filtrage par permission existant (`admin-shell.tsx:80-84`) garantit que seuls les rôles autorisés la voient.

## Reuse

- `NAV_SECTIONS` et `NavLinks` (`components/admin/admin-shell.tsx`).
- `hasAdminPermission`/`adminPermissions` (`lib/admin-rbac.ts`).
- Exemplaire : l'entrée Infrastructure (`admin-shell.tsx:63`).

## Changes

1. `portail/src/components/admin/admin-shell.tsx`
   - Change: importer une icône (`Container` si exportée, sinon `Boxes`), puis ajouter dans la section « Plateforme » :
     `{ label: 'Pilotage Coolify', href: '/admin/coolify', icon: Container, permission: 'admin.coolify.read' }`
     après l'entrée Infrastructure.
   - Preserve: l'ordre des sections, le filtrage par permission, l'état actif (`isActivePath`, `startsWith`), le tiroir mobile.
   - Verify: en `super_admin` et `exploitation`, l'entrée apparaît dans la barre latérale et le tiroir ; en `support` et `finance`, elle n'apparaît pas ; sur `/admin/coolify`, `aria-current="page"` est posé et l'entrée est active.

## Scope

- Inherit: les deux rendus de navigation (desktop et mobile) héritent de l'ajout.
- Verify: `admin-rbac.test.ts` couvre la matrice des permissions ; vérifier que `admin.coolify.read` est bien accordée aux rôles attendus.
- Exclude: aucune route, aucun contenu de page, aucune permission ne change.

## Validation

- Product: un administrateur trouve le pilotage Coolify sans connaître l'URL.
- Interface: `/admin` à 360 px (tiroir) et 1440 px (barre latérale) ; état actif visible sur `/admin/coolify`.
- System: aucune navigation parallèle n'est créée ; l'entrée passe par le même tableau que les autres.
- Repository: `cd portail && npm run typecheck && npm run lint` → aucune erreur ; `pnpm vitest run portail/src/lib/admin-rbac.test.ts` → vert.

## Stop conditions

- Stop si l'icône choisie n'existe pas dans la version installée de `lucide-react` : en choisir une du même jeu, sans changer le reste.
- Stop si un rôle censé voir Coolify ne le voit pas : corriger `admin-rbac.ts` dans un changement séparé, pas en forçant la permission dans la navigation.

## Design documentation

- Aucune : la navigation décrit déjà ses sections ; l'ajout est l'application de la règle existante.
