# Architecture Decision Records

> Issue #33. ADRs document significant technical and architectural decisions and prevent undocumented drift.

## Process

1. Copy [`0000-template.md`](0000-template.md) to `NNNN-short-title.md` (next free number).
2. Open a PR with status **Proposed**, linked to an issue.
3. On review: **Accepted** or **Rejected** (rejected ADRs are kept).
4. A later ADR may **Supersede** an accepted one; the old ADR's status becomes `Superseded by ADR-NNNN` and stays in the repository.
5. **Deprecated**: decision no longer relevant, without replacement.

A change is "significant" when it alters a component boundary, a runtime technology, a persistence model, a security boundary, a contract, or a dependency direction.

## Required sections

Context · Decision · Consequences · Alternatives considered (when relevant) · Status · Date · Supersedes / Superseded by.

## Current E-FLEX product decision\n\nFor the current production path, read [ADR-0012](0012-eflex-production-coolify-axiom-paused.md) and the [E-FLEX architecture reference](../architecture/eflex/README.md). ADRs 0001–0011 remain part of the Axiom and platform decision history unless explicitly superseded.\n\n## Index

| ADR | Title | Status |
|---|---|---|
| [0001](0001-platform-domain-separation.md) | Platform / domain separation | Accepted |
| [0002](0002-go-for-engine-and-agent.md) | Go for Engine and Runtime Agent | Accepted |
| [0003](0003-postgresql-persistence.md) | PostgreSQL as primary persistence | Accepted |
| [0004](0004-docker-and-compose-runtime.md) | Docker and Docker Compose before Kubernetes | Accepted |
| [0005](0005-traefik-reverse-proxy.md) | Traefik as initial reverse proxy | Accepted |
| [0006](0006-observability-standards.md) | Observability standards | Accepted |
| [0007](0007-explicit-expert-contracts.md) | Explicit contracts between experts and the Engine | Accepted |
| [0008](0008-agent-engine-communication.md) | Agent ↔ Engine communication model | Proposed |
| [0009](0009-sse-for-realtime.md) | SSE for realtime Console updates | Accepted |
| [0010](0010-deployment-engine-supersedes-orchestrator.md) | Deployment Engine supersedes generic orchestrator state machine | Accepted |
| [0011](0011-coolify-then-axiom.md) | Coolify remains the deployment backend, behind an abstraction before Axiom | Superseded by ADR-0012 |
| [0012](0012-eflex-production-coolify-axiom-paused.md) | E-FLEX production path: portail + Coolify ; Axiom en pause | Proposed |
| [0013](0013-managed-database-capabilities-and-adapters.md) | Capacités et adaptateurs pour les bases managées (Coolify / EFLEX) | Proposed |
| [0014](0014-build-plane-separe.md) | Build Plane séparé : Build Server Coolify d'abord, pipeline compose ensuite | Proposed |
| [0015](0015-error-tracking-sentry-compatible.md) | Suivi des erreurs applicatives via endpoint compatible Sentry | Accepted |
| [0016](0016-axiom-paused-keep-readonly.md) | Axiom maintenu gelé (lecture seule) | Accepted |
| [0017](0017-semver-release-please.md) | SemVer strict, release-please et version globale du monorepo | Accepted |
| [0018](0018-eflex-build-fleet-integration-contract.md) | Contrat d’intégration E-FLEX App ↔ Build Fleet (phase 6) | Accepted |
| [0019](0019-portail-ui-composition-primitives.md) | Composition UI du portail : primitives, conventions et garde-fous | Accepted |
| [0020](0020-generated-multiservice-strategy.md) | Stratégie de déploiement pour les plans multi-services générés (Laravel / workers) | Proposed |

Note: the initial plan named "OpenTelemetry-based observability" for ADR-0006. The accepted ADR-0006 records structured logs + Prometheus-compatible metrics for V0.1, with OpenTelemetry tracing deferred (see ADR text).
