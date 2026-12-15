# Un seul rayon et un seul rythme vertical pour les surfaces d'administration

Written against: 3521b78 (arbre de travail modifié)

## Evidence chain

- Surface: `/admin`, `/admin/infrastructure`, `/admin/monitoring` et les panneaux analytiques de la vue d'ensemble.
- Problem: deux échelles pour un même rôle.
  - Rythme de page : `space-y-6` sur la majorité des pages, `space-y-8` sur `monitoring/page.tsx:55` et `infrastructure/page.tsx:83`, `space-y-10` sur `admin/page.tsx:74`.
  - Rayon de panneau : `Card` vaut `--radius` (`card.tsx:14`, soit 8 px) ; les panneaux de `metrics.tsx:64,160,279,358` et de `admin/page.tsx:56,229` valent `rounded-xl` (10 px) ; `infrastructure/page.tsx:694` vaut `rounded-2xl` (12 px) alors que ses voisins sont en `rounded-xl`.
- Design evidence: `globals.css:54-63` définit l'échelle (`--radius: var(--radius-lg)` = 8 px, `--radius-xl` = 10 px, `--radius-2xl` = 12 px) et `tailwind.config.ts:92-102` la relie aux utilitaires. ADR-0019 §2 dit « Rayon carte `rounded-xl` (`--radius`, défaut `Card`) » : c'est la contradiction d'origine, car `rounded-xl` ne vaut pas `--radius`.
- Owner: `globals.css` (tokens), `components/ui/card.tsx` (surface), pages et `components/admin/metrics.tsx` (consommateurs).
- Scope and affected surfaces: les trois pages citées et les panneaux analytiques ; pas les dialogues ni les surfaces flottantes.
- Uncertainty: changer le token global changerait toutes les cartes du portail ; le plan tranche de garder le token et de corriger la documentation.

## Design decision

Un rythme unique pour les pages d'administration (`space-y-6`, déjà majoritaire) et un rayon unique pour les surfaces encadrées (`--radius`, porté par `Card`, soit 8 px). Les panneaux ad hoc deviennent des `Card` quand c'est possible, sinon `rounded-lg` (qui pointe sur `--radius-lg`, donc la même valeur que `Card`). L'ADR est corrigé pour dire la vérité du token.

## Reuse

- `Card` (`components/ui/card.tsx`).
- `--radius`, `--radius-lg`, `--space-stack` (`globals.css`).
- Exemplaires : `app/admin/users/page.tsx:104` (`space-y-6`), `app/admin/organizations/[id]/page.tsx:236` (surfaces en `Card`).

## Changes

1. `portail/src/app/admin/page.tsx`
   - Change: ligne 74 `space-y-10` → `space-y-6` ; lignes 56 et 229, `rounded-xl` → `rounded-lg` (ou `Card` pour le bloc `details`).
   - Preserve: l'ordre des sections et la hiérarchie.
   - Verify: même espacement vertical que `/admin/users`.

2. `portail/src/app/admin/monitoring/page.tsx`
   - Change: ligne 55 `space-y-8` → `space-y-6`.
   - Preserve: les deux grandes sections.

3. `portail/src/app/admin/infrastructure/page.tsx`
   - Change: ligne 83 `space-y-8` → `space-y-6` ; ligne 694 `rounded-2xl` → `rounded-lg`.
   - Preserve: les `details` repliables et leurs `rounded-xl` internes s'ils sont voulus plus grands ; sinon les aligner aussi sur `rounded-lg`.

4. `portail/src/components/admin/metrics.tsx`
   - Change: remplacer les conteneurs `rounded-xl border bg-card` par `Card` (ligne 64 avec `border-warning/40`, 160, 279 avec `border-destructive/30`, 358).
   - Preserve: `aria-labelledby`, les bordures sémantiques, les paddings `p-5`.
   - Verify: le rayon rendu est identique à celui des autres cartes admin.

## Scope

- Inherit: tous les panneaux qui composaient `Card` sans l'utiliser reçoivent le rayon du token.
- Verify: les `rounded-xl` restants dans `app/admin/**` et `components/admin/**` sont justifiés (surfaces plus grandes, pas des cartes).
- Exclude: les dialogues, infobulles et surfaces flottantes, qui peuvent garder un rayon plus grand par rôle.

## Validation

- Product: aucune différence fonctionnelle ; seuls l'espacement et le rayon changent.
- Interface: `/admin`, `/admin/monitoring`, `/admin/infrastructure` à 360/768/1440 px ; comparer côte à côte avec `/admin/users`.
- System: `grep -R "space-y-8\|space-y-10" portail/src/app/admin` → vide ; `grep -R "rounded-2xl" portail/src/app/admin portail/src/components/admin` → uniquement des exceptions justifiées.
- Repository: `cd portail && npm run typecheck` → aucune erreur ; `pnpm vitest run portail/src/lib/design-rules.test.ts` → vert.

## Stop conditions

- Stop si un `rounded-xl` s'avère être une surface flottante (dialogue, menu) : l'exclure explicitement.
- Stop si convertir un panneau en `Card` casse une bordure sémantique (`border-warning/40`, `border-destructive/30`) : garder le `div` et utiliser `rounded-lg`.

## Design documentation

- Après acceptation : corriger ADR-0019 §2, ligne « Rayon carte `rounded-xl` (`--radius`, défaut `Card`) », en « Rayon carte `--radius` (8 px, porté par `Card`) ; ne pas utiliser `rounded-xl` pour une carte ».
