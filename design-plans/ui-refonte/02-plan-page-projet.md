# Refonte de l'écran pilote `/dashboard/projects/[id]`

Écrit contre : `31d66ed` (`main`, 2026-12-01).
Issu de : `design-plans/ui-refonte/00-audit-page-projet.md` (constats 1 à 3).
Ce plan est autonome : il ne suppose aucun contexte d'audit.

## Evidence chain

- **Surface** : `/dashboard/projects/[id]` — en-tête, `ProjectTabsNav`, bannières de situation, onglet « Vue d'ensemble », onglet « Déploiements ».
- **Problème** : trois écarts vérifiés entre ce que la page affiche et ce que ses documents/owners prescrivent (voir constats ci-dessous).
- **Preuve de design** :
  - `AGENTS.md` § « Design system & UI » (libellés français).
  - `app/dashboard/projects/[id]/page.tsx:63` (action prioritaire : « même emplacement et même style quel que soit l'état »).
  - `components/ui/button.tsx:5` (`primary: 'bg-primary text-primary-foreground …'`).
  - `components/dashboard/section.tsx:19-23` (`SectionCard` « même en-tête partout » sur les pages projet).
- **Owners** : `lib/project-tabs.ts`, `components/link-button.tsx` + `components/ui/button.tsx`, `components/dashboard/section.tsx`.
- **Portée et surfaces affectées** : `lib/project-tabs.ts`, `app/dashboard/projects/[id]/page.tsx`, `components/project/project-situation-banners.tsx`, `components/project/project-overview-tab.tsx`.
- **Incertitude** : aucune sur les constats 1 et 2. Constat 3 : la section repliable doit rester repliable ; le plan aligne l'en-tête sans retirer le comportement.

## Design decision

1. **Un seul mot pour la fonction** : « Journaux » (français) dans la navigation, comme partout ailleurs dans la page.
2. **Une seule apparence d'action primaire** : le variant `primary` de `Button`/`LinkButton` (bleu de marque), y compris pour les liens « Voir le site » et « Paramètres » de l'emplacement d'action prioritaire et pour les liens des bannières.
3. **Un seul en-tête de section** : la section repliable « Surveillance et ressources » reprend l'échelle de l'en-tête `SectionCard` (`h2` `text-sm`, icône `text-primary`, description `text-xs`) sans perdre son repli.

## Reuse

- `LinkButton` (`components/link-button.tsx`) — applique `buttonClasses({ variant, size })`, préserve la sémantique de lien.
- `buttonVariants.primary` / `buttonSizes.sm` (`components/ui/button.tsx`).
- `SectionCard` (`components/dashboard/section.tsx`) comme référence de l'échelle de titre.
- Exemplaires de `LinkButton` en production : `app/dashboard/activity/page.tsx:14`, `components/dashboard/onboarding.tsx`, `app/admin/projects/page.tsx`.
- Aucune nouvelle primitive n'est nécessaire.

## Changes

1. `portail/src/lib/project-tabs.ts`
   - Change : entrée `logs` → `label: 'Journaux'`, `short: 'Journaux'`. `id` et `projectTabHref` inchangés (`?tab=logs`).
   - Preserve : `PROJECT_MAIN_TABS`/`PROJECT_ADVANCED_TABS`, `resolveProjectTab`, l'URL canonique.
   - Verify : l'onglet affiche « Journaux » à 360 px et à 1440 px ; `?tab=logs` reste résolu ; les liens profonds (`projectTabHref(..., 'logs')`) continuent de fonctionner.

2. `portail/app/dashboard/projects/[id]/page.tsx`
   - Change : remplacer les deux rendus `primaryLinkClass` (`:71` lien externe, `:79` `Link`) par `LinkButton variant="primary" size="sm"` en conservant les icônes, `target`/`rel` et le texte `sr-only` « (nouvel onglet) » ; supprimer la constante `primaryLinkClass` (`:56-57`).
   - Preserve : `PrimaryAction` (même emplacement, un seul rendu par état), `secondaryLinkClass`, `ghostLinkClass`, `RedeployButton variant="primary"` pour `deploy`/`redeploy`.
   - Verify : pour un projet `live`, l'action prioritaire « Voir le site » a le même fond que « Redéployer » l'a pour un projet `failed` ; focus visible, cible ≥ 44 px, pas de débordement à 360 px.

3. `portail/app/dashboard/projects/[id]/page.tsx` (chapô) et `portail/src/components/project/project-situation-banners.tsx`
   - Change : dans les bannières, remplacer le `<Link className={primaryLinkClass}>` (`:40`, `:60`) par `LinkButton variant="primary" size="sm"` ; supprimer la constante `primaryLinkClass` (`:11-12`).
   - Preserve : `Notice` et ses `tone`, l'ordre des actions (journaux puis redéploiement), le libellé conditionnel.
   - Verify : la bannière d'échec affiche deux boutons de même hauteur, la primaire en bleu ; celle d'« en cours » aussi.

4. `portail/src/components/project/project-overview-tab.tsx`
   - Change : dans `<details>` « Surveillance et ressources » (`:254-267`), aligner le titre sur l'échelle `SectionCard` : `h2` (`text-sm font-semibold`) au lieu du `<p className="… text-base font-semibold">`, icône `text-primary`, description en `text-xs`, en-tête séparé du corps par `border-b border-border`.
   - Preserve : l'élément `<details>` et son `open={deployed}`, l'indicateur « Afficher / Masquer » (`group-open:hidden` / `group-open:inline`), le contenu (`SiteMonitoringPanel`, `ProjectMetrics`, message d'attente).
   - Verify : les trois titres de section de la vue d'ensemble ont la même taille ; le repli fonctionne au clavier (`summary` focusable) et le titre reste un `h2` dans l'ordre des titres.

## Scope

- **Hérite** : toute page qui affiche les onglets projet (navigation partagée), les bannières de situation, l'onglet Vue d'ensemble.
- **Vérifier** : `/dashboard/projects/[id]?tab=deployments`, `?tab=variables`, `/dashboard/projects/[id]/settings` (lien retour et en-tête non modifiés), `e2e/a11y.spec.ts` (routes projet déjà couvertes, `:268-272`).
- **Exclure** : `secondaryLinkClass`, `ghostLinkClass`, `smallLinkClass` (leur unification dépend du lot 1 du roadmap), `SettingsSection`, la feuille de style, les tokens, `RedeployButton`.

## Validation

- **Produit** : ouvrir un projet `live` puis un projet `failed` ; l'action prioritaire garde la même apparence bleue ; l'onglet s'appelle « Journaux » ; les journaux s'ouvrent depuis la bannière.
- **Interface** : 360 / 768 / 1440 px, thème clair ; navigation clavier complète (Tab + Enter) sur l'onglet, l'action prioritaire, la bannière et le `summary` de la section repliable ; zoom 200 %.
- **Système** : aucun nouveau composant, aucune constante de classes de bouton dans les deux fichiers ; `LinkButton` partout où une action primaire est un lien.
- **Dépôt** :
  - `pnpm test` → vert (dont `portail/src/lib/design-rules.test.ts`) ;
  - `cd portail && npm run lint` → 0 avertissement ;
  - `cd portail && npm run typecheck` → vert ;
  - `cd portail && npm run build` → vert ;
  - `cd portail && npx playwright test e2e/a11y.spec.ts` → 0 violation serious/critical.

## Stop conditions

- **Arrêter si** `LinkButton size="sm"` ne reproduit pas la hauteur attendue dans l'en-tête (la classe actuelle force `h-9` et `[@media(pointer:coarse)]:h-11`) : dans ce cas, ouvrir une décision sur `buttonSizes.sm` au lieu d'ajouter une exception locale.
- **Arrêter si** le libellé « Journaux » casse la barre d'onglets à 360 px : traiter par un `short` différent, pas par un retour à l'anglais.
- **Arrêter si** l'alignement de l'en-tête repliable exige de supprimer le repli : le comportement prime, remonter la question au lot 0.

## Design documentation

- Après acceptation et validation, consigner dans l'ADR UI du lot 0 :
  - « la fonction est nommée *journaux* dans toute l'interface ; l'identifiant technique reste `logs` » ;
  - « toute action primaire, lien ou bouton, utilise le variant `primary` via `Button`/`LinkButton` » ;
  - « les titres de section des pages projet suivent l'échelle `SectionCard`, y compris dans une section repliable ».
- Corriger au passage la mention du thème sombre dans `AGENTS.md` **si et seulement si** le lot 0 tranche en ce sens (question ouverte n° 1 de l'audit).
