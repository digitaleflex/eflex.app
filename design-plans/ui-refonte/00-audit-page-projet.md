# Audit UI — page projet `/dashboard/projects/[id]`

Écrit contre : `31d66ed` (`main`, 2026-12-01).
Nature : audit statique du code source tracé (aucune capture navigateur produite ici). Les constats ci-dessous sont limités à ce qui est prouvé par le code ; les questions qui exigent un rendu sont listées à part et ne sont **pas** des constats.

## Design language

- **Surface auditée** : `/dashboard/projects/[id]` — en-tête projet, navigation d'onglets, bannières de situation, onglet « Vue d'ensemble », onglet « Déploiements », onglet « Journaux », onglet « Variables ». La page sœur `/dashboard/projects/[id]/settings` est tracée uniquement comme consommateur des mêmes en-têtes de section.
- **Sources de design** :
  - `portail/src/app/globals.css` — source unique des tokens (HSL), rayons, focus, `color-scheme`.
  - `portail/tailwind.config.ts` — mapping tokens → utilitaires (`rounded-control` ligne 100).
  - `portail/src/components/ui/` — primitives partagées (`button.tsx`, `card.tsx`, `empty-state.tsx`…).
  - `portail/src/lib/design-rules.test.ts` — garde-fous automatisés (couleurs brutes, 12 px minimum, échelle de rayons).
  - `AGENTS.md`, section « Design system & UI » — règles produit : libellés et messages en français, pas d'eyebrow au-dessus d'un titre, focus visible, cibles ≥ 44 px, `tabular-nums`.
  - `design-plans/portal-pages-ux-audit.md` (2026-11-10) — audit antérieur, **pistes non exécutées**, explicitement sans preuve navigateur. Consulté pour éviter les doublons, ne gouverne pas cette page.
- **Décisions documentées** :
  - Rayon des contrôles = `--radius-control` (`md`), commentaire « boutons, champs, onglets » — `globals.css:63`.
  - `SectionCard` est l'en-tête de section des pages projet : « même en-tête partout (titre, description, actions) » — `components/dashboard/section.tsx:19-23`.
  - L'action prioritaire d'un projet a « même emplacement et même style quel que soit l'état » — `app/dashboard/projects/[id]/page.tsx:63`.
  - L'apparence des actions appartient à `Button` (`components/ui/button.tsx`) et `LinkButton` (`components/link-button.tsx`), qui applique `buttonClasses()`.
- **Owners et consommateurs** :
  - `StatusPill` (`components/dashboard/status-pill.tsx`) + `statusInfo` (`lib/project-status.ts`) — unique vocabulaire de statut de la page projet.
  - `SectionCard` — 5 sections de la zone projet (Vue d'ensemble, Déploiements, Variables, Journaux).
  - `Notice` (`components/dashboard/notice.tsx`) — bannières de situation.
- **Exceptions explicites** : aucune documentée.
  - *Écart de documentation observé (hors constat)* : `globals.css` ne contient plus de bloc `.dark` alors que le commentaire d'en-tête et `AGENTS.md` décrivent deux thèmes ; `tailwind.config.ts:4` conserve `darkMode: 'class'`. À trancher (voir « Questions ouvertes »).

## Constats

| # | Problème | Preuve | Changement proposé | Portée | Confiance |
|---|---|---|---|---|---|
| 1 | La même fonction s'appelle **« Logs »** dans la navigation et **« journaux »** partout ailleurs | *Contrat* : `AGENTS.md` — « libellés et messages en français ». *Runtime* : `lib/project-tabs.ts:6` → `label: 'Logs'`, rendu par `components/project/project-tabs-nav.tsx:50-51` (desktop et mobile) ; ailleurs dans la même page la fonction est en français : `project-runtime-logs-tab.tsx:21` (« Journaux d'exécution »), `deployment-logs.tsx:29` (« Voir les journaux » / « Suivre les journaux »), `project-situation-banners.tsx:42,61` (« Voir les journaux », « Suivre les journaux »). *Correction* : `label: 'Journaux'`, `short: 'Journaux'` dans `lib/project-tabs.ts` (l'`id` `logs` et l'URL `?tab=logs` restent inchangés). | Navigation d'onglets projet (desktop + mobile) | Haute |
| 2 | **L'action prioritaire change d'apparence selon l'état du projet** : bleu de marque pour « Déployer/Redéployer », encre foncée pour « Voir le site/Paramètres » | *Contrat* : `page.tsx:63` — « Action prioritaire du projet : même emplacement et même style quel que soit l'état » ; `components/ui/button.tsx:5` définit l'apparence primaire (`bg-primary text-primary-foreground`). *Runtime* : `page.tsx:67` rend `RedeployButton variant="primary"` → `components/redeploy-button.tsx:64` → `Button variant="primary"` (bleu) ; `page.tsx:71` et `page.tsx:79` rendent un `<a>`/`<Link>` avec `primaryLinkClass` (`page.tsx:56-57`, `bg-foreground text-background`). La même classe est dupliquée dans `components/project/project-situation-banners.tsx:11-12` (`:40`, `:60`). *Correction* : rendre ces deux liens avec `LinkButton variant="primary" size="sm"` (`components/link-button.tsx`) et supprimer les deux constantes `primaryLinkClass`. | En-tête projet (emplacement d'action prioritaire) + bannières de situation | Haute |
| 3 | **Trois échelles pour des titres de section de même niveau** sur la même vue | *Contrat* : `components/dashboard/section.tsx:19-23` — `SectionCard` porte « le même en-tête partout » sur les pages projet. *Runtime* : `SectionCard` rend son `h2` en `text-sm` (`section.tsx:39`) et l'utilise pour « Santé & sécurité », « Derniers déploiements » et « Détection du dépôt » ; « Surveillance et ressources » est un `<details>` brut dont le titre est en `text-base` (`project-overview-tab.tsx:257`) ; « Production » est un `h2` en `text-xs uppercase tracking-wider` (`project-overview-tab.tsx:95`). *Correction* : remplacer l'en-tête du bloc repliable « Surveillance et ressources » par l'en-tête `SectionCard` (titre `text-sm`, icône `text-primary`, description `text-xs`), le repli restant dans le corps de la section. | Onglet « Vue d'ensemble » (section repliable) | Moyenne à haute |

