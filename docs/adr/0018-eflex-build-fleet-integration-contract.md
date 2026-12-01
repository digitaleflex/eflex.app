# ADR-0018 — Contrat d’intégration E-FLEX App ↔ Build Fleet (phase 6)

- **Statut** : Proposé (brouillon pour revue)
- **Date** : 2026-12-01
- **Issue** : #280
- **Liés** : ADR-0012 (portail + Coolify en production, Axiom en pause), ADR-0014 (Build Plane séparé), `eflex-build-fleet` ADR-0007 (frontières produit/runtime), ADR-0010 (reprise du développement)

## Contexte

ADR-0014 définit l’ordre des chemins Build Plane : (1) Build Server Coolify + registre comme chemin de production actuel, (2) Build Fleet développé en parallèle, (3) bascule uniquement après sortie de phase 2 et validation des portes ADR-0002/0004/0005/0006 de Build Fleet. L’issue #280 demande de préparer le contrat d’intégration avant que ces portes soient prouvées, sans implémenter ni basculer la production.

Le portail EFLEX ne doit pas partager de base de données avec Build Fleet, ne doit pas déléguer de déploiement applicatif au Build Agent, et doit conserver Coolify comme chemin de déploiement/runtime tant qu’ADR-0012 est en vigueur.

## Décision

### 1. Readiness gate (bloquant)

Aucune implémentation de production, aucun basculement client et aucune activation de feature flag Build Fleet ne sont autorisés tant que les issues Build Fleet suivantes ne sont pas fermées et prouvées :

- [ ] https://github.com/digitaleflex/eflex-build-fleet/issues/28 — PHASE-2.5 : Brancher l’exécution réelle dans l’agent
- [ ] https://github.com/digitaleflex/eflex-build-fleet/issues/29 — PHASE-2.6 : Preuve E2E source → BuildKit → registre OCI → digest
- [ ] https://github.com/digitaleflex/eflex-build-fleet/issues/30 — PHASE-2.7 : Valider les portes ADR-0002/0004/0005/0006

La sortie de ce gate doit être documentée par une preuve reproductible (logs, digest, registre, environnement, date), pas seulement par la fermeture des issues.

### 2. Frontière des responsabilités

| Composant | Responsabilité | Hors périmètre |
|---|---|---|
| Portail EFLEX (Control Plane) | Auth utilisateur/org, projets, quotas, plan de build, soumission de job, suivi état, audit, décision de déploiement | Exécution build, accès socket Docker prod, push direct d’images par l’agent |
| Build Fleet (Build Plane) | File/build planifié, exécution isolée, logs de build, publication registre, digest immuable, événements de statut | Déploiement applicatif, DNS/TLS, runtime client, base EFLEX partagée |
| Registre OCI privé | Stockage des images par digest, politiques d’accès lecture/écriture séparées | Logique métier EFLEX |
| Coolify (Runtime/Deploy) | Déploiement runtime à partir d’une image par digest ou chemin existant autorisé | Construction des images source client |

### 3. Contrat de soumission (proposé)

API service-à-service versionnée, préfixe `/v1`, authentification par identité de service (pas de secret partagé ad hoc dans le payload). Le contrat final doit être publié en OpenAPI/JSON Schema versionné avant implémentation.

**Soumission** — `POST /v1/builds`

Champs minimaux proposés :

```json
{
  "contractVersion": "1.0",
  "idempotencyKey": "uuid",
  "tenant": { "organizationId": "...", "projectId": "...", "deploymentId": "..." },
  "source": {
    "provider": "github",
    "repository": "owner/repo",
    "ref": "sha-or-ref",
    "commitSha": "40-hex"
  },
  "build": {
    "kind": "dockerfile|compose-image|nixpacks",
    "contextPath": ".",
    "dockerfilePath": "Dockerfile",
    "buildArgs": { "KEY": "value" },
    "cachePolicy": "default"
  },
  "artifact": {
    "registry": "registry.example",
    "repository": "eflex/org/project/app",
    "tagStrategy": "deployment-id"
  },
  "callback": {
    "eventsUrl": "https://portail.example/internal/build-events",
    "signatureVersion": "v1"
  }
}
```

Contraintes :
- `idempotencyKey` obligatoire ; une soumission rejouée ne crée pas un second build.
- Les secrets de build sont référencés par identifiants opaques/handles, jamais injectés en clair dans les logs ou événements.
- Le payload ne transporte pas de secrets de production runtime.

**Statut** — `GET /v1/builds/{buildId}`

