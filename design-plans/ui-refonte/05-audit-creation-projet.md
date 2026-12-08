# Audit UI — création de projet `/dashboard/new`

Écrit contre : `116d30d` (2026-12-08, base `origin/main`).
Nature : audit statique du code source tracé (aucune capture navigateur produite ici). Les constats ci-dessous sont limités à ce qui est prouvé par le code ; les questions qui exigent un rendu sont listées à part et ne sont **pas** des constats. Exigences couvertes : (a) audit au format `00-audit-page-projet.md`, (b) protocole de chronométrage, (c) piste aperçu de la détection, (d) traçabilité détection → affichage composant par composant, (e) visibilité du parcours « Importer depuis Vercel » (#148).

## Design language

- **Surface auditée** : `/dashboard/new` — choix de la source (dépôt GitHub / image Docker), analyse du dépôt, résultat de détection, configuration (nom, variables), déploiement. Cartes « Étape 1 » à « Étape 4 », indicateur d'étapes, résumé, formulaire image parallèle.
- **Sources de design** : mêmes que `00-audit-page-projet.md` (tokens `globals.css`, primitives `components/ui/`, garde-fous `design-rules.test.ts`, `client-wording` en toile de fond). S'y ajoutent ici : `Input`/`Field` (`components/ui/input.tsx`, `field.tsx` — label associé, aide et erreur reliées par `aria-describedby`), `Alert` (`components/ui/alert.tsx`), `Badge`, `EnvEditor` (`components/env/env-editor.tsx`, éditeur commun création + paramètres), `FrameworkIcon`.
- **Décisions documentées** :
  - Le client n'envoie jamais de plan : `POST /api/projects` re-analyse chaque dossier côté serveur, au même commit que celui vu par l'utilisateur (`app/api/projects/route.ts:229-294`, conflit → 409, stack inconnue → 422).
  - Une seule application est déployée par projet sauf drapeau `EFLEX_MULTI_APP` (`lib/multi-app.ts`, refus 403 explicite `route.ts:192-197`).
  - Jetons Vercel à usage unique, jamais persistés ni consignés (`components/new-project/vercel-import.tsx:124-128`, effacement après lecture `:168` et `:222`).
  - Sources prises en charge : dépôts GitHub et images Docker uniquement (`lib/docker-image-ref.ts:73-74`).
- **Owners et consommateurs** :
  - `StepIndicator` + `creationStep` (`lib/creation-steps.ts`, extrait de `page.tsx` dans la foulée de cet audit) — unique logique d'étape courante.
  - `DetectionCard` — unique résumé de la détection (stack, commandes, port, services, raisons, alertes).
  - `GitHubPicker` — unique sélection de dépôt (recherche, liste connectée, repli manuel).
  - `VercelImport` — unique parcours Vercel (inventaire MIG-1, variables MIG-2) ; `VercelCompatNote` — unique affichage compatibilité (MIG-3).
  - `ApplicationPicker` / `ApplicationMultiSelect` — sélection mono/multi applications.
  - `EnvEditor` — unique éditeur de variables (création + paramètres).
- **Exceptions explicites** : aucune documentée.

## Constats

| # | Problème | Preuve | Changement proposé | Portée | Confiance |
|---|---|---|---|---|---|
| 1 | L'indicateur d'étapes ne peut jamais afficher **« Étape 1 » ni « Étape 4 » en mode dépôt** : à l'ouverture, l'étape 1 « Source » est déjà cochée comme terminée alors que l'utilisateur n'a rien choisi, et l'étape 4 « Déployer » ne devient jamais courante même quand tout est prêt | *Contrat* : les cartes portent « Étape 1 » à « Étape 4 » (`page.tsx:361,540,837,874`). *Runtime (avant correction)* : `currentStep = !analysis ? 2 : !selectedPlan ? 2 : 3` — les valeurs `1` et `4` étaient inatteignables en mode dépôt. *Correction (exécutée dans la foulée)* : logique extraite en fonction pure `creationStep` (`lib/creation-steps.ts`) — dépôt : 1 sans analyse, 2 quand un choix manque, 3 en configuration, 4 quand `gitConfigured` ; image : inchangé (2 puis 4, variables facultatives) — couverte par `creation-steps.test.ts` (5 cas). | `StepIndicator` + `lib/creation-steps.ts` | Haute |
| 2 | **L'import Vercel est doublement replié** : un `<details>` fermé « Importer depuis Vercel (optionnel) » (`page.tsx:557-592`) contient une section elle-même fermée (`open = false`, `vercel-import.tsx:130,263-278`). Il faut deux clics pour atteindre le champ du jeton, et rien ne signale ce que le parcours apporte avant ouverture | *Runtime* : `page.tsx:557` (`<details>` sans `open`) puis `vercel-import.tsx:263` (`useState(false)`). La mention visible se limite à une ligne sous le sélecteur GitHub (`page.tsx:560`). *Piste (non exécutée)* : supprimer le `<details>` parent et rendre directement la section `VercelImport` (un seul repli, celui qu'elle porte déjà), ou à défaut ajouter le bénéfice (« pré-remplit dépôt, branche et variables ») dans le résumé du `<details>`. | Étape 2, sous le sélecteur GitHub | Haute (code), moyenne (gêne à valider par essai) |
| 3 | **Aucun aperçu de l'adresse future avant « Démarrer le déploiement »** : le résumé (`page.tsx:201-216`, rendu `page.tsx:347-354`) montre Source, Dépôt, Branche et Stack détectée, mais jamais l'URL publique. L'utilisateur la découvre après création | *Runtime* : `summaryItems` ne contient aucune entrée d'adresse ; le domaine est calculé côté serveur (`<slug>.<racine>`, `route.ts:303-318`, `projectDomain` dans `lib/project-slug.ts:43-49`, unicité par suffixe aléatoire `uniqueSlug`). *Piste (non exécutée)* : afficher un aperçu indicatif `<nom-normalisé>.<racine>` (via `slugify`, mention « indicative, l'adresse définitive est attribuée à la création ») — ne jamais promettre l'unicité, que seul le serveur tranche. | Carte « Résumé » + carte « Étape 4 » (déployer) | Haute |
| 4 | **Les « variables requises » demandées par la piste (c) n'existent dans aucune donnée** : le formulaire demande « uniquement les variables nécessaires » (`page.tsx:840`) sans dire lesquelles, et le détecteur n'expose aucun champ de variables requises | *Données* : `BuildPlan` (`packages/detector/src/types.ts:39-81`) ne porte aucun champ d'environnement requis ; `grep '\.env'` dans `packages/detector/src` = 0 occurrence. Le seul retour existant est le diagnostic post-échec (`lib/deployment-diagnosis.ts:45`, variables listées après coup). *Pistes évaluées (non exécutées, voir « Plan »)* : (i) lire `.env.example` du dépôt et suggérer ses clés (donnée réelle, sans valeur) ; (ii) ajouter `requiredEnv` au détecteur par heuristique — **déconseillé** (risque d'exemples déguisés en détection) ; (iii) statu quo. | Carte « Étape 3 — Configuration » (mode dépôt et mode image) | Haute |

