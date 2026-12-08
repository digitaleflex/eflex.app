# Suivi automatique des sites clients (#338, agences)

Ce document décrit le suivi automatique d'un site hébergé : déploiement
automatique sur push, notifications de déploiement, surveillance continue et
rapport mensuel. Vérifié sur le code en place ; les points non éprouvés sur un
serveur sont signalés comme tels.

## (a) Déploiement automatique sur push

Chaîne : webhook GitHub (`POST /api/webhooks/github`, signature vérifiée,
idempotence par `X-GitHub-Delivery`) → `enqueueProjectDeployment`
(verrou exclusif par application) → file BullMQ → worker (1 job = 1
application).

Matrice de décision du webhook (verrouillée par
`portail/src/app/api/webhooks/github/route.test.ts`) :

| Push reçu | Décision |
|---|---|
| Branche supprimée (`deleted: true`) ou SHA nul | Ignoré, rien d'enfilé |
| Autre branche que `productionBranch` (repli `branch`) | Ignoré, rien d'enfilé |
| Dépôt homonyme ou autre installation GitHub | Ignoré (corrélation exacte, jamais un suffixe) |
| Branche de production, mono-application | 1 déploiement enfilé sur l'application principale |
| Branche de production, multi-applications, dossiers touchés | Seules les applications touchées partent |
| Branche de production, multi-applications, aucun dossier touché | Rien d'enfilé (compteur `skipped`) |
| Branche de production, charge sans liste de chemins | Toutes les applications (repli prudent) |

Limites : un push pendant un build ne crée pas un second déploiement
concurrent (même verrou que le redéploiement manuel) ; le worker déploie la
tête de la branche au moment du build, pas forcément le SHA du webhook (voir
`docs/operations/deployments.md`).

## (b) Notifications de déploiement réussi ou échoué

À chaque changement de statut, `announceDeploymentStatus`
(`portail/src/lib/deployment-events.ts`) publie l'événement temps réel et,
aux états terminaux, notifie les membres :

- Destinataires : **tous les membres de l'organisation** du projet
  (`memberIds(organizationId)`), chacun pouvant se désinscrire par type et par
  canal dans ses préférences de notification (`NotificationPreference`, absence
  de ligne = activé). Les doublons sont écartés par `dedupeKey`
  (`deployment:<id>:<statut>`, ou `deployment-group:<lot>:<résultat>` pour un
  lot multi-applications, notifié une seule fois en agrégé).
- Échec : le corps contient la **cause probable** quand le diagnostic la
  connaît (`diagnoseFailure` sur les journaux stockés, jamais inventée),
  puis le renvoi vers les journaux. Sans motif reconnu, le texte générique
  (« Ouvrez les journaux… ») est conservé.
- Anti-spam : états intermédiaires silencieux, e-mail uniquement si le canal
  `email` du type est actif et `RESEND_API_KEY` configurée, jamais bloquant
  pour le déploiement.

Il n'existe pas de liste de diffusion par projet : le choix des membres passe
par les préférences individuelles globales. Une liste explicite par projet
(opt-in par site) demanderait un changement de schéma et reste un suivi
possible (voir ci-dessous).

## (c) Surveillance continue

`ProjectSiteMonitor` (`portail/src/lib/site-monitoring.ts`, déjà en place) :
sondes DNS/HTTP/TLS toutes les 5 minutes sur les domaines connus du projet
(applications + domaines personnalisés vérifiés), incident après 2 échecs
consécutifs, notification persistante aux rôles owner/admin puis au
rétablissement, alertes d'expiration TLS (14/7/3/1 jours). Les incidents
alimentent le volet disponibilité du rapport mensuel.

## (d) Rapport mensuel par site

- Page de lecture : `/dashboard/projects/[id]/report?month=AAAA-MM` (cartes
  Déploiements, Disponibilité, Sauvegardes, Non mesuré ; navigation entre
  mois ; impression/PDF).
- API : `GET /api/projects/[id]/report?month=AAAA-MM` (JSON, même garde
  locataire `org-project` que les autres routes du projet) et
  `?format=csv` (export CSV, séparateur `;`, nom `rapport-AAAA-MM.csv`).
- Règle produit : seules des données collectées ; sans sonde, la
  disponibilité affiche « Non mesurée » (jamais un pourcentage inventé) et
  la rubrique « Non mesuré » liste Stockage utilisé, Bande passante, CPU et
  mémoire, Temps d'intervention.
- Tests : `portail/src/lib/site-report.test.ts` (agrégation + CSV).

## Suivis connus (non couverts)

- **Envoi programmé du rapport** (e-mail mensuel à l'agence) : non implémenté.
  Piste : tâche BullMQ répétable mensuelle + préférence d'envoi par
  organisation, en réutilisant `notify` et le gabarit e-mail existant.
- **Liste de diffusion par projet** : destinataires actuels = toute
  l'organisation (désinscription individuelle). Une liste explicite par site
  exigerait un modèle `ProjectNotificationSubscription` + migration Prisma +
  interface de gestion.
- **Cause des lots multi-applications** : la notification de lot reste un
  résumé par application (en ligne / en échec / annulée) sans cause
  individuelle ; la cause détaillée figure dans la notification et les
  journaux de chaque déploiement.
- Essai de bout en bout sur staging (push réel → déploiement → notification →
  rapport) : à rejouer après déploiement, voir
  `docs/operations/plan-essais-staging.md` (E3).
