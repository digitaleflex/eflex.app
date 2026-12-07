# Bascule de domaine sans coupure (Vercel → EFLEX) — MIG-6, #337

Runbook opérateur/agence : passer un domaine de Vercel vers EFLEX sans page
d'erreur de certificat durable, avec retour arrière à chaque étape.

## Avant la bascule (J-1)

1. **Abaisser le TTL** de l'enregistrement à 300 s chez le registraire/DNS.
   Sans cela, un retour arrière mettrait des heures à se propager.
2. **Inventaire Vercel** (portail → aide migration, jeton à usage unique) :
   lister les domaines du projet (`POST /api/migrations/vercel/domains`)
   et les redirections de niveau projet. Noter celles de `vercel.json`
   (dépôt) : EFLEX ne les rejoue pas automatiquement.
3. **Ajouter chaque domaine** dans EFLEX (onglet Domaines du projet, ou
   bouton « Ajouter » de l'import Vercel) **sans toucher au DNS** :
   le domaine reste « DNS en attente », aucun trafic ne bouge.
4. **Ne rien supprimer côté Vercel** : le projet Vercel reste en ligne
   1 à 2 semaines après la bascule.

## Bascule (J)

1. Créer l'enregistrement DNS indiqué par l'assistant (CNAME vers
   `eflex.app` pour un sous-domaine, A/AAAA vers l'IP de la plateforme à
   l'apex). Proxy/CDN désactivé (nuage gris) jusqu'à validation.
2. Vérifier dans l'onglet Domaines : la vérification automatique tourne
   (`DNS en attente` → `Domaine actif`), puis `Certificat prêt`.
3. **Essai E1** : le délai « bascule → certificat valide » s'affiche dans
   le détail TLS du domaine (`Délai d'obtention du certificat`,
   `verifiedAt` → `tlsValidAt`). Le noter ici à chaque migration pilote.
4. Tester le site en navigation privée (pas de HSTS en cache) + `curl -sI`.

## Retour arrière (à tout moment)

1. **Remettre l'ancien enregistrement DNS** (celui qui pointait vers
   Vercel) avec le TTL bas : le trafic repart vers Vercel en quelques minutes.
2. **Vérifier que rien n'a été supprimé côté Vercel** : relancer l'import
   des domaines — si l'hôte y figure toujours, le retour est possible.
   Le certificat EFLEX déjà émis reste valide 90 jours pour la prochaine
   tentative : rien n'est perdu.
3. Si la page d'erreur venait du HSTS du navigateur (et non du serveur),
   la tester avec `curl -k` avant de conclure.

## Après stabilisation (J+7 à J+14)

1. Reproduire les redirections Vercel listées « à vérifier » dans
   l'application (ou reverse proxy) et tester chaque URL source.
2. Remonter le TTL à sa valeur normale.
3. Seulement alors : retirer le domaine côté Vercel.
