# Audit complet du code — logique et algorithmes

Date : 31 décembre 2026. Périmètre : `portail/src`, `packages/detector`, `packages/renderer`.
Méthode : relecture statique ciblée des modules à forte logique (machine à états,
détection, rendu, file BullMQ, watchdog, déploiements multi-app, quotas, TLS).

## 1. Points forts

- **Machine à états pure et testable** (`deployment-state.ts`) : transitions explicites,
  `planStep` idempotent, pas de régression. Bien conçu.
- **Détection déterministe** (`detect.ts`) : aucune I/O, entrée `RepoSnapshot`,
  précédence documentée. Bonne séparation.
- **Watchdog conditionnel** : mise à jour atomique (`updateMany` avec garde de statut),
  pas d'écrasement concurrent.
- **Aucun type `any`** dans `portail/src/lib` et `worker.ts` (strict TS respecté).
- **Isolation tenant** systématique via `resolveOrganization` (vérifié par tests d'intégration).
- **Chiffrement AES-256-GCM** avec AAD par projet/clé.

## 2. Constats et risques (par sévérité)

### Critique

**C1 — Sondage borné à 10 min, statut non réconcilié (corrigé partiellement).**
`monitorDeployment` fait 200 × 3 s. Si Coolify termine après ou si le statut
textuel n'est pas reconnu, le déploiement restait `deploying`. Correctif appliqué
(vérification finale + trim), mais la fenêtre de 10 min reste une limite structurelle.
Recommandation : passer au webhook Coolify → EFLEX pour supprimer le sondage.

**C2 — 193 `catch(() => …)` silencieux.**
De nombreux appels avalent les erreurs sans log. Cela masque des défaillances
réelles (ex. `cancelRemote` d'un build expiré). Risque : diagnostic impossible
en production.
Recommandation : logger au niveau `warn` dans chaque catch, ou remonter via
`announce`.

**C3 — Reconciliation par minuterie, pas de verrou distribué.**
`runQueueReconciliation` et le watchdog tournent dans chaque instance du portail.
Avec plusieurs instances, exécutions concurrentes possibles (garde `running` locale
seulement). Déjà documenté comme limite connue.
Recommandation : migrer vers un job répétable BullMQ (verrou Redis) avant scaling.

### Majeur

**M1 — `isDeploymentExpired` utilise `createdAt`, pas le début réel du build.**
Un déploiement créé longtemps avant le déclenchement effectif (file saturée)
peut expirer prématurément. Recommandation : stocker `startedAt` (transition
vers `building`) et baser le délai dessus.

**M2 — Multi-app : verrou par app, mais pas de verrou global projet.**
`enqueueProjectDeployment` verrouille par app. Deux déploiements concurrents sur
des apps différentes du même projet peuvent se chevaucher (builds parallèles).
Acceptable pour Coolify, mais à documenter.

**M3 — `planStep` retourne `noop` si déjà plus avancé.**
En reprise, une étape sautée ne re-exécute pas les effets de bord (ex. TLS).
Documenté, mais risque si un effet a échoué silencieusement.

**M4 — Détection : `eflex.json` invalide → `plan: null` sans fallback.**
Comportement voulu (pas de fallback silencieux), mais un fichier mal formé
bloque tout le projet. Recommandation : message d'erreur plus explicite avec
le champ invalide.

**M5 — Renderer : framework inconnu → `RenderError` non récupéré côté worker.**
Le worker doit gérer proprement ce cas (il le fait via `fail`), mais le message
utilisateur pourrait être plus actionnable.

### Mineur

**m1 — `POLL_ATTEMPTS = 200` codé en dur.**
Devrait être configurable via env (comme le timeout) pour les builds lourds.

**m2 — `concurrency: 2` codé en dur dans le Worker.**
Devrait être configurable (`WORKER_CONCURRENCY`).

**m3 — `compareProgressStatus` retourne `null` pour statuts inconnus.**
Cohérent avec le traitement « non terminal », mais peut masquer des typos.

**m4 — Pas de métrique de durée de build.**
Utile pour dimensionner `DEPLOYMENT_TIMEOUT_MINUTES`.

**m5 — `aggregateDeploymentGroup` compte les statuts inconnus comme actifs.**
Comportement défensif voulu, mais peut retarder indéfiniment une notification.

## 3. Algorithmes clés — évaluation

| Algorithme | Complexité | Évaluation |
|---|---|---|
| Détection (`detect`) | O(n fichiers) | Linéaire, déterministe, bon. |
| Walk (`walkRepository`) | O(n) | Bon, segments ignorés centralisés. |
| Agrégation de groupe | O(n) | Bon. |
| Watchdog | O(n déploiements) | Bon, idempotent. |
| Sondage Coolify | O(tentatives) | À remplacer par webhook. |
| TLS `waitForTls` | O(tentatives × délai) | Acceptable. |
| Quotas (`assertProjectQuota`) | O(1) | Bon. |

## 4. Recommandations prioritaires

1. **P0** : Remplacer le sondage Coolify par un webhook de fin de build.
2. **P0** : Logger dans les 193 `catch(() => …)`.
3. **P1** : Stocker `startedAt` et baser le watchdog dessus.
4. **P1** : Rendre `POLL_ATTEMPTS`, `WORKER_CONCURRENCY` configurables.
5. **P2** : Migrer le watchdog/reconcile vers des jobs BullMQ répétables.
6. **P2** : Ajouter des métriques de durée de build.

## 5. Ce qui est bien et ne doit pas changer

- Pureté de `deployment-state.ts` et `detect.ts`.
- Isolation tenant systématique.
- Chiffrement par projet avec AAD.
- Idempotence du worker (reprise après redémarrage).

---

Audit réalisé par relecture statique. Les tests existants (unitaires + intégration)
couvrent une grande partie de cette logique ; lancer `pnpm test` avec
`EFLEX_TEST_DB=1` pour validation complète.
EOF
echo done