États proposés : `queued`, `running`, `succeeded`, `failed`, `cancelled`, `expired`. La réponse inclut `buildId`, `tenant`, `status`, `timestamps`, `digest` (uniquement sur succès), `logRef`, `errorCode` (sur échec), `contractVersion`.

### 4. Événements / webhooks (proposé)

Événements versionnés, signés, idempotents (`eventId`), avec ordre partiel par `buildId`.

Types minimaux :
- `build.queued`
- `build.running`
- `build.log_chunk` (référence/flux, pas de secrets)
- `build.succeeded` — inclut `digest` immuable (`sha256:...`)
- `build.failed` — inclut `errorCode` sûr, sans fuite de secrets
- `build.cancelled`

Exigences :
- Signature HMAC ou équivalent avec rotation de clé documentée.
- Rejeu toléré côté EFLEX (idempotence par `eventId`).
- Les consommateurs EFLEX ne déploient jamais un tag mutable comme source de vérité ; le déploiement runtime utilise le digest.

### 5. Mapping tenant/projet

- Chaque job Build Fleet porte `organizationId`, `projectId`, `deploymentId` EFLEX.
- EFLEX conserve la source de vérité métier (projet, déploiement, audit, permissions).
- Build Fleet ne lit pas la base EFLEX. EFLEX ne lit pas la base Build Fleet.
- Les logs bruts peuvent être stockés côté Build Plane ; EFLEX n’expose que des résumés/flux sanitisés conformément à #282 / politique de redaction.

### 6. Handoff runtime

- Succès build = image poussée en registre + `digest` immuable retourné.
- EFLEX déclenche le déploiement Coolify en référençant le digest (chemin `dockerimage`/image par digest selon capacité Coolify). Aucun tag mutable n’est utilisé pour la promotion production.
- Docker Compose multi-images : chaque service construit reçoit son digest ; le déploiement compose référence des images figées. Ce chemin reste phase ultérieure, après validation du chemin simple.

### 7. Migration contrôlée depuis Coolify direct

Plan proposé :
1. **Shadow mode** (après readiness) : soumettre certains builds à Build Fleet sans impacter le déploiement prod, comparer durée/taux d’échec/digest.
2. **Canary** : activer par feature flag pour projets internes/représentatifs, avec rollback instantané vers Coolify direct.
3. **Progressive rollout** : par type de build/projet, quotas et monitoring.
4. **Default** : seulement après SLO/erreurs acceptables et runbook validé.

Rollback : désactiver le feature flag `EFLEX_BUILD_FLEET_ENABLED` (ou équivalent) ramène les nouveaux builds au chemin Coolify direct ; les déploiements déjà en cours par digest restent valides.

## Conséquences

### Positives
- Contrat explicite avant code, réduisant le risque d’intégration implicite.
- Séparation claire Control Plane / Build Plane / Runtime.
- Déploiements reproductibles par digest.

### Négatives / contraintes
- Effort de spécification OpenAPI/schéma et d’auth service-à-service.
- Dépendance à la maturité réelle de Build Fleet (readiness non atteinte).
- Complexité opérationnelle supplémentaire (registre, signatures, idempotence, observabilité).

## Alternatives considérées

1. **Intégrer Build Fleet maintenant** : rejeté ; portes de readiness non prouvées, risque production élevé.
2. **Continuer uniquement avec Build Server Coolify** : acceptable court terme (ADR-0014 chemin 1), mais ne couvre pas le besoin de pipeline compose multi-images et de contrôle fin long terme.
3. **Base de données partagée** : rejeté ; couplage fort, frontière de sécurité et responsabilité floue.
4. **Déploiement direct par Build Agent** : rejeté ; viole ADR-0007 Build Fleet et la séparation des responsabilités.

## Questions ouvertes

- Moteur Go à terme : Axiom reste gelé (ADR-0012/0016). Toute convergence Axiom/Build Fleet nécessite un ADR dédié avant phase 3.
- Choix final du mécanisme d’auth service-à-service (mTLS, JWT signé, token court porté par gestionnaire de secrets).
- Format exact du flux de logs (chunks signés, SSE interne, ou référence objet stocké).
- Politique de rétention des artefacts/logs Build Fleet.

## Critères d’acceptation (issue #280)

- [ ] ADR accepté décrivant le contrat et les limites.
- [x] Contrat API/événements documenté (OpenAPI/Schéma) et versionné — voir [`build-fleet-v1.openapi.yaml`](../architecture/eflex/contracts/build-fleet-v1.openapi.yaml) (brouillon v1.0).
- [x] Plan de migration/rollback depuis le chemin Coolify build défini (section 7).
- [ ] Implémentation explicitement bloquée tant que la checklist « Readiness Build Fleet » n’est pas complète.
