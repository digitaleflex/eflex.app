# ADR-0019 — Composition UI du portail : primitives, conventions et garde-fous

- **Statut** : Accepté
- **Date** : 2026-12-02
- **Liés** : issue #220 (thème clair unique), `design-plans/ui-refonte/00-audit-page-projet.md`, `design-plans/ui-refonte/01-roadmap.md`, `design-plans/ui-refonte/02-plan-page-projet.md`, `portail/src/lib/design-rules.test.ts`, `portail/src/lib/single-theme.test.ts`

## Contexte

L'audit de l'écran pilote `/dashboard/projects/[id]` (2026-12-01) montre une base saine — tokens HSL centralisés, 0 couleur brute Tailwind hors terminal, primitives `ui/*` existantes, garde-fous `design-rules.test.ts` et axe/Playwright en CI — mais une adoption inégale : 43 cartes ad hoc (deux rayons concurrents), 67 `<button>` natifs stylés à la main, 19 `<table>` / 24 `<select>` / 32 `<input>` natifs, `ui/dialog|tooltip|data-table` jamais importés, 3 implémentations d'onglets, 31 « Chargement… » artisanaux pour 4 `loading.tsx`.

La refonte demandée ne doit pas changer l'identité EFLEX (tokens, Plus Jakarta Sans, navy/bleu, charte `docs/brand/README.md`). Elle doit réduire la dispersion en faisant converger les écrans vers des primitives partagées.

## Décision

### 1. Charte et tokens non négociables

- `portail/src/app/globals.css` reste la source unique des tokens. Pas de couleur brute Tailwind hors exceptions nommées (terminal ANSI).
- Thème clair unique et permanent (issue #220). Aucune variante `dark:` ni sélecteur `.dark` ; la réintroduction du sombre nécessite un ADR qui remplace cette décision et fournit les paires AA complètes.
- Libellés et messages en français. Pas de texte en dégradé, pas d'eyebrow/kicker au-dessus d'un titre, pas de `transition-all`.
- Focus visible partout, cibles tactiles ≥ 44 px, `tabular-nums` pour les valeurs techniques.

### 2. Owners de composition

| Besoin | Owner | Règle |
|---|---|---|
| Action | `components/ui/button.tsx`, `components/link-button.tsx` | Toute action primaire/secondaire/fantôme passe par `Button` ou `LinkButton` avec `variant`/`size`. Pas de constante locale `primaryLinkClass`. |
| Carte / section de page projet | `components/ui/card.tsx`, `components/dashboard/section.tsx` | Rayon carte `rounded-xl` (`--radius`, défaut `Card`). En-tête de section projet : `h2 text-sm font-semibold`, icône `text-primary`, description `text-xs`. |
| État vide | `components/ui/empty-state.tsx` | Aucune liste muette. |
| Retour d'action / alerte | `components/ui/alert` ou `InlineFeedback` (à créer au lot 1) | Remplace les `role="alert"` ad hoc. |
| Champ de formulaire | `Field` (à créer au lot 1) | Label associé, aide, erreur reliée (`aria-describedby`/`aria-invalid`). |
| Tableau dense | `components/ui/data-table.tsx` | Remplace les `<table>` stylés à la main dans les écrans refondus. |
| Dialogue / infobulle | `components/ui/dialog.tsx`, `tooltip.tsx` | Soit adoptés, soit supprimés ; pas de composant mort. |

### 3. Hiérarchie visuelle

- `h1` de page : `font-display text-2xl font-bold tracking-tight`.
- `h2` de section : `text-sm font-semibold` (échelle `SectionCard`), même dans une section repliable.
- `h3` de sous-section : `text-base font-semibold` uniquement quand un niveau sous `h2` est nécessaire.
- Une seule action primaire visible par zone ; secondaires en `outline`/`secondary`, tertiaires en `ghost`.

### 4. États transverses

- Chaque route lourde a un `loading.tsx` avec skeleton aux dimensions du contenu (`PageSkeleton` ou squelette dédié).
- Chaque segment critique (`dashboard`, `admin`, route projet) a un `error.tsx` basé sur `SystemScreen`, avec action de récupération et sans effet de bord.
- Une action asynchrone expose son état (`loading`/`aria-busy`/disabled reason), jamais un bouton muet.

### 5. Garde-fous

- `design-rules.test.ts` est étendu par lot pour empêcher la réintroduction des patterns remplacés (cartes ad hoc, boutons stylés à la main, rayons hors échelle, libellés anglais dans la navigation projet).
- `single-theme.test.ts` reste le garde-fou du thème clair unique.
- `e2e/a11y.spec.ts` reste obligatoire (0 violation serious/critical, 360/768/1440 px).

### 6. Déroulé

Lot 0 cadrage/ADR → lot 1 primitives/garde-fous → lot 2 écrans (un audit + un plan + une PR par écran) → lot 3 états transverses → lot 4 captures/règles de revue. Détail : `design-plans/ui-refonte/01-roadmap.md`.

## Conséquences

**Positives**
- Réduction de la duplication de classes et des comportements divergents.
- Revue plus simple : un écart visuel pointe vers un owner identifiable.
- Les garde-fous CI rendent la régression mesurable.

**Négatives / coût**
- Migration incrémentale : coexistence temporaire d'anciens et nouveaux patterns.
- Certaines primitives (`Field`, `Alert`, `DataTable` réellement adopté) demandent un petit travail initial avant de payer.
- Les écrans volumineux (settings 1175 lignes, coolify-control 1248, analytics 814) devront être découpés avant refonte visuelle.

## Alternatives considérées

- **Refonte totale en une PR** : rejetée. Relecture impossible, risque élevé de régression a11y/fonctionnelle.
- **Migration intégrale vers shadcn/Radix** : rejetée pour l'instant. Coût de migration élevé, primitives locales déjà présentes ; réévaluer seulement si un besoin d'accessibilité complexe le justifie.
- **Nouveau thème/charte** : rejeté. La charte EFLEX est en place et les tokens sont déjà testés.

## Décisions du lot 0 (tranchées)

1. **Vocabulaire de statut** : `lib/project-status.ts` est l'unique source des libellés d'affichage (label + tone + inProgress + group). `lib/deployment-state.ts` reste la machine à états technique et ne porte plus de libellés français : `STATUS_LABELS` y est supprimé, ses consommateurs passent par `statusInfo()`.
2. **Formats de date** : `lib/relative-time.ts` `relativeTime()` est la règle unique (relatif < 7 jours, absolu `dateStyle:'medium'` ensuite). Les `Intl.DateTimeFormat` ad hoc sont remplacés ; la date absolue est exposée en `title` pour la précision.
3. **`darkMode: 'class'` dans Tailwind** : conservé comme inertie inoffensive, documentée dans la config. Le retirer basculerait Tailwind en `darkMode:'media'` et réactiverait `dark:` selon `prefers-color-scheme` (contraire à la décision thème clair unique #220).

## Statut

Accepté (2026-12-03) — lot 1 en cours.

## Date

2026-12-02

## Supersedes / Superseded by

Aucun. Complète les règles UI de `AGENTS.md` et les garde-fous `design-rules.test.ts` / `single-theme.test.ts`.