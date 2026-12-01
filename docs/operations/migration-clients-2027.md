# Playbook de migration client 2027

> **Statut : brouillon opérationnel versionné.**  
> **Portée :** migrations pilotes d'applications clientes vers EFLEX en 2027, dans le cadre du modèle B2B2B (agences/développeurs qui exploitent EFLEX pour leurs clients finaux).  
> **Promesse EFLEX :** production des clients, sous contrôle. Ce playbook ne promet pas une migration sans risque.

## 1. Objectifs

- Migrer **2 à 3 applications pilotes** vers EFLEX avec un périmètre maîtrisé.
- Vérifier, sur des cas réels, la capacité de l'équipe à inventorier, sauvegarder, déployer en parallèle, basculer, observer et revenir en arrière.
- Produire des preuves exploitables avant toute généralisation : ce qui a été sauvegardé, ce qui a été restauré en test, ce qui a été vérifié, ce qui a échoué, et les décisions go/no-go.
- Ne pas exposer Coolify aux clients finaux ; les communications client restent portées par l'agence ou l'opérateur EFLEX.

## 2. Prérequis et limites

### Prérequis

- **Accès complets** : dépôt Git, DNS, hébergeur/source actuelle, base de données, volumes/fichiers, variables d'environnement, certificats/tokens tiers, accès au tableau de bord EFLEX et aux outils d'exploitation.
- **Fenêtre de changement** convenue avec l'agence/client, avec plage de gel des écritures si nécessaire.
- **Sauvegarde récente** de chaque composant persistant avant toute action irréversible.
- **Test de restauration** réalisé hors production pour chaque composant critique avant la bascule. Une sauvegarde non restaurée n'est pas une garantie.
- **Plan de rollback écrit** et validé avant la bascule DNS.
- **Responsable nommé** : un pilote migration, un responsable technique, un contact agence/client.
- **Facturation clarifiée** : le paiement mobile money est traité **manuellement hors plateforme** pour l'instant ; aucune confirmation de paiement automatique EFLEX ne doit être promise.

### Limites explicites

| Limite | Conséquence opérationnelle |
|---|---|
| **Backup ≠ restore testé** | Une sauvegarde réussie ne prouve pas la restaurabilité. Un test de restauration isolé est obligatoire avant go-live. |
| **Volume ≠ sauvegarde** | Un volume persistant n'est pas une sauvegarde. Les fichiers/volumes doivent avoir une copie vérifiable hors du serveur source. |
| **Rollback app ≠ restauration DB/volumes/env** | Revenir à une ancienne version applicative ne restaure ni la base, ni les volumes, ni les variables d'environnement, ni l'état externe. |
| **Coolify invisible côté client** | Ne pas partager d'URL, capture, accès ou jargon Coolify avec le client final. Les preuves techniques internes restent internes. |
| **Pas de PITR généralisé** | Sauf capacité explicitement vérifiée et testée, la perte de données possible va jusqu'au dernier point de sauvegarde/restauration validé. |
| **Dépendances externes** | DNS, fournisseur e-mail/SMS/paiement, API tierces, registres, mobile money manuel et délais humains peuvent bloquer ou retarder la migration. |

## 3. Critères de sélection des 2–3 apps pilotes

Sélectionner 2 à 3 applications représentatives, pas les plus risquées. Le lot pilote doit couvrir des profils différents sans cumuler tous les risques sur la même app.

| Critère | Préférer | Éviter pour le pilote |
|---|---|---|
| Criticité métier | Impact limité ou réversible, fenêtre de maintenance possible | Système critique sans fenêtre d'arrêt, paiement temps réel critique, urgence réglementaire |
| Architecture | Stack déjà supportée par EFLEX, 1 service principal clair | Topologie non validée, dépendances obscures, couplage non documenté |
| Données | Base/volume petit à moyen, restauration testable rapidement | Très gros volume, PITR requis, données sans procédure de restauration |
| Intégrations | Peu d'intégrations externes, webhooks maîtrisés | Nombreux webhooks/signatures, dépendances SaaS non testables |
| DNS/domaine | Domaine contrôlé, TTL maîtrisable, certificat remplaçable | DNS géré par tiers indisponible, contraintes de certificat complexes |
| Équipe | Agence disponible, contact client réactif | Aucun responsable métier/technique pendant la fenêtre |
| Représentativité | Au moins un cas simple, un cas avec base, et si possible un cas avec fichiers/volume | Trois apps trop similaires ou trois apps à risque maximal |

