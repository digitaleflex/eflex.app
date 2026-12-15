# Rétablir l'état d'erreur du segment d'administration

Written against: 3521b78 (arbre de travail modifié)

## Evidence chain

- Surface: toutes les routes `/admin/**` (le segment `app/admin`).
- Problem: `app/admin/error.tsx` n'existe pas. Le seul `error.tsx` de l'application est `app/dashboard/projects/[id]/error.tsx`. Une erreur de rendu dans une page admin remonte donc au `error.tsx` racine (`app/error.tsx`) ou à l'écran par défaut de Next.js, sans contexte d'administration ni action de récupération adaptée. `loading.tsx` n'existe qu'à la racine admin et pour `users`/`audit`.
- Design evidence: ADR-0019 §4 : « Chaque segment critique (`dashboard`, `admin`, route projet) a un `error.tsx` basé sur `SystemScreen`, avec action de récupération et sans effet de bord. » et « Chaque route lourde a un `loading.tsx` avec skeleton aux dimensions du contenu ».
- Owner: `portail/src/app/admin/error.tsx` (à créer), `portail/src/components/system-screen.tsx` (rendu).
- Scope and affected surfaces: le segment admin ; le layout admin (navigation) reste affiché car un `error.tsx` de segment est rendu dans son layout parent.
- Uncertainty: quelles routes admin comptent comme « lourdes » pour un `loading.tsx` dédié ; le plan traite l'erreur (absence certaine) et vérifie le chargement.

## Design decision

Ajouter un `error.tsx` de segment admin qui réutilise `SystemScreen`, sur le modèle exact de la page projet, avec une copie propre à l'administration et deux sorties : réessayer, revenir à la vue d'ensemble. Ne pas ajouter de `loading.tsx` par route tant que le squelette racine n'est pas prouvé inadéquat.

## Reuse

- `SystemScreen`, `SystemLink`, `systemActionClass` (`components/system-screen.tsx`).
- Exemplaire : `app/dashboard/projects/[id]/error.tsx`.
- `AlertTriangle` (`lucide-react`).

## Changes

1. `portail/src/app/admin/error.tsx` (nouveau)
   - Change: composant client (`'use client'`) recevant `{ error, reset }`. Au montage, `console.error('[eflex] Erreur administration', error)`. Rendre :
     `<SystemScreen icon={AlertTriangle} tone="destructive" title="La page d’administration n’a pas pu s’afficher" description={<><p>Une erreur inattendue a interrompu le chargement. « Réessayer » relance la page sans modifier les données ni lancer d’action.</p><p>Si une action venait d’être lancée, vérifiez son résultat dans le journal d’audit avant de la relancer.</p></>} reference={error.digest ?? null} footer={<p>Si l’erreur se répète, <Link href="/status">consultez le statut des services</Link>.</p>}>`
     avec `<button type="button" onClick={reset} className={systemActionClass('primary')}>Réessayer</button>` et `<SystemLink href="/admin">Retour à l’administration</SystemLink>`.
   - Preserve: le layout admin (barre latérale) est rendu par `app/admin/layout.tsx` au-dessus de la frontière d'erreur.
   - Verify: en levant volontairement une erreur dans une page admin de développement, l'écran affiche le titre admin, la référence de digest et les deux actions ; la navigation reste utilisable.

## Scope

- Inherit: toutes les routes `/admin/**` sans `error.tsx` plus spécifique.
- Verify: `app/admin/loading.tsx` reste le squelette par défaut ; vérifier qu'il a la bonne forme pour `/admin/infrastructure` et `/admin/coolify` avant d'en ajouter un.
- Exclude: `dashboard` et la route projet, qui ont ou auront leurs propres frontières dans un autre changement.

## Validation

- Product: une erreur de page admin reste récupérable sans quitter l'administration.
- Interface: rendu de l'erreur à 360/768/1440 px ; focus clavier sur « Réessayer » ; annonce du digest.
- System: le composant réutilise `SystemScreen`, pas un écran d'erreur parallèle.
- Repository: `cd portail && npm run typecheck && npm run lint` → aucune erreur.

## Stop conditions

- Stop si `SystemScreen` exige un contexte client incompatible avec le layout serveur : garder `error.tsx` client et ne déplacer que la copie.
- Stop si le layout admin n'est pas conservé autour de l'erreur : vérifier la position du fichier avant de continuer.

## Design documentation

- Aucune : ADR-0019 §4 décrit déjà la règle ; ce changement l'applique.
