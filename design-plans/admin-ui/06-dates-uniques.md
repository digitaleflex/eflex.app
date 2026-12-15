# Un seul format de date dans l'administration

Written against: 3521b78 (arbre de travail modifié)

## Evidence chain

- Surface: pages d'administration et composants admin.
- Problem: quatre rendus pour la même donnée.
  - `Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })` : `payments/page.tsx:16`, `deployments/page.tsx:29`, `deployments/[id]/page.tsx:28`, `monitoring/page.tsx:11`, `infrastructure/page.tsx:29`.
  - `dateStyle: 'full', timeStyle: 'medium'` : `deployments/[id]/page.tsx:28`.
  - `new Date(...).toLocaleString('fr-FR')` : `support/page.tsx:98`, `support/[id]/page.tsx:144,152`.
  - `TimeFr` : `organizations/page.tsx:332`, `organizations/[id]/page.tsx:148,174,249,250,341`, etc.
  - `coolify-control.tsx:21-22` ajoute son propre helper.
- Design evidence: ADR-0019, décisions du lot 0 §2 : « `lib/relative-time.ts` `relativeTime()` est la règle unique [...] Les `Intl.DateTimeFormat` ad hoc sont remplacés ; la date absolue est exposée en `title` pour la précision. » `components/admin/time-fr.tsx:10-13` est déjà l'owner absolu de l'administration (date locale + UTC complète au survol, exigence #27).
- Owner: `portail/src/components/admin/time-fr.tsx` (date absolue), `portail/src/lib/relative-time.ts` (récence).
- Scope and affected surfaces: `app/admin/**` et `components/admin/**`.
- Uncertainty: la fiche déploiement affiche aujourd'hui une date complète (`dateStyle: 'full'`) ; `TimeFr` ne l'exprime pas. Le plan étend `TimeFr` plutôt que de garder un formateur local.

## Design decision

Interdire tout formateur de date local dans l'administration. Deux owners seulement : `relativeTime()` quand la récence est l'information (file, dernier déploiement), `TimeFr` pour toute date absolue. `TimeFr` reçoit une option `variant?: 'short' | 'long'` pour couvrir la fiche déploiement sans dupliquer `Intl`.

## Reuse

- `TimeFr` (`components/admin/time-fr.tsx`) : `value`, `className`, `dateOnly`.
- `relativeTime` (`lib/relative-time.ts`).
- Exemplaire : `app/admin/organizations/[id]/page.tsx:148` (`<TimeFr value={organization.createdAt} dateOnly />`).

## Changes

1. `portail/src/components/admin/time-fr.tsx`
   - Change: ajouter `variant?: 'short' | 'long'` (défaut `short`). `short` = comportement actuel ; `long` = `dateStyle: 'full', timeStyle: 'medium'` avec le même `title` UTC.
   - Preserve: `dateOnly`, le `title` UTC, le repli « — », le rendu serveur.
   - Verify: aucune page n'a plus besoin de son propre `Intl.DateTimeFormat`.

2. Remplacer les formateurs locaux
   - `app/admin/support/page.tsx:98` et `app/admin/support/[id]/page.tsx:144,152` → `<TimeFr value={...} />`.
   - `app/admin/payments/page.tsx:16,120` → `<TimeFr value={payment.createdAt} />`.
   - `app/admin/deployments/page.tsx:29,332` → `<TimeFr value={deployment.createdAt} />`.
   - `app/admin/deployments/[id]/page.tsx:28,139,209,213` → `<TimeFr value={...} variant="long" />`.
   - `app/admin/monitoring/page.tsx:11-12,123,129,171-172` → `<TimeFr ... />` / `<TimeFr ... dateOnly />`.
   - `app/admin/infrastructure/page.tsx:29-30` et ses usages → `<TimeFr ... />`.
   - `components/admin/coolify-control.tsx:21-22` → supprimer le helper et rendre `<TimeFr ... />`.
   - Preserve: les `title` UTC et les `dateTime` ISO déjà posés par `TimeFr`.
   - Verify: aucune perte d'information (l'UTC reste au survol).

3. Garder `relativeTime` là où la récence est le sujet
   - `deployments/page.tsx:291`, `projects/page.tsx:227,280`, `deployments/[id]` pour « créé il y a… ».
   - Change: ne pas convertir ces usages en date absolue.
   - Preserve: `relativeTime(date, now)` avec le `now` de la page.

## Scope

- Inherit: toutes les pages admin qui affichent une date.
- Verify: `coolify-control.tsx` est un composant client ; vérifier que `TimeFr` (serveur) reste utilisable comme composant partagé sans `'use client'` — sinon le rendre compatible client sans changer son rendu.
- Exclude: les formats de durée (`formatDuration`, `deploymentDuration`), qui ne sont pas des dates.

## Validation

- Product: une même date se lit pareil sur toutes les pages admin, avec la précision UTC au survol.
- Interface: `support`, `payments`, `deployments`, `deployments/[id]`, `monitoring`, `infrastructure`, `coolify` ; vérifier le rendu à 360 px et le survol du `title`.
- System: `grep -R "Intl.DateTimeFormat\|toLocaleString" portail/src/app/admin portail/src/components/admin` → vide.
- Repository: `cd portail && npm run typecheck && npm run lint` → aucune erreur.

## Stop conditions

- Stop si `TimeFr` doit devenir client pour fonctionner dans `coolify-control.tsx` : extraire un petit formateur partagé dans `lib/format-date.ts`, utilisé par les deux, plutôt que dupliquer `Intl`.
- Stop si une page a besoin d'un fuseau autre que local/UTC : ouvrir une décision séparée, ne pas ajouter d'option locale.

## Design documentation

- Après acceptation : préciser dans ADR-0019 lot 0 §2 que `TimeFr` est l'owner de la date absolue en administration et `relativeTime` celui de la récence, et que tout `Intl.DateTimeFormat` local est interdit.