**Décision :** retenir 2 à 3 apps maximum. Chaque app doit avoir une fiche pilote complétée et un go/no-go écrit avant exécution.

## 4. Inventaire pré-migration

Pour chaque application, compléter la fiche pilote avant toute modification. Les champs inconnus doivent être marqués `À confirmer`, jamais devinés.

### Template de fiche app pilote

| Champ | Valeur |
|---|---|
| ID pilote | `PILOT-AAAAMM-XX` |
| Application / client final |  |
| Agence / responsable agence |  |
| Responsable technique EFLEX |  |
| Contact client (nom, canal, disponibilité) |  |
| Environnement source | URL, hébergeur, serveur, accès |
| Dépôt Git / branche / commit de référence |  |
| Type d'app / stack |  |
| Services / processus | web, worker, cron, queue, etc. |
| Base de données | moteur, version, taille, hébergeur, méthode de sauvegarde, méthode de restauration testée |
| Volumes / fichiers persistants | chemins, taille, usage, méthode de copie/restauration |
| Variables d'environnement / secrets | inventaire des clés, source, rotation nécessaire, valeurs sensibles hors ticket |
| Domaines / DNS | domaine principal, sous-domaines, TTL, fournisseur DNS, enregistrements à modifier |
| TLS / certificats | mode actuel, contraintes, responsable |
| Intégrations externes | paiement, e-mail, SMS, webhooks, OAuth, API tierces |
| Contraintes métier | heures creuses, gel des écritures, SLA, RPO/RTO attendus |
| Sauvegarde pré-migration | date, emplacement, checksum/taille, responsable |
| Test de restauration | date, environnement isolé, résultat, preuve |
| Plan de rollback | déclencheurs, étapes, responsable, durée estimée |
| Facturation mobile money | montant, devise, échéance, canal manuel, responsable de confirmation, preuve attendue |
| Décision go/no-go | `GO` / `NO-GO` / `À confirmer` |
| Notes / risques ouverts |  |

## 5. Checklist exécutable

Utiliser cette checklist par application. Cocher uniquement avec une preuve (capture interne, lien de ticket, journal, horodatage, commande, rapport).

### A. Préparation

- [ ] Fiche pilote complétée et revue.
- [ ] Accès Git, DNS, hébergeur source, DB, volumes, secrets et EFLEX confirmés.
- [ ] Fenêtre de migration, gel d'écritures et canaux de communication confirmés.
- [ ] Responsable go/no-go identifié.
- [ ] État de facturation mobile money manuel confirmé ou explicitement hors périmètre de la bascule technique.

### B. Sauvegarde et restauration

- [ ] Sauvegarde base effectuée ; emplacement, horodatage et taille consignés.
- [ ] Sauvegarde volumes/fichiers effectuée ; emplacement, horodatage et taille consignés.
- [ ] Export ou inventaire sécurisé des variables d'environnement réalisé (sans exposer les secrets dans un ticket public).
- [ ] Restauration base testée en environnement isolé ; résultat consigné.
- [ ] Restauration volumes/fichiers testée en environnement isolé ; résultat consigné.
- [ ] Vérification applicative post-restauration effectuée (connexion, lecture/écriture de test, fichiers critiques).

### C. Déploiement parallèle

- [ ] Application créée/configurée dans EFLEX sans impacter la production source.
- [ ] Commit/ref déployé identifié.
- [ ] Variables d'environnement injectées et revues.
- [ ] Base/volumes migrés selon le plan retenu.
- [ ] Santé technique vérifiée (démarrage, logs, HTTP, healthcheck, TLS interne si applicable).
- [ ] Aucun accès Coolify ni détail d'infrastructure interne partagé au client final.