## Améliorer en premier

**Constat 2 — apparence de l'action prioritaire.** C'est le seul constat dont le contrat est écrit dans le code de la page elle-même, et il porte sur la première action que l'utilisateur voit et utilise. Il est aussi le moins coûteux : deux constantes à supprimer, quatre points de rendu à brancher sur `LinkButton`, aucun nouveau composant.

## Annexe — mesures d'inventaire (indices, pas des constats)

Relevé statique sur `portail/src` (2026-12-01, `31d66ed`) :

| Mesure | Valeur |
|---|---|
| Fichiers `.tsx` | 213 |
| Pages (`page.tsx`) | 46 (11 dashboard, 17 admin) |
| Cartes stylées hors `Card`/`SectionCard` | 43 fichiers ; 41 × `rounded-xl border border-border bg-card`, 27 × `rounded-2xl …` |
| `<button>` natifs stylés à la main | 67 (alors que 66 fichiers importent `Button`) |
| `<input>` / `<select>` / `<table>` natifs | 32 / 24 / 19 |
| Primitives jamais importées | `ui/dialog`, `ui/tooltip`, `ui/data-table` (0 fichier) |
| Implémentations d'onglets | 3 (`ui/tabs`, `project-tabs-nav`, `admin/coolify-control`) |
| Textes « Chargement… » artisanaux | 31 ; `loading.tsx` : 4 ; `Skeleton` utilisé : 1 fichier |
| `role="alert"` dispersés | 55 |
| Couleurs brutes Tailwind hors terminal | 0 |
| Page projet | `page.tsx` 427 lignes ; `project-analytics-tab` 814 ; `project-settings` 1175 (8 `SettingsSection`) |

Ces chiffres n'établissent aucun constat : la correction dépend d'un contrat et d'un rendu. Ils servent à dimensionner le roadmap.

## Questions ouvertes (à trancher avant tout plan)

1. **Thème sombre** : `AGENTS.md` et le commentaire de `globals.css` décrivent clair + sombre, mais aucun bloc `.dark` n'existe et `e2e/screenshots.spec.ts` ne capture que le thème clair (« issue #220 »). Décider : supprimer la configuration `darkMode` et corriger la doc, ou livrer les tokens sombres.
2. **Vocabulaire de statut** : `lib/project-status.ts` (page projet) et `lib/deployment-state.ts` (`STATUS_LABELS`, API + admin) nomment différemment les mêmes états (`building` = « Build en cours » vs « Construction de l'image »). Choix d'un vocabulaire unique à arbitrer produit.
3. **Formats de date** : `relativeTime` (Vue d'ensemble) et `dateFormat` absolu (Production, liste) cohabitent dans la même vue. Aucun contrat documenté : décider d'une règle (relatif + absolu en infobulle, ou absolu partout).
4. **États de chargement** : la route projet n'a ni `loading.tsx` ni `error.tsx`. Constat de perception, non prouvable en statique : à valider visuellement avant plan.
5. **Accessibilité** : hors périmètre de cet audit (couvert par `e2e/a11y.spec.ts` à 360/768/1440, `main` est verte).
