# Migration des agences depuis Vercel — proposition de parcours

> **Statut : proposition, à valider.** Rédigé le 2026-12-07 d'après le code de `main` (import Vercel, transfert de projet, webhook GitHub) et la documentation. **Rien n'a été éprouvé sur un serveur** : les essais E1, E2, E4 de [plan-essais-staging.md](plan-essais-staging.md) restent des prérequis.

## Principe

**L'agence reste propriétaire de tout ce qui est à elle** : son organisation EFLEX, ses dépôts GitHub, ses noms de domaine et ses variables. EFLEX n'héberge pas ses dépôts et ne devient jamais propriétaire d'un projet client. Vous l'**accompagnez** pour la première migration, puis elle administre seule.

## Deux modes

| | Accompagnée (maintenant) | Libre-service (cible produit) |
|---|---|---|
| Qui fait quoi | Vous préparez avec l'agence, en visio | L'agence suit l'assistant seule |
| Pour qui | 1 à 3 agences pilotes | Toutes |
| Condition | Essais E1, E2, E4 réussis | Assistant de migration par projet (issues MIG-4 à MIG-6) |

**Recommandation : commencer en mode accompagné, mais dans l'organisation de l'agence dès le premier jour**, jamais sous votre compte. Construire d'abord sous votre compte puis transférer (la fonction de transfert de projet existe) oblige à refaire la connexion GitHub, les domaines et les variables : plus de travail, plus de risque.

## Qui a quel accès

1. L'agence crée son compte et son organisation (ou vous l'invitez) : **elle est propriétaire**.
2. Elle installe la **GitHub App EFLEX sur son compte ou organisation GitHub**, en limitant l'accès aux dépôts à migrer. Les déploiements automatiques à chaque push en découlent (webhook déjà en place).
3. Vous rejoignez son organisation avec un rôle d'**administrateur d'accompagnement**, ajouté pour la durée de la migration puis **retiré automatiquement** (l'agence peut aussi vous retirer à tout moment). Pas de partage de mot de passe, pas de compte commun.
4. À la fin, l'agence garde le contrôle complet. Vous gardez uniquement l'accès de support de la plateforme, tracé dans le journal d'audit (voir les chantiers d'accès admin : rôles séparés, double authentification, impersonation encadrée).

Ce que vous « donnez » n'est donc pas un accès à modifier : c'est une organisation qui lui appartient dès le départ.

### Installer la GitHub App : à faire par l'agence, pas par vous

Seul un **propriétaire de l'organisation GitHub** (compte ou organisation) peut installer une GitHub App et choisir les dépôts autorisés. Concrètement, en visio avec l'agence :

1. L'agence ouvre les réglages de son compte ou de son organisation GitHub, puis installe la GitHub App EFLEX **uniquement sur les dépôts à migrer** (pas « tous les dépôts »).
2. Côté EFLEX, l'agence relie ensuite son dépôt dans Paramètres → Connexion GitHub (ou lors de la création du projet) : les dépôts privés deviennent lisibles pour l'analyse et les déploiements.
3. Vérifiez ensemble qu'un push sur la branche de production déclenche bien un déploiement (webhook `POST /api/webhooks/github`).

Ne demandez jamais à l'agence ses identifiants GitHub, et n'installez jamais l'App avec votre propre compte sur ses dépôts : les jetons seraient liés à vous, pas à elle, et casseraient à votre départ.

### Accompagnement à durée limitée (rôle admin qui expire seul)

L'accompagnant EFLEX rejoint l'organisation de l'agence avec le rôle **administrateur**, pour une **durée limitée** (30 jours par défaut, 90 au plus) :

