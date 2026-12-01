# Roadmap — refonte de l'interface du portail

Écrit contre : `31d66ed` (`main`, 2026-12-01).
Périmètre : `portail/` (console authentifiée, pages publiques déjà refondues exclues).
Amont : `design-plans/ui-refonte/00-audit-page-projet.md` (audit de l'écran pilote) et `design-plans/portal-pages-ux-audit.md` (audit antérieur, pistes non exécutées).

## Principe directeur

Ce n'est pas une refonte de la charte. Les tokens, la typographie et les couleurs sont conformes et testés (`design-rules.test.ts`, 0 couleur brute hors terminal). Le travail consiste à **faire converger l'implémentation vers les primitives existantes**, puis à **refondre cinq écrans** avec un plan par écran.

Trois règles pour tous les lots :

1. **Un owner, un usage.** Avant d'ajouter une classe, vérifier que `components/ui/*`, `SectionCard`, `LinkButton` ou `Notice` ne le font pas déjà.
2. **Aucune refonte sans audit de l'écran.** Chaque écran du lot 2 reçoit son propre audit (format `00-audit-page-projet.md`) et son plan avant d'être modifié.
3. **PR par écran, PR par primitive.** Une PR ne mélange jamais un lot structurel et une refonte visuelle.

## Vue d'ensemble

| Lot | Contenu | Dépend de | Effort indicatif | Risque |
|---|---|---|---|---|
| 0 | Décisions et cadre | — | 1–2 j | Nul |
| 1 | Primitives et garde-fous | Lot 0 | 3–5 j | Faible |
| 2 | Cinq écrans, un par un | Lot 1 | 5–8 j | Moyen |
| 3 | États transverses | Lot 1 | 2–3 j | Faible |
| 4 | Mesure et garde-fous durables | Lots 1–3 | 1–2 j | Nul |

Efforts en jours-homme indicatifs, à réajuster après le lot 0.

## Lot 0 — Cadrer avant de toucher au code (1–2 j)

Livrables :

1. Trancher les **5 questions ouvertes** de l'audit (thème sombre, vocabulaire de statut, formats de date, états de chargement, a11y hors périmètre).
2. **ADR UI** (`docs/adr/`) : un seul système de primitives pour le portail, `SectionCard` comme en-tête de section des pages projet, `LinkButton`/`Button` comme seuls propriétaires de l'apparence des actions, `Card` unique (rayon `xl`).
3. **Grille de composition** (1 page, dans l'ADR ou `docs/design/`) : échelle de titres (h1 `text-2xl`, h2 `text-sm` de section, h3 `text-base` de sous-section), densité des listes, largeur de contenu, ordre des actions (une primaire, une secondaire, le reste en fantôme), règle de date.
4. **Inventaire des primitives manquantes** : `Field` (label + aide + erreur), `Alert`/`InlineFeedback` (remplace 55 `role="alert"` dispersés), `DataTable` (19 `<table>` natifs), `Dialog` (0 usage alors qu'il existe), `Tooltip` (0 usage).

Critère de sortie : l'ADR est relu et accepté ; aucune PR de lot 1 avant.

## Lot 1 — Primitives et garde-fous (3–5 j)

Objectif : rendre la bonne façon **la seule façon évidente**.

| Tâche | Fichiers | Critère |
|---|---|---|
| Unifier les en-têtes de section | `components/dashboard/section.tsx`, `components/project-settings.tsx` (`SettingsSection`), `project-overview-tab.tsx` | Un seul rendu de `h2` de section sur la zone projet |
| Actions : `LinkButton` partout | `app/dashboard/projects/[id]/page.tsx` (`primaryLinkClass`, `secondaryLinkClass`, `ghostLinkClass`), `project-situation-banners.tsx`, `project-variables-tab.tsx` (`smallLinkClass`) | Plus de constante de classes de bouton dans les pages |
| `Card` unique | 43 fichiers hors `Card` | Plus aucune carte ad hoc dans les fichiers touchés par les lots 2–3 |
| `Field` (label + aide + erreur) | 32 `<input>` et 24 `<select>` natifs | Aucun champ sans label associé ni message d'erreur relié |
| `Alert`/`InlineFeedback` | 55 `role="alert"` | Un seul composant pour le retour d'action |
| `Dialog` et `Tooltip` | `components/ui/dialog.tsx`, `tooltip.tsx` | Soit utilisés, soit supprimés |
| `DataTable` | 19 `<table>` natifs | Tables admin/projets servies par le même composant |
| Garde-fous | `portail/src/lib/design-rules.test.ts` | Interdire : carte ad hoc, `<button>` stylé à la main, rayon hors `--radius-control`/`--radius-*`, libellé anglais dans la navigation |

Ordre interne : en-têtes → actions → `Field` → `Alert` → table → dialog/tooltip → règles.
Chaque étape : `pnpm test`, `portail: lint`, `portail: typecheck`, `portail: build`, `e2e/a11y.spec.ts` sur les routes touchées.

## Lot 2 — Cinq écrans (5–8 j)

Un audit + un plan + une PR par écran. Ordre imposé par l'impact utilisateur :

| # | Écran | Route | Pourquoi lui | Points de départ connus |
|---|---|---|---|---|
| 1 | Page projet (pilote) | `/dashboard/projects/[id]` | cœur du produit, 7 onglets, 0 `loading.tsx` | plan prêt : `02-plan-page-projet.md` |
| 2 | Vue d'ensemble dashboard | `/dashboard` | première impression après connexion | `projects-explorer.tsx`, `onboarding.tsx`, cartes projet |
| 3 | Création de projet | `/dashboard/new` | parcours d'acquisition | 16,4 kB de page, `github-picker`, `vercel-import` |
| 4 | Paramètres projet | `/dashboard/projects/[id]/settings` | 1175 lignes, 8 sections, 51,7 Ko | à découper en sous-composants avant refonte visuelle |
| 5 | Administration | `/admin` (+ `projects`, `deployments`) | cohérence opérateur, tables denses | `admin-shell.tsx`, `coolify-control.tsx` (1248 lignes) |

Pour l'écran 4, le découpage technique (extraire les 8 `SettingsSection` dans `components/project/settings/*`) est un prérequis de la refonte, pas la refonte elle-même.

## Lot 3 — États transverses (2–3 j)

| Sujet | Constat mesuré | Cible |
|---|---|---|
| Chargement | 4 `loading.tsx` pour 28 pages internes ; 1 fichier utilise `Skeleton` ; 31 « Chargement… » | `loading.tsx` par route lourde, `Skeleton` aux dimensions du contenu |
| Erreur | 1 seul `error.tsx` | `error.tsx` par segment (`dashboard`, `admin`, projet) |
| Vide | `EmptyState` utilisé 19 fois, pas systématiquement | Un état vide par liste (aucune liste muette) |
| Latence perçue | actions asynchrones avec `useState` local | état `busy` + `aria-busy`, jamais de bouton muet |
| Responsive | onglets projet en défilement horizontal à 360 px | vérifier 360/768/1440 sur chaque écran refondu |

## Lot 4 — Mesure et garde-fous durables (1–2 j)

1. **Références visuelles** : `portail/e2e/screenshots.spec.ts` couvre déjà 360/768/1440 ; ajouter les 5 écrans refondus à la liste des parcours authentifiés et versionner les références (`e2e/visual-references`).
2. **Budget de fichier** : règle de revue « aucun composant > 400 lignes » (3 fichiers actuels : 1248, 1175, 814) — découpage, pas réécriture.
3. **Règles de design étendues** (lot 1) exécutées en CI : la dette ne peut plus revenir sans un test rouge.
4. **Definition of done par écran** (à coller dans chaque PR) :
   - `pnpm test` (dont `design-rules`) ;
   - `cd portail && npm run lint && npm run typecheck && npm run build` ;
   - `npx playwright test e2e/a11y.spec.ts` sur les routes modifiées ;
   - captures 360 / 768 / 1440 px, thème clair ;
   - libellés 100 % français, focus visible, cibles ≥ 44 px, `tabular-nums` sur les valeurs techniques.

## Hors périmètre

- Charte, tokens, polices, couleurs : conformes et testés.
- `/login`, `/register`, `/docs`, accueil : refondus récemment (PR #302, #306, #313) ; ne pas y revenir dans ce chantier.
- Migration intégrale vers shadcn/Radix : coût élevé, aucun gain démontré ; les primitives locales suffisent.
- Refonte « totale en une PR » : écartée (relecture impossible, régression a11y).

## Risques et parades

| Risque | Parade |
|---|---|
| Refonte perçue comme un changement d'identité | Aucun token modifié ; seules les structures et primitives changent |
| Régression a11y en densifiant | `e2e/a11y.spec.ts` obligatoire sur chaque écran + revue des cibles 44 px |
| Primitives ajoutées sans consommateur | Une primitive sans ≥ 2 consommateurs immédiats n'entre pas dans le lot 1 |
| Dérive de la doc | Corriger `AGENTS.md` (thème sombre) dans le lot 0, pas dans un lot de code |

## Suivi

| Lot | État | Preuve attendue |
|---|---|---|
| 0 | à lancer | ADR mergé + questions ouvertes tranchées |
| 1 | à lancer | `design-rules.test.ts` étendu, rouge avant, vert après |
| 2 | pilote prêt | `02-plan-page-projet.md` exécuté, CI verte |
| 3 | à lancer | `loading.tsx`/`error.tsx` sur les 5 écrans |
| 4 | à lancer | captures versionnées + règle de revue appliquée |