### D. Vérification

- [ ] Smoke tests métier passés.
- [ ] Parcours critiques validés par l'agence/responsable métier.
- [ ] Webhooks/intégrations externes vérifiés ou mis en pause contrôlée.
- [ ] Monitoring/alertes actifs pour la fenêtre de bascule.
- [ ] Plan de rollback relu immédiatement avant bascule DNS.

### E. Bascule DNS

- [ ] TTL abaissé en amont si possible.
- [ ] Changement DNS appliqué et horodaté.
- [ ] Propagation vérifiée depuis plusieurs résolveurs/réseaux.
- [ ] TLS/HTTPS vérifié sur le domaine final.
- [ ] Ancienne production maintenue en lecture seule ou prête à reprendre selon le plan.

### F. Après bascule

- [ ] Surveillance renforcée pendant la période convenue.
- [ ] Incidents, écarts et temps de résolution consignés.
- [ ] Décision de clôture ou rollback documentée.
- [ ] Facturation mobile money manuel confirmée hors plateforme, avec preuve de réception.

## 6. Checklist backup/restore détaillée

| Élément | Sauvegarde | Restauration testée | Preuve | Go/No-Go |
|---|---|---|---|---|
| Base de données | Dump/snapshot horodaté, checksum/taille, emplacement | Restauration dans un environnement isolé, même version majeure si possible | Journal, capture interne, compte de tables/lignes ou smoke test | No-Go si non testé |
| Volumes/fichiers | Copie/archive horodatée, inventaire des chemins | Extraction/montage dans un environnement isolé, fichiers critiques lisibles | Taille, checksum, échantillon de fichiers | No-Go si non testé |
| Variables d'environnement | Inventaire des clés, source de vérité, valeurs stockées de façon sécurisée | Réinjection dans un environnement de test/staging | Diff contrôlé, démarrage app OK | No-Go si incomplet |
| DNS | Export/photographie de la zone avant changement | N/A, mais plan de retour arrière DNS écrit | Capture zone, TTL, horodatage | No-Go si retour impossible |
| Artefact applicatif | Commit SHA/tag/image identifiée | Redéploiement du même artefact possible | SHA/tag, lien CI/build | No-Go si artefact non traçable |

**Règles :**
- Ne pas confondre snapshot fournisseur, volume persistant, dump logique et restauration validée.
- Pour les bases managées EFLEX, suivre [`client-database-backups.md`](./client-database-backups.md) ; pour la base du portail EFLEX, [`backups.md`](./backups.md).
- Pour les volumes, suivre [`volumes.md`](./volumes.md) : absence de sauvegarde automatique par défaut.

## 7. Déploiement parallèle

Le déploiement parallèle vise à réduire le risque de coupure, pas à l'éliminer.

1. **Préparer la cible EFLEX** : projet, domaine de préproduction/staging, variables, base, volumes, accès.
2. **Déployer le même artefact** : même commit/tag ou artefact équivalent ; noter toute différence.
3. **Restaurer les données** : selon le mode retenu (dump/import, copie de volume, resynchronisation). Si des écritures continuent sur la source, définir un gel ou une fenêtre de delta.
4. **Valider en parallèle** : l'ancienne production reste la référence tant que la bascule DNS n'est pas décidée.
5. **Préparer la bascule** : TTL, ordre des changements DNS, vérification TLS, plan de communication, critères de rollback.

**Ne pas** basculer DNS tant que les vérifications critiques ne sont pas vertes ou explicitement acceptées avec risque documenté.

## 8. Vérification

### Vérifications techniques

- L'application démarre sans boucle de crash.
- Les endpoints de santé/réponses HTTP attendues répondent.
- Les logs ne montrent pas d'erreur bloquante (DB, auth, secrets, permissions, fichiers manquants).
- TLS valide sur le domaine cible.
- Les tâches planifiées/workers démarrent uniquement quand leurs dépendances sont prêtes.