- **Octroi** : seul le **propriétaire** (l'agence) peut accorder l'accès, depuis la page Équipe → carte « Accompagnement EFLEX », en saisissant l'adresse e-mail du membre EFLEX. L'octroi est écrit au **journal d'audit** (`organization.accompaniment.grant`) et les autres propriétaires sont **notifiés**.
- **Expiration automatique** : à l'échéance, la ligne d'appartenance est **supprimée** (pas seulement masquée) : les droits disparaissent réellement, y compris sur les chemins internes d'authentification. L'expiration est auditée (`organization.accompaniment.expire`) et notifiée aux propriétaires comme à l'accompagnant. Une passe planifiée toutes les 6 h nettoie même sans activité ; le contrôle d'accès supprime aussi l'accès expiré dès la première requête.
- **Révocation manuelle** : l'agence peut révoquer l'accès à tout moment (bouton « Révoquer l’accès », confirmation demandée). La révocation est auditée (`organization.accompaniment.revoke`) et notifiée des deux côtés.
- **Jamais d'impersonation** : l'usurpation de session reste strictement réservée au support (dépannage tracé), jamais à l'accompagnement de migration.

À la fin de la migration, vérifiez avec l'agence que la carte « Accompagnement » ne liste plus personne.

## Procédure par projet

Chaque projet est migré indépendamment, **Vercel restant en ligne jusqu'à validation**.

1. **Inventaire** : « Importer depuis Vercel » (jeton personnel de l'agence, utilisé une fois) liste les projets, dépôts, commandes et variables. Les variables non relisibles de façon sûre sont signalées « à ressaisir » ; l'agence les saisit elle-même.
2. **Import du dépôt** sur EFLEX (stack détectée, commandes vérifiées, variables importées).
3. **Premier déploiement** sur l'adresse EFLEX du projet (sous-domaine EFLEX) : l'agence teste le site complet, y compris formulaires, paiements, e-mails.
4. **Domaine** : ajouter le domaine personnalisé ; EFLEX affiche les enregistrements DNS à créer et vérifie leur propagation. *Abaisser le TTL à 300 s la veille.*
5. **Bascule** : l'agence modifie l'enregistrement DNS chez son registraire. Vérifier : site servi par EFLEX, HTTPS valide, redirections.
6. **Surveillance** : surveillance du site activée ; l'agence confirme le bon fonctionnement après 24 h.
7. **Retour arrière** : en cas de problème, remettre l'ancien enregistrement DNS (Vercel est resté intact). Supprimer l'ancien projet Vercel **seulement après 1 à 2 semaines**.

### Les certificats ne se transfèrent pas

Il n'y a rien à exporter : le certificat HTTPS est **émis automatiquement par EFLEX** une fois le domaine pointé sur la plateforme. Il existe une courte fenêtre après la bascule DNS pendant laquelle le certificat n'est pas encore émis ; elle doit être mesurée (essai E1) et annoncée aux agences.

## Suivi automatique pour l'agence

- Déploiement automatique à chaque push sur la branche de production (déjà en place).
- Notifications de déploiement réussi ou en échec, avec la cause (diagnostic existant).
- Surveillance continue du site (sondes HTTP, DNS, certificat) : partielle, à finaliser.
- Rapport mensuel par site : à construire.

## Ce qu'il manque aujourd'hui (honnêtement)

- **Aucune preuve sur serveur** du parcours complet (dépôt → site en HTTPS → restauration).
- **Import des domaines et des réglages Vercel** : l'import actuel couvre l'inventaire et les variables, pas les domaines ni la redirection.
- **Pas d'assistant par projet** (état « dépôt / variables / build / DNS / bascule ») : tout est manuel.
- **Un seul serveur** et pas encore de limites de ressources par application : une application peut gêner les autres. Limiter le pilote à des sites à faible trafic.
- **Applications avec fichiers persistants ou plusieurs services** : volumes désactivés en production, compose en parcours guidé partiel. À exclure de la première vague.

## Questions à poser à chaque agence avant de commencer

1. Où sont hébergés les domaines (registraire, DNS) et qui peut modifier les enregistrements ?
2. Les dépôts sont-ils dans une organisation GitHub dont l'agence est propriétaire ?
3. Le site écrit-il des fichiers sur disque, utilise-t-il une base de données, des tâches planifiées, des fonctions « edge » propres à Vercel ?
4. Quel trafic, quelle fenêtre de bascule acceptable, qui valide après la bascule ?
5. Qui reçoit les alertes de déploiement et de disponibilité ?

## Décisions à prendre

- Le modèle « une organisation EFLEX par agence » et la gestion de ses propres clients (organisation par client ou table client) : à trancher avant d'ouvrir plusieurs agences.
- Le statut annoncé aux agences pilotes : **bêta accompagnée**, sans engagement de disponibilité.
