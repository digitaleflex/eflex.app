# 18 — Flux critiques de bout en bout

Ce document décrit les interactions entre couches. Il complète les contrats API et les runbooks techniques détaillés.

> **Lecture :** les diagrammes montrent le chemin **actuel** du portail (Coolify). Les étapes marquées *cible* ne sont actives que lorsque le Build Plane séparé / registre immuable est en service (voir matrice des capacités).

## A. Premier déploiement

```mermaid
sequenceDiagram
    autonumber
    actor U as Développeur / Agence
    participant UI as Portail (UI)
    participant API as API Next.js + Prisma
    participant GH as GitHub (lecture)
    participant Q as Redis / BullMQ
    participant W as Worker portail
    participant C as Coolify API
    participant APP as Runtime app

    U->>UI: Crée un projet (repo, branche, env)
    UI->>API: POST /api/projects
    API->>API: resolveOrganization() + contrôle rôle/quota
    API->>GH: Analyse snapshot (détecteur, lecture seule)
    API->>API: Enregistre Project + Deployment(status=queued)
    API->>Q: Enfile job (jobId = deploymentId)
    API-->>UI: 202 { deploymentId, status: "queued" }

    Q->>W: Délivre le job
    W->>API: queued → analyzing → provisioning → building → deploying
    W->>C: Crée/configure app + déploie (build_pack/dockerfile|nixpacks)
    C-->>W: Statut déploiement Coolify
    W->>APP: Contrôle santé / TLS (post-live)
    W->>API: Persiste état final + logs masqués
    API-->>UI: SSE / polling statut + logs
    W-->>U: Notification (live ou failed)
```

**Exemple — états de déploiement (machine d'états réelle)**

```text
queued → analyzing → provisioning → building → deploying → live
                                                        ↘ failed
                                                        ↘ cancelled
```

**Exemple — réponse de création (forme)**

```json
{
  "projectId": "proj_...",
  "deploymentId": "dep_...",
  "status": "queued"
}
```

Points de contrôle :
- La route valide tenant, rôle (`canManageProjects`) et quota avant création.
- L'analyse/détection est côté serveur ; le client n'envoie pas un plan de confiance.
- Un seul déploiement actif par projet (verrou applicatif).
- Le worker est idempotent et peut reprendre après redémarrage.

## B. Push GitHub / redéploiement

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub
    participant WH as POST /api/webhooks/github
    participant API as API + Prisma
    participant Q as Redis / BullMQ
    participant W as Worker portail
    participant C as Coolify

    GH->>WH: push (X-Hub-Signature-256, X-GitHub-Delivery)
    WH->>WH: Vérifie signature HMAC + idempotence (delivery)
    WH->>API: Résout projet + branche de production
    WH->>API: Crée Deployment(status=queued, commitSha)
    WH->>Q: Enfile job (dédup par projet/déploiement actif)
    WH-->>GH: 2xx

    Q->>W: Traite le job
    W->>C: Déploie le commit exact
    W->>API: Met à jour statut/logs + événement + notification
```

Règles :
- Signature webhook vérifiée ; livraison dupliquée ignorée (idempotence par `X-GitHub-Delivery`).
- Le déploiement référence le commit exact du push.
- Un push répété / livraison double ne doit pas créer des déploiements concurrents pour le même projet.

## C. Build ou déploiement échoué

```mermaid
sequenceDiagram
    autonumber
    participant W as Worker portail
    participant C as Coolify API
    participant API as Control Plane (DB/événements)
    participant UI as Portail

    W->>C: Lance build/déploiement
    C-->>W: Échec (build/runtime/healthcheck)
    W->>W: Masque les secrets dans les logs
    W->>API: Persiste status=failed + diagnostic corrélé
    W->>API: Émet événement + notification (échec)
    API-->>UI: Affiche l'étape en échec et les logs sûrs
    Note over C,UI: La version saine précédente reste en place<br/>tant qu'aucune promotion réussie n'a eu lieu.
```

**Exemple — diagnostic exposé (schéma conceptuel)**

```json
{
  "deploymentId": "dep_...",
  "status": "failed",
  "failedStep": "building",
  "message": "La commande de build a échoué (voir logs).",
  "logsRedacted": true
}
```

## D. Incident d'application

```mermaid
sequenceDiagram
    autonumber
    participant M as Sonde / contrôle santé
    participant OBS as Observabilité
    participant API as Control Plane
    participant U as Utilisateur / Opérateur

    M->>OBS: Détecte anomalie (HTTP/DNS/TLS/runtime)
    OBS->>OBS: Confirme + déduplique
    OBS->>API: Crée/met à jour incident (projet)
    API-->>U: Notification (incident)
    U->>API: Consulte diagnostic / ouvre ticket
    M->>OBS: Rétablissement confirmé
    OBS->>API: Clôture incident + notification de rétablissement
```

> État actuel : la santé runtime/TLS est exposée de façon partielle ; la surveillance continue externe par projet est une capacité à compléter/construire (voir matrice).

## E. Sauvegarde / restauration

```mermaid
flowchart TD
    A[Planification / déclenchement] --> B[Dump ou snapshot cohérent]
    B --> C[Chiffrement + copie hors site si configurée]
    C --> D[Vérification intégrité]
    D --> E[Résultat historisé]
    D -->|échec| F[Alerte exploitable]

    G[Demande de restauration] --> H[Sélection sauvegarde compatible]
    H --> I[Restauration en environnement isolé / assistée]
    I --> J[Validation données + application]
    J --> K[Approbation opérateur/client]
    K --> L[Restauration production si approuvée]
    L --> M[Contrôle service + résultat consigné]
```

Règles (véridiques) :
- Sauvegarde ≠ restauration testée.
- Volume ≠ sauvegarde.
- Rollback applicatif ≠ restauration des données (DB/volumes/env/fichiers).
- Une restauration de production exige vérification préalable et approbation.

## F. Demande d'assistance code

```mermaid
flowchart LR
    U[Client] --> T[Ticket rattaché au projet]
    T --> Q[Qualification périmètre + coût]
    Q --> A[Autorisation explicite]
    A --> I[Intervention sur dépôt/branche]
    I --> R[Revue + test]
    R --> D[Déploiement identifié]
    D --> H[Temps passé + résultat consignés]
```

Ne pas effectuer de modification destructive du code ou de la production sans autorisation et traçabilité convenables.