## Améliorer en premier

**Constat 1 — logique de l'indicateur d'étapes.** C'est le seul écart contrat-rendu prouvé portant sur un élément visible en permanence, sa correction est pure (fonction sans dépendance, 5 tests) et ne change ni la structure ni les primitives. Exécuté dans la foulée : `lib/creation-steps.ts`, `creation-steps.test.ts`, branchement dans `page.tsx:195-199`.

## Traçabilité détection → affichage (exigence d)

Vérification composant par composant : chaque valeur affichée provient de la détection réelle ou de l'API GitHub réelle, jamais d'un exemple.

| Affiché où | Valeur | Source prouvée |
|---|---|---|
| Résumé (`page.tsx:201-216`) | Source, `owner/repo`, branche, stack | Mode local + `analysis.repo` (fixé par `repo-analysis.ts:394-403` depuis l'API GitHub au commit `commitSha`) + `frameworkLabel(selectedPlan.framework)` (mapping pur `lib/frameworks.ts:25-28`) |
| `DetectionCard` commandes (`detection-card.tsx:99-117`) | Installation, Build, Démarrage, Port | `plan.install/build/start/port` (contrat `BuildPlan`, `types.ts:61-64`). Nuance honnête : certains ports sont des **défauts conventionnels du détecteur** quand le dépôt ne les précise pas (ex. Next.js `?? 3000`, `detectors/next.ts:34`), pas des valeurs lues — ce ne sont pas des exemples d'UI, mais la carte ne distingue pas « lu » de « défaut » sauf quand un avertissement l'accompagne (`next.ts:56-60`) |
| `DetectionCard` raisons/alertes (`detection-card.tsx:177-226`) | « Pourquoi ce choix ? », « À savoir », « À vérifier » | `detection.reasons/warnings/questions` (chaînes françaises du détecteur ; `types.ts:115-117`) |
| `DetectionCard` alternatives (`page.tsx:776-807`) | « Ce n'est pas la bonne stack ? » | `detection.alternatives` (`types.ts:118`) ; le plan proposé porte le badge de confiance (`confidenceLevel`, `frameworks.ts:49-53`), un plan manuel porte « Choix manuel » (`detection-card.tsx:74-80`) |
| `ApplicationPicker` (`application-picker.tsx:44-81`) | N applications, racine, framework | `detectApplications` via `analysis.apps` (`repo-analysis.ts:347-356`) |
| Compatibilité Vercel (`vercel-compat-note.tsx:11-12`) | Note affichée **seulement** si traces Vercel | `analyzeVercelCompat` sur `vercel.json` + dépendances `@vercel/*` (`repo-analysis.ts:358-384`) ; le framework déclaré sur Vercel n'est jamais présenté comme une détection (`page.tsx:582` : « EFLEX le détectera […] lors de l'analyse ») |
| Variables pré-remplies Vercel (`vercel-import.tsx:117-122,231-260`) | Clés + valeurs masquées, « à ressaisir » sinon | Réponse réelle de l'API Vercel, valeurs masquées par `maskedPreview`, non-relisibles signalées et ajoutées vides — jamais devinées |
| Champs de saisie | Placeholders (`page.tsx:599,617`, picker `github-picker.tsx:265`) | Attributs `placeholder` uniquement, jamais présentés comme détectés (recherche : 0 valeur d'exemple dans le flux) |
| Bouton « Démarrer le déploiement » (`page.tsx:888-897`) | Inactif tant que `!gitConfigured` | `analysis && selectedPlan && name` — le serveur re-analyse de toute façon au même commit (`route.ts:229-260`), conflit → 409 avec consigne de relancer l'analyse |

## Visibilité du parcours « Importer depuis Vercel » (exigence e, #148)

Fonctionnellement complet (inventaire MIG-1, revue des variables MIG-2, note de compatibilité MIG-3 affichée après analyse quand le dépôt porte des traces Vercel), mais **peu visible** : une seule ligne repliée sous le sélecteur GitHub, dans l'étape 2 (`page.tsx:557-592`), exigeant deux ouvertures successives (constat 2). Le parcours ne porte pas de mention « Bientôt » et n'est pas un stub : c'est un problème de présentation, pas d'absence. À valider par le chronométrage (tâche T2 du protocole : mesurer si les utilisateurs Vercel le trouvent sans aide).

## Hiérarchie, primitives, états, a11y, 360 px (exigence a)

- **Hiérarchie** : un `h1` (« Nouveau projet », `page.tsx:339`) ; chaque carte porte un `h2` ; sous-titres en `h3` (« Variables d'environnement » `page.tsx:861`, « Quelle application déployer ? » `page.tsx:702-707`, sections `DetectionCard` `detection-card.tsx:123,145,179`). Cohérent avec l'échelle du lot 0 (h1 `text-2xl`, h2 de section). Le `DetectionCard` rend le nom de la stack en `h2` sans préfixe « Étape » : il s'intercale entre les étapes 2 et 3 sans numéro — assumé (résultat, pas saisie), à confirmer au plan visuel.
- **Primitives** : `Card`/`CardHeader`/`CardContent`, `Button` (dont `loading`, jamais de bouton muet), `Input`/`Field` (label associé, `aria-describedby`, `aria-invalid`), `Badge` (confiance en toutes lettres, pas de couleur seule), `Alert` (erreurs Vercel). Aucune constante locale de classes d'action (garde-fou `design-rules.test.ts:47-52` respecté). Natifs restants justifiés : `<details>`/`<summary>` (divulgations), `radio`/`checkbox` natifs dans des `fieldset`/`legend` (choix de stack, mono/multi-apps), `<input type="search">` du picker (recherche instantanée, `aria-label`).
- **États** : `analyzing` (bouton `loading` `page.tsx:655-657` + annonce `role="status"` `sr-only` `page.tsx:667-670`), `analyzeError`/`submitError`/résultat (`role="alert"` et focus déplacé, `page.tsx:169-181`), chargement du picker (`role="status"` `github-picker.tsx:226`), états vides (aucun dépôt, aucun résultat, liste Vercel tronquée). Pas de `loading.tsx`/`error.tsx` sur le segment `new` — même manque que la page projet (question ouverte 4 de `00`), relevé ici sans doublon de plan (lot 3).
- **a11y** : étapes en `ol` + `aria-current="step"` (`page.tsx:57-64`), `aria-pressed` sur le choix de source, focus systématique vers erreurs et résultats, `sr-only` pour les annonces redondantes, cibles ≥ 44 px sur les choix (`min-h-11`, `h-11`, `has-[:checked:]`) sauf les filtres du picker en `h-9` desktop (`github-picker.tsx:289`, `@media(pointer:coarse):h-11`) — même compromis que `projects-explorer`, question ouverte reprise ci-dessous. Route couverte par `e2e/a11y.spec.ts:202` et `e2e/screenshots.spec.ts:51`.
- **360 px** : conteneur `max-w-4xl` ; étapes (`grid sm:grid-cols-4`), résumé (`sm:grid-cols-2 lg:grid-cols-4`), formulaires (`sm:grid-cols-2`), listes d'applications (`sm:grid-cols-2`) et définitions de commandes (`sm:grid-cols-[8rem_1fr]`) s'empilent en une colonne ; blocs de code en `overflow-x-auto` ; boutons en `flex-col-reverse` (pleine largeur, ordre Annuler après l'action). Aucun débordement prouvable en statique : à confirmer sur capture (lot 4).
- **Français** : libellés et messages en français sur tout le parcours ; seules exceptions les noms propres Vercel (`Development/Preview/Production`, `vercel-import.tsx:105-109` — libellés officiels des cibles Vercel, repris tels quels) et les identifiants techniques (`framework`, `root`).

## Annexe — mesures

### Inventaire statique (2026-12-08, `116d30d`)

| Mesure | Valeur |
|---|---|
| `app/dashboard/new/page.tsx` | 909 lignes (`StepIndicator`, résumé, formulaires dépôt + image, cartes Étapes 1-4) |
| `components/new-project/` | 6 fichiers, 1 811 lignes (dont `vercel-import.tsx` 585, `github-picker.tsx` 384) |
| `lib/repo-analysis.ts` | 409 lignes (3 phases : détection, applications, compat Vercel) |
| `role="alert"` sur le parcours | 3 dans `page.tsx` (1 erreur d'analyse + 2 erreurs de soumission, dépôt et image ; erreurs de champ via `Field`) |
| Annonces `aria` (`aria-current/pressed/expanded/live`, `role="status"`) | 14 occurrences |
| Garde-fous automatisés couvrant l'écran | `design-rules` (couleurs, 12 px, rayons, actions), `e2e/a11y` + captures 360/768/1440 |

### Protocole de chronométrage (exigence b — exige des humains, non exécuté ici)

Aucune mesure navigateur n'a été produite dans cet audit (statique uniquement). L'auto-mesure instrumentée n'est pas triviale : il n'existe pas de système d'analytics produit côté portail, et instrumenter le parcours (horodatage analyse → déploiement démarré) demanderait un stockage et un consentement — hors périmètre d'un audit. Le protocole ci-dessous est prêt à exécuter avec 3 à 5 personnes.

- **T1 — dépôt public simple** (ex. starter Next.js) : partir de `/dashboard`, créer le projet jusqu'au clic « Démarrer le déploiement ». Mesurer : temps total, temps jusqu'à l'analyse terminée, hésitations (relectures, allers-retours), erreurs de saisie.
- **T2 — projet venant de Vercel** (avec jeton fourni) : même cible + import des variables. Mesurer en plus : l'utilisateur trouve-t-il « Importer depuis Vercel » sans aide (valide le constat 2) ? Les avertissements « à ressaisir » sont-ils compris ?
- **T3 — monorepo** (2 applications) : choisir la bonne application. Mesurer : le sélecteur est-il compris ? Le badge « Proposée » aide-t-il ?
- **Métriques** : temps médian par tâche, taux de réussite sans aide, nombre d'analyses relancées, verbatims sur le résumé (l'adresse manque-t-elle ? — valide le constat 3) et sur les variables (« saviez-vous lesquelles ajouter ? » — valide le constat 4).
- **Auto-mesure technique (sans utilisateurs, exécutable en dev)** : chronométrer `POST /api/projects/analyze` (horodatage client autour du `fetch`, ou logs serveur) sur 3 dépôts de référence — petit public (< 100 fichiers), moyen (Next.js + lockfile), monorepo (2 apps) — 5 essais chacun, médiane et p95. Budget serveur : `totalTimeoutMs` 30 s (`repo-analysis.ts:52`) ; si l'attente perçue est mauvaise, prévoir une piste d'attente explicite (progression, lot 3).

## Plan (pistes évaluées, non imposées)

| Piste | Répond à | Coût | Risque | Avis de l'audit |
|---|---|---|---|---|
| P1 — `creationStep` pur + test (constat 1) | (a) indicateur | Faible, **exécuté** | Nul (aucun visuel ajouté) | À merger tel quel |
| P2 — import Vercel en un seul repli (constat 2) | (e) visibilité | Faible (supprimer le `<details>` parent) | Faible ; valider par T2 avant/après | Recommandé après mesure T2 |
| P3 — aperçu d'adresse indicative (constat 3) | (c) aperçu | Faible (`slugify` existe, `PORTAL_DOMAIN` exposable en lecture seule) | Moyen : fausse promesse d'unicité — mention « indicative » obligatoire | Recommandé, avec la mention |
| P4a — suggérer les clés de `.env.example` (constat 4) | (c) variables | Moyen (`repo-analysis.ts` phase 4 : lire 1 fichier, extraire les clés via `lib/env-parse.ts`, afficher « détectées dans `.env.example`, valeurs à saisir ») | Faible : clés réelles du dépôt, jamais de valeurs ni d'exemples | Piste privilégiée si T-sur-variables échoue |
| P4b — `requiredEnv` heuristique dans le détecteur | (c) variables | Moyen | **Élevé** : contredit l'exigence (d) « jamais d'exemple » | Déconseillé |
| P5 — protocole T1-T3 + mesure `/analyze` | (b) chrono | 0,5–1 j humain + 0,5 j dev | Nul | Prérequis aux P2-P4 |

## Questions ouvertes (à trancher avant tout plan)

1. **Eyebrow « Étape N »** : chaque carte fait précéder son `h2` d'un `<p>` en capitales (`page.tsx:361,540,837,874`…) — compatible avec la règle « pas d'eyebrow au-dessus d'un titre » (`AGENTS.md`), ou la numérotation fonctionnelle d'un parcours en 4 étapes en est-elle l'exception actée ?
2. **Cible de 40 px sur desktop** : les filtres du picker sont en `h-9` (`github-picker.tsx:289`), `h-11` seulement en pointeur grossier — même compromis que `projects-explorer` (question 1 de `04`). Faut-il 44 px partout ou acter le compromis ?
3. **Adresse indicative** : afficher `<nom-normalisé>.<racine>` avec mention d'incertitude, ou ne rien afficher tant que l'unicité n'est pas tranchée serveur (suffixe aléatoire possible) ?
4. **Source des clés suggérées** : `.env.example` lu par le portail (P4a, sans toucher au détecteur déterministe) ou nouveau champ du détecteur (contrat `schema/v1.json` à étendre) ?
5. **Mesure d'usage** : temps jusqu'au déploiement démarré et part des échecs « variables manquantes » corrigés sans ticket — instrumentation produit à prévoir (lot 4) ou essais ponctuels ?