### Vérifications métier

- Connexion/authentification.
- Parcours principal de lecture.
- Parcours principal d'écriture.
- Fichiers/upload/téléchargement si applicable.
- Notifications e-mail/SMS/webhooks si applicable.
- Paiements ou actions sensibles : vérifier en mode sûr ; ne pas déclencher de vraie transaction mobile money sans accord explicite.

### Vérifications d'exploitation

- Alertes/monitoring actifs.
- Responsable joignable pendant la fenêtre.
- Procédure de rollback accessible.
- Preuve de déploiement consignée (commit, heure, opérateur, environnement).

## 9. Bascule DNS

1. **Avant bascule** : abaisser le TTL si possible (24–48 h avant, selon contrôle DNS).
2. **Geler les écritures** si la cohérence des données l'exige. Documenter la durée.
3. **Dernière synchronisation** des données si nécessaire (delta DB/fichiers). Sans synchronisation validée, accepter explicitement la perte potentielle de données post-sauvegarde.
4. **Modifier les enregistrements DNS** (A/AAAA/CNAME selon architecture). Horodater le changement.
5. **Vérifier la propagation** : DNS public, réseau agence, réseau client si possible.
6. **Vérifier le service final** : HTTPS, domaine canonique, redirections, cookies/session, intégrations.
7. **Décider** : maintien, surveillance prolongée, ou rollback.

**Rollback DNS** : remettre l'ancien enregistrement ne restaure pas les données créées sur la nouvelle cible. Toute écriture après bascule doit être prise en compte dans la décision.

## 10. Rollback

Le rollback est une décision métier et technique. Il doit être rapide à exécuter, mais ses effets doivent être compris.

### Déclencheurs possibles

- Erreur applicative bloquante non corrigible dans la fenêtre.
- Données incohérentes ou perte de données non acceptable.
- TLS/DNS non stabilisés après délai convenu.
- Intégration critique indisponible.
- Test métier critique échoué.

### Procédure type

1. **Annoncer** la décision de rollback au canal convenu (agence/client/interne).
2. **Geler les écritures** sur la cible si possible.
3. **Basculer le DNS** vers l'ancienne production.
4. **Restaurer l'état nécessaire** : application, DB, volumes, env selon la cause. Ne pas supposer qu'un rollback applicatif suffit.
5. **Vérifier** l'ancien service.
6. **Consigner** : heure, déclencheur, actions, perte de données estimée, prochaine étape.

Voir aussi [`deployment-rollback.md`](./deployment-rollback.md) pour les limites du rollback du portail ; le principe clé est identique : un retour applicatif n'annule pas les migrations/états de données.

## 11. Communication client

Coolify reste invisible côté client. Les messages doivent décrire le service, la fenêtre, les impacts et les décisions, pas l'outillage interne.

### Avant migration

- Objectif, périmètre, fenêtre, impacts possibles, responsabilités.
- Pré-requis côté agence/client : validation contenu, accès, disponibilité, gel éventuel.
- Demander une confirmation écrite du go/no-go.

### Pendant migration

- Heure de début, étapes majeures, incidents, ETA de prochaine communication.
- Langage factuel : « déploiement en cours », « vérifications en cours », « bascule DNS en cours », « rollback déclenché ».

### Après migration

- Résultat : succès, succès avec réserves, ou rollback.
- Points vérifiés, points restants, éventuelle perte de données estimée selon le RPO/RTO réel.
- Prochaine fenêtre ou actions correctives.

### Modèle court

> **Objet :** Migration de l'application `<nom>` — `<date/fenêtre>`  
> **Statut :** planifiée / en cours / terminée / rollback  
> **Impact attendu :** `<aucun / interruption possible / lecture seule / indisponibilité estimée>`  
> **Actions client/agence :** `<validation / gel écritures / tests métier>`  
> **Prochain point :** `<heure>`  
> **Contact :** `<nom + canal>`

