# Audit UI — vue d'ensemble `/dashboard`

Écrit contre : `4f5986a` (`main`, 2026-12-07).
Nature : audit statique du code source tracé (aucune capture navigateur produite ici). Les constats ci-dessous sont limités à ce qui est prouvé par le code ; les questions qui exigent un rendu sont listées à part et ne sont **pas** des constats. Complète `03-principes-produit-et-sequence.md` (règles 1 à 5) sans le répéter.

## Design language

- **Surface auditée** : `/dashboard` — accueil (salutation, `NextStepsCard`), bandeau `OverviewStrip` (4 cases), bloc « À regarder » (`AttentionList`), `UsageTile`, `ProjectsExplorer` (recherche, filtres, tri, liste/tableau, `ProjectCard`), `RecentPreviews`, `ActivityFeed`.
- **Sources de design** : mêmes que `00-audit-page-projet.md` (tokens `globals.css`, primitives `components/ui/`, `SectionCard`, `StatusPill` + `statusInfo`, garde-fous `design-rules.test.ts`, `client-wording.test.ts`).
- **Décisions documentées** :
  - Données honnêtes (règle 2) : le taux de réussite sous le seuil (`MIN_RELIABLE_FINISHED`, 3) s'affiche « — » avec le nombre d'observations — `components/dashboard/overview.tsx:53,78-90`.
  - « Non mesuré » : stockage et bande passante ne sont pas affichés tant qu'ils ne sont pas mesurés (#119, #120) — `components/dashboard/usage-tile.tsx:6-8` (texte explicite, pas de zéro).
  - État vide utile du bloc « À regarder » : « Rien à signaler » + lien notifications — `overview.tsx:122-138`.
  - Regroupement des événements identiques (règle 4) : `lib/activity-group.ts`.
- **Owners et consommateurs** :
  - `loadDashboard` (`lib/dashboard-data.ts`) — unique source des données, sérialisées (dates ISO) ; `ProjectLite` (`lib/dashboard-metrics.ts`) pour les calculs.
  - `AttentionList` — actions demandées ; `ProjectsExplorer` + `ProjectCard` — parc et cartes.
  - `computeNextSteps` (`lib/next-steps.ts`) — parcours d'onboarding sur l'accueil.

## Constats

| # | Problème | Preuve | Changement proposé | Portée | Confiance |
|---|---|---|---|---|---|
| 1 | La carte projet affiche le SHA court mais **pas le message du dernier commit** (demandé par #331) | *Runtime* : `DashboardProject` (`dashboard-data.ts:29`) ne porte que `lastCommit` (SHA) ; `project-card.tsx:128` rend le SHA, aucun message. *Données* : `Deployment` n'avait pas de champ message (schéma pré-`20261207130000`). | Persister `Deployment.commitMessage` (migration additive, webhook push + reprise en redéploiement/retour arrière) et afficher sa première ligne sur la carte, repli SHA seul si absent. **Exécuté dans la foulée de cet audit.** | Carte projet + `dashboard-data` + webhook | Haute |
| 2 | Le bloc « Dernier déploiement » de l'aperçu ignore le contenu du commit (statut + heure seuls) | *Runtime* : `overview.tsx:71-88` — `StatusDot` + nom + `statusInfo(...).label` + `relativeTime`, sans SHA ni message. *Données* : `DashboardActivity` (`dashboard-data.ts:39-46`) porte `commitSha` court mais pas le message. | Piste (non exécutée) : ajouter `commitMessage` au select des déploiements récents et afficher la première ligne sous le statut, même repli que la carte. Petite extension du constat 1. | Aperçu (4ᵉ case) | Moyenne |
| 3 | Pas de colonnes latérales : alertes et usage s'empilent toujours sous l'aperçu, même en `xl` | *Runtime* : `app/dashboard/page.tsx:68-100` — `space-y-6` unique, aucune grille `xl:grid-cols`. *Contrat visé* : #331 demande alertes + usage en colonne latérale dès `xl`. | Plan lot 2 écran 2 : grille `xl:grid-cols-[minmax(0,1fr)_20rem]` avec « À regarder » + « Utilisation » en rail droit ; ordre DOM inchangé (contenu d'abord, rail ensuite) pour le mobile et les lecteurs d'écran. Audit visuel requis avant exécution (contrat, pas de rendu ici). | Page d'accueil | Moyenne (proposition, pas un défaut prouvé) |

## Améliorer en premier

**Constat 1 — message du dernier commit.** C'est le seul écart données + affichage prouvé, il porte sur l'information que l'issue #331 exige sur la carte, et sa correction est additive (colonne nullable, repli SHA). Exécuté dans la foulée : migration `20261207130000_deployment_commit_message`, `headCommitMessage` (`lib/github-push-filter.ts`, testé), reprise en redéploiement/retour arrière, `lastCommitMessage` sur la carte (`project-card.tsx`).

## Plan (lot 2, écran 2)

1. Grille latérale `xl` (constat 3) — audit visuel d'abord, puis exécution.
2. Bloc « Dernier déploiement » : première ligne du message (constat 2, extension directe du constat 1).
3. Mesure avant/après : temps pour repérer un projet en échec (parcours instrumenté ou 3 utilisateurs, hors code).

## Questions ouvertes

1. **Cible de 40 px sur desktop** : la recherche projets est en `h-10` (`projects-explorer.tsx`), `h-11` seulement en pointeur grossier. Le contrat (≥ 44 px) vise le tactile ; faut-il 44 px partout ou le compromis actuel est-il acté ?
2. **Mesure d'usage** : le temps « jusqu'au premier site en ligne » et la part des échecs corrigés sans ticket (règle 5 du lot 4) demandent une instrumentation ou des essais utilisateurs — hors périmètre code, à planifier.
3. **Contenu du commit sur la frise d'activité** : `ActivityFeed` affiche-t-il aussi le message ? Même repli que la carte ou silence (pas de répétition, règle 4 de `03`) — à trancher au plan.

## Annexe — mesures d'inventaire (indices, pas des constats)

Relevé statique sur `portail/src` (2026-12-07) :

| Mesure | Valeur |
|---|---|
| Composants `dashboard/` | 18 fichiers |
| `role="alert"` dispersés restants | à re-mesurer après lot 1 (`Alert` est la source unique depuis) |
| Garde-fous automatisés couvrant l'accueil | `design-rules`, `client-wording` (6 cas), `activity-group`, métriques (`dashboard-metrics.test.ts`) |
