# Aligner les pages d'administration sur les primitives partagées

Written against: 3521b78 (arbre de travail modifié)

## Evidence chain

- Surface: `/admin/projects`, `/admin/monitoring`, `/admin/deployments/[id]`, `/admin/projects/[id]`, `/admin/coolify`.
- Problem: cinq pages réimplémentent à la main ce que des primitives possèdent déjà.
  - `app/admin/projects/page.tsx:145-178` : `<input>`, `<select>` et `<button>` natifs stylés à la main ; `307-327` : pagination « ← Précédent / Page X sur Y / Suivant → » maison.
  - `app/admin/monitoring/page.tsx:61-74` : trois cartes d'indicateurs en `Card`/`CardHeader`/`CardContent` bruts (`text-2xl font-semibold`).
  - `app/admin/deployments/[id]/page.tsx:95-113`, `app/admin/coolify/page.tsx:12-26`, `app/admin/projects/[id]/page.tsx:102-137` : en-têtes de page écrits à la main.
- Design evidence: ADR-0019 §2 (toute action passe par `Button`/`LinkButton` ; champ de formulaire par `Field` ; tableau dense par `DataTable`) et §3 (`h1` de page : `font-display text-2xl font-bold tracking-tight`). `components/ui/field.tsx:5-7` se déclare « source unique du rendu label + aide + erreur ». `components/page-header.tsx:14-18` se déclare en-tête commun aux pages console et administration. Les deux `h1` manuels n'ont pas `font-display`.
- Owner: `components/ui/{input,select,button,pagination,stat-card}.tsx`, `components/page-header.tsx`.
- Scope and affected surfaces: les cinq pages listées ; aucun autre écran.
- Uncertainty: `projects/[id]` a une `FrameworkTile` à gauche du titre, que `PageHeader` ne peut pas accueillir comme média. Le plan garde la tuile dans une rangée flex et place `PageHeader` à côté.

## Design decision

Chaque page d'administration compose les mêmes primitives pour le même besoin. Aucune nouvelle primitive : `PageHeader` accepte déjà des `ReactNode` pour `title`, `description` et `actions`.

## Reuse

- `PageHeader` (`components/page-header.tsx`).
- `Input`, `Select`, `Button`, `Pagination`, `StatCard` (`components/ui/*`).
- Exemplaires : `app/admin/users/page.tsx:106-178` (en-tête + formulaire de filtres), `:344` (pagination), `app/admin/organizations/page.tsx:179-210` (rangée de `StatCard`).

## Changes

1. `portail/src/app/admin/projects/page.tsx`
   - Change: importer `Input`, `Select`, `Button`, `Pagination`. Remplacer les contrôles des lignes 145-178 par `<Input id="q" name="q" type="search" label="Rechercher un projet" defaultValue={query.query} placeholder="Nom, slug, dépôt ou domaine" />`, `<Select name="stack" label="Stack" defaultValue={query.stack ?? ''} options={[...]} />` et `<Button type="submit"><Search className="h-4 w-4" aria-hidden="true" />Filtrer</Button>`. Conserver l'`<input type="hidden" name="etat">`. Remplacer les lignes 307-327 par `<Pagination page={page} pages={pages} hrefTemplate={projectsPageHrefTemplate(query)} label="Pagination des projets" />`, avec un helper qui sérialise `etat`, `stack`, `q` puis `page=`.
   - Preserve: noms de paramètres (`etat`, `stack`, `q`, `page`), filtres par liens (118-137), comportement de troncature.
   - Verify: chaque filtre produit la même URL qu'avant ; la pagination a des cibles de 44 px et `aria-current`.

2. `portail/src/app/admin/monitoring/page.tsx`
   - Change: remplacer les lignes 61-74 par trois `StatCard` (`Sites surveillés`, `Incidents ouverts`, `Sites en échec`) avec icônes `Activity`, `AlertTriangle`, `Globe`, une `hint` qui précise le périmètre et un `tone` conditionnel (`critical`/`warning` quand le compte > 0).
   - Preserve: les trois valeurs et leurs libellés.
   - Verify: même échelle de valeur (`text-3xl font-bold`) que les autres pages admin.

3. `portail/src/app/admin/deployments/[id]/page.tsx`
   - Change: remplacer l'en-tête 95-113 par `<PageHeader title={<span className="flex flex-wrap items-center gap-2">Déploiement <StatusPill status={deployment.status} />{active && <Badge variant="warning">Actif</Badge>}</span>} description={...} />`; la description contient le lien projet, l'organisation, l'app et la date relative, et le SHA en `font-mono` sur une seconde ligne.
   - Preserve: le lien retour (90-93), le SHA complet.

4. `portail/src/app/admin/coolify/page.tsx`
   - Change: remplacer le bloc 12-26 par `<PageHeader title="Pilotage Coolify" description={...} />` en gardant les liens vers le journal d'audit et Infrastructure.
   - Preserve: `CoolifyControl`.

5. `portail/src/app/admin/projects/[id]/page.tsx`
   - Change: envelopper la tuile et l'en-tête : `<div className="flex flex-col gap-4 sm:flex-row sm:items-start"><FrameworkTile ... /><PageHeader className="flex-1" title={...} description={...} actions={...} /></div>` avec le nom du projet, `StatusPill`, la description organisation/slug et les liens Dépôt/Site en actions.
   - Preserve: `FrameworkTile` (média de tête), le SHA, les liens externes.

## Scope

- Inherit: aucun composant partagé n'est modifié ; seules les pages changent.
- Verify: les pages voisines (`users`, `audit`, `organizations`) restent inchangées et servent d'exemplaires.
- Exclude: le remplacement massif des `<table>` par `DataTable` (prévu par la séquence Administration de `design-plans/ui-refonte/01-roadmap.md:68`, hors de ce changement).

## Validation

- Product: filtres et pagination des projets fonctionnent comme avant ; les en-têtes disent la même hiérarchie sur toutes les pages.
- Interface: `/admin/projects?etat=failed&stack=nextjs&q=test&page=2`, `/admin/monitoring`, `/admin/deployments/[id]`, `/admin/projects/[id]`, `/admin/coolify` à 360/768/1440 px ; focus clavier visible ; pas de défilement horizontal.
- System: aucun `<input>`, `<select>` ou `<button>` natif stylé à la main ne reste dans `app/admin/**` en dehors de `coolify-control.tsx` (client complexe, traité séparément).
- Repository: `cd portail && npm run typecheck && npm run lint` → aucune erreur.

## Stop conditions

- Stop si `PageHeader` doit changer de signature pour accueillir un cas : étendre `PageHeader` une seule fois, pas réécrire un en-tête local.
- Stop si la pagination par URL ne peut pas exprimer les filtres existants : conserver la pagination maison et ouvrir une décision séparée.

## Design documentation

- Aucune : ADR-0019 couvre déjà la décision ; ces pages rejoignent simplement son périmètre.