## 12. Facturation mobile money manuel hors plateforme

Le paiement mobile money est **manuel et hors plateforme** tant que le flux n'est pas intégré à EFLEX. Il ne doit pas bloquer techniquement une migration déjà validée, sauf décision commerciale explicite.

- **Avant migration** : confirmer le montant, la devise, le bénéficiaire, le canal, l'échéance et la preuve attendue (référence, capture, reçu).
- **Pendant migration** : ne pas conditionner une action technique urgente à une capture d'écran non vérifiée dans un canal non sécurisé.
- **Après migration** : consigner la preuve de réception hors plateforme dans le suivi interne/agence.
- **Traçabilité** : numéro de référence, date/heure, montant, émetteur attendu, personne ayant vérifié.
- **Limite** : EFLEX ne confirme pas automatiquement l'encaissement mobile money, ne réconcilie pas automatiquement, et ne déclenche pas de provisioning sur réception mobile money manuel.

## 13. Critères go/no-go

### Go

Tous les points suivants doivent être vrais :

- Fiche pilote complète, risques ouverts connus.
- Sauvegardes DB/volumes/env réalisées et horodatées.
- Restauration critique testée en environnement isolé.
- Déploiement parallèle vérifié.
- Smoke tests et parcours métier critiques validés.
- Plan de rollback prêt, testé sur le papier, avec responsables.
- Fenêtre, communication et décisionnaire identifiés.
- DNS/TLS maîtrisés.

### No-Go

Stopper si un point critique est vrai :

- Sauvegarde manquante, illisible ou non restaurée en test.
- Données critiques sans stratégie de synchronisation/gel.
- Secret/env manquant ou incertain.
- Domaine/DNS non maîtrisé.
- Intégration critique non vérifiée et sans contournement accepté.
- Aucun responsable disponible pour décider pendant la fenêtre.
- Rollback impossible ou non compris.
- Facturation/périmètre contractuel ambigu avec impact sur l'autorisation de basculer : traiter avant bascule, hors plateforme.

## 14. Métriques de succès

| Métrique | Cible pilote | Comment mesurer |
|---|---|---|
| Apps pilotes migrées | 2 à 3 | Fiches pilotes clôturées |
| Sauvegardes avec restauration testée | 100 % des composants critiques | Checklist backup/restore |
| Rollbacks imprévus | 0 idéalement ; tout rollback documenté | Journal de migration |
| Durée de bascule DNS | Dans la fenêtre convenue | Horodatage changement DNS → service validé |
| Perte de données | ≤ RPO convenu, idéalement aucune perte non acceptée | Comparaison source/cible, décision de gel |
| Incidents majeurs post-bascule (24 h) | 0 bloquant | Monitoring, tickets, canal d'incident |
| Temps de détection incident | < 15 min pendant fenêtre renforcée | Alertes/logs/rapport |
| Temps de décision rollback | < 15 min après déclencheur | Journal d'incident |
| Satisfaction agence/client | Confirmation écrite | Message de clôture |
| Preuves de facturation manuelle | 100 % des cas concernés | Référence/reçu consigné hors plateforme |

## 15. Journal de migration (à remplir)

| Date/heure | App | Étape | Responsable | Résultat | Preuve | Décision |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

## 16. Documents liés

- [`backups.md`](./backups.md) — sauvegarde/restauration de la base du portail EFLEX.
- [`client-database-backups.md`](./client-database-backups.md) — sauvegardes/restaurations des bases managées clients.
- [`volumes.md`](./volumes.md) — volumes persistants, limites et absence de sauvegarde automatique.
- [`deployment-rollback.md`](./deployment-rollback.md) — rollback applicatif et limites liées aux migrations/données.
- [`deployments.md`](./deployments.md) — pipeline de déploiement.
- [`runbook.md`](./runbook.md) — matrice d'incidents et escalade.
- [`billing.md`](./billing.md) — facturation et abonnements ; le mobile money manuel hors plateforme doit être traité comme processus externe.
