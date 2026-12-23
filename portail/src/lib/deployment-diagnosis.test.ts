import { describe, expect, it } from 'vitest'
import { diagnoseFailure } from '@/lib/deployment-diagnosis'

describe('deployment-diagnosis', () => {
  it('ne renvoie rien hors échec ou sans journal', () => {
    expect(diagnoseFailure({ status: 'live', logs: 'error', projectId: 'p' })).toBeNull()
    expect(diagnoseFailure({ status: 'failed', logs: '', projectId: 'p' })).toBeNull()
    expect(diagnoseFailure({ status: 'failed', logs: '   ', projectId: 'p' })).toBeNull()
  })

  it('détecte une variable manquante', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Error: required environment variable DATABASE_URL not set',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Une variable d'environnement semble manquante.",
      action: { label: 'Ouvrir les variables', href: '/dashboard/projects/p1?tab=variables' },
    })
  })

  it('ne conclut pas à une variable manquante sur un dump Compose ni sur un échec de sauvegarde', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: [
        '      required: false',
        '    environment:',
        '      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}',
        '      BACKUP_ENCRYPTION_PASSPHRASE: ${BACKUP_ENCRYPTION_PASSPHRASE:-}',
        'pg_dump: error: connection to server at "postgres" (172.18.0.42), port 5432 failed: FATAL:  password authentication failed for user "missions"',
        'service "predeploy-backup" didn\'t complete successfully: exit 1',
      ].join('\n'),
      projectId: 'p1',
    })
    expect(d).toBeNull()
  })

  it('ignore un avertissement Compose de variable non définie', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'The "FOO" variable is not set. Defaulting to a blank string.',
      projectId: 'p1',
    })
    expect(d).toBeNull()
  })

  it('détecte les variables manquantes d’un Compose avec un diagnostic prescriptif', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: [
        'error while interpolating services.api.environment.AURA_API_TOKEN: required variable AURA_API_TOKEN is missing a value: AURA_API_TOKEN est requis',
        'error while interpolating services.api.environment.AURA_API_URL: required variable AURA_API_URL is missing a value: AURA_API_URL est requis',
        'error while interpolating services.api.environment.JWT_SECRET: required variable JWT_SECRET is missing a value: JWT_SECRET est requis (32 caractères minimum)',
        'error while interpolating services.worker.environment.AURA_API_TOKEN: required variable AURA_API_TOKEN is missing a value: AURA_API_TOKEN est requis',
      ].join('\n'),
      projectId: 'p1',
    })
    expect(d).not.toBeNull()
    expect(d?.cause).toContain('AURA_API_TOKEN')
    expect(d?.cause).toContain('AURA_API_URL')
    expect(d?.cause).toContain('JWT_SECRET')
    expect(d?.cause).not.toContain('version en ligne')
    expect(d?.action).toEqual({ label: 'Ouvrir les variables', href: '/dashboard/projects/p1?tab=variables' })
    expect(d?.missingVars).toEqual(['AURA_API_TOKEN', 'AURA_API_URL', 'JWT_SECRET'])
  })

  it('expose une seule variable manquante sans doublon', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'error while interpolating services.api.image: required variable TAG is missing a value',
      projectId: 'p1',
    })
    expect(d?.missingVars).toEqual(['TAG'])
  })

  it("n'expose aucun nom quand la cause générique ne connaît pas les variables", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Error: required environment variable DATABASE_URL not set',
      projectId: 'p1',
    })
    expect(d?.missingVars).toBeUndefined()
  })

  it('détecte une indisponibilité du serveur de build/hébergement', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Server is not functional.\nError type: Illuminate\\Queue\\ManuallyFailedException',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause:
        "Le serveur de build ou d’hébergement ne répond pas correctement. Vérifiez la version actuellement servie avant de relancer. Réessayez le déploiement ; si le problème persiste, vérifiez l’état de l’hébergement.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un problème de port', () => {
    const d = diagnoseFailure({ status: 'failed', logs: 'No open ports detected', projectId: 'p1' })
    expect(d).toEqual({
      cause: "Le port d'écoute de l'application n'a pas été détecté.",
      action: { label: 'Corriger le port', href: '/dashboard/projects/p1/settings#avance' },
    })
  })

  it("détecte un manque d'espace disque", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Error response from daemon: write /var/lib/docker/tmp/docker-builder123: no space left on device',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "L'espace disque du serveur de build ou d'exécution semble insuffisant.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un quota disque dépassé', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'tar: ./node_modules/.cache: Cannot write: Disk quota exceeded\nError: EDQUOT: disk quota exceeded, write',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "L'espace disque du serveur de build ou d'exécution semble insuffisant.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un manque de mémoire', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "La construction ou l'exécution semble avoir manqué de mémoire.",
      action: { label: 'Voir le plan', href: '/dashboard/organization' },
    })
  })

  it('détecte un dépôt inaccessible', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'fatal: could not read from remote repository.\nPlease make sure you have the correct access rights',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le dépôt semble inaccessible (privé ou droits insuffisants).",
      action: { label: 'Vérifier la connexion Git', href: '/dashboard/projects/p1/settings' },
    })
  })

  it('détecte un lockfile npm désynchronisé', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: `npm error code EUSAGE
npm error \`npm ci\` can only install packages when your package.json and package-lock.json or npm-shrinkwrap.json are in sync. Please update your lock file with \`npm install\` before continuing.`,
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: 'Le fichier de verrouillage des dépendances ne correspond pas au gestionnaire de paquets.',
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un lockfile pnpm obsolète (frozen-lockfile)', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'ERR_PNPM_OUTDATED_LOCKFILE  Cannot install with "frozen-lockfile" because pnpm-lock.yaml is not up to date with package.json',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('verrouillage')
  })

  it('détecte un lockfile yarn obsolète', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'error Your lockfile needs to be updated, but yarn was run with `--frozen-lockfile`.',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('verrouillage')
  })

  it('détecte une dépendance pip introuvable', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: `ERROR: Could not find a version that satisfies the requirement django==9.9.9 (from versions: 4.2, 5.0)
ERROR: No matching distribution found for django==9.9.9`,
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: 'La résolution des dépendances a échoué (version introuvable ou contraintes incompatibles).',
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte des contraintes Composer impossibles à résoudre', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: `Loading composer repositories with package information
Your requirements could not be resolved to an installable set of packages.

  Problem 1
    - Root composer.json requires laravel/framework ^12.0, found laravel/framework[11.0.0]`,
      projectId: 'p1',
    })
    expect(d?.cause).toContain('résolution des dépendances')
  })

  it('détecte une gem Bundler introuvable', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: "Could not find gem 'rails (= 9.0.0)' in rubygems repository https://rubygems.org/ or installed locally.",
      projectId: 'p1',
    })
    expect(d?.cause).toContain('résolution des dépendances')
  })

  it('détecte une erreur réseau lors du téléchargement des dépendances', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: `npm ERR! code ETIMEDOUT
npm ERR! errno ETIMEDOUT
npm ERR! network request to https://registry.npmjs.org/react/-/react-18.3.1.tgz failed, reason: connect ETIMEDOUT`,
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: 'Le téléchargement des dépendances a échoué (erreur réseau).',
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte une résolution DNS impossible pour les dépendances', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'error An unexpected error occurred: "https://registry.yarnpkg.com/react: getaddrinfo EAI_AGAIN registry.yarnpkg.com".',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('réseau')
  })

  it("détecte un délai d'attente réseau explicite lors d'un téléchargement", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'dial tcp 104.16.0.35:443: i/o timeout while fetching https://registry.npmjs.org/express',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('réseau')
  })

  it('détecte un Dockerfile introuvable', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'failed to read dockerfile: open /app/Dockerfile: no such file or directory',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: 'Le Dockerfile est introuvable ou son chemin est incorrect.',
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un fichier manquant lors d’un COPY Docker', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Step 5/12 : COPY package-lock.json ./\nCOPY failed: file not found in build context or excluded by .dockerignore: stat package-lock.json: file does not exist',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Un fichier référencé pendant la construction est introuvable (COPY/ADD).",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte une image de base introuvable', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'failed to solve: python:3.99-slim: failed to resolve source metadata for docker.io/library/python:3.99-slim: docker.io/library/python:3.99-slim: not found',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "L'image de base ou de déploiement est introuvable ou inaccessible. Vérifiez le nom, le tag/digest et l’existence de l’image sur le registre.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte un accès refusé au registre d'images (registre privé sans identifiants)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Error response from daemon: pull access denied for ghcr.io/acme/app, repository does not exist or may require \'docker login\': denied: requested access to the resource is denied',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('accès à l’image du registre a été refusé')
    expect(d?.cause).toContain('registre privé')
    expect(d?.action).toEqual({ label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' })
  })

  it('détecte une authentification registre requise', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'unauthorized: authentication required',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('accès à l’image du registre a été refusé')
  })

  it('détecte un échec de chargement des métadonnées d’image (BuildKit)', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'ERROR [internal] load metadata for docker.io/library/node:22-alpine: failed to do request: Head "https://registry-1.docker.io/v2/library/node/manifests/22-alpine": dial tcp: lookup registry-1.docker.io: i/o timeout',
      projectId: 'p1',
    })
    expect(d?.cause).toContain("image de base")
  })

  it('détecte une commande de démarrage manquante', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Nixpacks build failed\nError: No start command could be found',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Aucune commande de démarrage n'a été détectée pour l'application.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte une commande de démarrage manquante (Nixpacks "Please specify a start command")', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: '╔══════════════════════ Nixpacks v1.21.2 ══════════════════════╗\n║ setup      │ nodejs_20                                       ║\n║ build      │ npm run build                                   ║\n╚══════════════════════════════════════════════════════════════╝\nError: Please specify a start command',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Aucune commande de démarrage n'a été détectée pour l'application.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte un build Nixpacks/buildpack qui ne peut pas déterminer comment construire", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Nixpacks build failed\nError: could not determine how to build the app',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le système de build (Nixpacks/buildpack) n'a pas pu déterminer comment construire l'application.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('ne confond pas des phases Nixpacks informatives avec un échec de détection', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Nixpacks v1.21.2\nsetup      │ nodejs_20\nbuild      │ npm run build\nstart      │ npm start\nDone in 12s',
      projectId: 'p1',
    })
    expect(d).toBeNull()
  })

  it('détecte un outil manquant (composer: command not found)', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: '/bin/sh: 1: composer: command not found\nThe command "composer install --no-dev" returned a non-zero code: 127',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Un outil requis pour la construction ou le démarrage est introuvable dans l'environnement.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un outil manquant (bundler: command not found)', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'sh: 1: bundler: command not found',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('outil requis')
  })

  it('détecte un outil manquant (php: command not found)', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'bash: php: command not found',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('outil requis')
  })

  it('détecte un module Go principal introuvable', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'go: cannot find main module, but found .git/config in /app\n\tto create a module there, run:\n\tcd .. && go mod init',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le module Go principal est introuvable (fichier go.mod manquant ou contexte de build incorrect).",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un module Python manquant (ModuleNotFoundError)', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Traceback (most recent call last):\n  File "/app/main.py", line 1, in <module>\n    import fastapi\nModuleNotFoundError: No module named \'fastapi\'',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Un module Python requis est introuvable au démarrage ou à l'exécution.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte une classe Java introuvable au démarrage', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Error: Could not find or load main class com.example.Application\nCaused by: java.lang.ClassNotFoundException: com.example.Application',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Une classe Java requise est introuvable au démarrage.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un refus d’accès au socket Docker', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Got permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock: Post "http://%2Fvar%2Frun%2Fdocker.sock/v1.24/build": dial unix /var/run/docker.sock: connect: permission denied',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "L'accès au démon Docker a été refusé (socket ou permissions insuffisantes).",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte une erreur d'architecture (exec format error)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'standard_init_linux.go:228: exec user process caused: exec format error',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le binaire exécuté est incompatible avec l'architecture du serveur (exec format error).",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un port déjà utilisé au démarrage (EADDRINUSE)', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Error: listen EADDRINUSE: address already in use 0.0.0.0:3000\n    at Server.setupListenHandle [as _listen2] (node:net:1904:16)',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le port demandé est déjà utilisé au démarrage de l'application.",
      action: { label: 'Corriger le port', href: '/dashboard/projects/p1/settings' },
    })
  })

  it('détecte un refus de permission pendant la construction', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: "npm ERR! Error: EACCES: permission denied, mkdir '/.npm'",
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Une opération de construction a échoué faute de permissions (accès refusé).",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('ne confond pas un refus de permission git avec une erreur de build', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'git@github.com: Permission denied (publickey).',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('inaccessible')
  })

  it('détecte un échec de build générique', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'npm ERR! code 1\nCommand failed with exit code 1',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: 'La commande de build a échoué.',
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte une connexion base de données refusée', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: "Error: P1001: Can't reach database server at `postgres:5432`",
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "La connexion à une base de données ou un service dépendant a échoué.",
      action: { label: 'Vérifier les variables', href: '/dashboard/projects/p1?tab=variables' },
    })
  })

  it('détecte une erreur de certificat TLS', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'x509: certificate signed by unknown authority',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('certificat TLS')
  })

  it('détecte une limite de téléchargement d’image (rate limit)', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'toomanyrequests: You have reached your pull rate limit. You may increase the limit by authenticating and upgrading',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('limit')
  })

  it('détecte un dépassement du temps de construction', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'context deadline exceeded',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('temps imparti')
  })

  it('détecte un échec de healthcheck', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'container for service "app" is unhealthy, health check failed',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('santé')
  })

  it('détecte un compose refusé pour raison de sécurité', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: "Compose refusé pour raison de sécurité : le montage de la socket Docker (`/var/run/docker.sock`) donne un contrôle total sur l’hôte et est interdit.",
      projectId: 'p1',
    })
    expect(d?.cause).toContain('Docker Compose')
  })

  it('détecte un plan multi-services sans compose fourni', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: "Ce plan nécessite plusieurs services (app, worker), mais la plateforme ne génère pas de compose multi-services.",
      projectId: 'p1',
    })
    expect(d?.cause).toContain('plusieurs services')
  })

  it('détecte des volumes persistants non montés', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: '[volumes] /app/storage non montés : EFLEX_PERSISTENT_VOLUMES n’est pas activé.',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('volumes persistants')
  })

  it('détecte une erreur remontée par la plateforme d’hébergement', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Coolify: impossible de démarrer le conteneur (erreur serveur).',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "La plateforme d'hébergement a signalé une erreur pendant le déploiement.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un montage de cache BuildKit impossible sur tsconfig.tsbuildinfo', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: `#14 [stage-0  9/11] RUN --mount=type=cache,id=app-tsconfigtsbuildinfo,target=/app/tsconfig.tsbuildinfo next build
0.330 runc run failed: unable to start container process: error during container init: error mounting "/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/159889/fs" to rootfs at "/app/tsconfig.tsbuildinfo": mount src=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/159889/fs, dst=/app/tsconfig.tsbuildinfo, dstFd=/proc/thread-self/fd/14, flags=MS_BIND|MS_REC: not a directory
ERROR: failed to build: failed to solve: process "/bin/bash -ol pipefail -c next build" did not complete successfully: exit code: 1`,
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause:
        "La construction échoue car un fichier `tsconfig.tsbuildinfo` (artefact TypeScript) est traité comme un dossier par un montage de cache. Supprimez ce fichier du dépôt (et ajoutez-le au `.gitignore`/`.dockerignore`), puis videz le cache de build et relancez le déploiement.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte un refus d'accès Git plus précis (HTTP 403)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: "fatal: unable to access 'https://github.com/org/repo.git/': The requested URL returned error: 403",
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le dépôt semble inaccessible (privé ou droits insuffisants).",
      action: { label: 'Vérifier la connexion Git', href: '/dashboard/projects/p1/settings' },
    })
  })

  it("détecte un refus d'accès Git Basic Auth", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'remote: HTTP Basic: Access denied. The provided password or token is incorrect',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('dépôt semble inaccessible')
  })

  it("ne confond pas un message git générique sans motif d'accès avec un dépôt inaccessible", () => {
    expect(
      diagnoseFailure({
        status: 'failed',
        logs: 'git status: nothing to commit, working tree clean',
        projectId: 'p1',
      }),
    ).toBeNull()
  })

  it('détecte un healthcheck qui ne devient pas sain à temps', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Container app-1 did not become healthy in time. Startup probe failed after 30s',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le contrôle de santé de l'application a échoué après le démarrage.",
      action: { label: 'Vérifier le port et les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte un échec de migration de base de données (Prisma)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Error: P3009\nmigrate found failed migrations in the target database',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "L'application des migrations de base de données a échoué.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte un échec de migration de base de données (générique)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'ERROR: knex migration failed to apply: create_users_table',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('migrations de base de données')
  })

  it("ne confond pas une mention de migration sans échec avec une migration échouée", () => {
    expect(
      diagnoseFailure({
        status: 'failed',
        logs: 'Running migrations... 3 migrations applied successfully\nBuild failed with exit code 1',
        projectId: 'p1',
      }),
    ).toEqual({
      cause: 'La commande de build a échoué.',
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte un échec de résolution DNS de domaine", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'curl: (6) Could not resolve host: api.example.com',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "La résolution d'un nom de domaine a échoué (DNS). Vérifiez le domaine, l'URL ou la connectivité réseau.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte un échec DNS getaddrinfo hors contexte dépendances", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Error: getaddrinfo ENOTFOUND db.internal.example.com',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('résolution d\'un nom de domaine')
  })

  it("ne confond pas une résolution DNS de registre avec un échec DNS générique", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Could not resolve host: registry.npmjs.org',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('téléchargement des dépendances')
  })

  it("détecte une commande de démarrage qui échoue (exécutable introuvable)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'starting container process caused: exec: "./start.sh": executable file not found in $PATH',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "La commande de démarrage a échoué : un exécutable ou un module requis est introuvable.",
      action: { label: 'Vérifier la commande de démarrage et les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte une commande de démarrage qui échoue (module Node manquant)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: "Error: Cannot find module '/app/dist/server.js'\nRequire stack:\n- /app/index.js",
      projectId: 'p1',
    })
    expect(d?.cause).toContain('commande de démarrage a échoué')
  })

  it("ne confond pas un outil de build manquant avec une erreur de commande de démarrage", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: '/bin/sh: 1: composer: command not found\nThe command "composer install" returned a non-zero code: 127',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('outil requis pour la construction')
  })

  it("détecte une dépendance native/système manquante (paquet apt)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'E: Unable to locate package libpq-dev',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause:
        "La construction a échoué car une dépendance système ou native est manquante (paquet système, en-tête ou compilateur).",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it("détecte une dépendance native manquante (en-tête C)", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'fatal error: Python.h: No such file or directory\n #include <Python.h>',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('dépendance système ou native')
  })

  it("détecte une contrainte apk insatisfaisable", () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'ERROR: unsatisfiable constraints:\n  openssl-dev-3.1.4-r5:\n    breaks: world[openssl-dev=3.1.4-r4]',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('dépendance système ou native')
  })

  it("ne confond pas un simple 'No such file or directory' hors compilation native", () => {
    expect(
      diagnoseFailure({
        status: 'failed',
        logs: 'cat: /app/config.json: No such file or directory',
        projectId: 'p1',
      }),
    ).toBeNull()
  })

  it('détecte un dépassement de temps de déploiement', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Deployment timed out after 600 seconds waiting for container to become ready',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le déploiement a dépassé le temps imparti avant que l'application ne soit prête.",
      action: { label: 'Voir les journaux', href: '/dashboard/projects/p1?tab=logs' },
    })
  })

  it('détecte un conteneur qui ne démarre pas à temps', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Timed out waiting for the container to start after 120 seconds',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('déploiement a dépassé le temps imparti')
  })

  it('détecte un timeout de démarrage applicatif', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Startup timed out: application did not bind to port 8080',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('déploiement a dépassé le temps imparti')
  })

  it('ne confond pas un timeout de build avec un timeout de déploiement', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'build timed out after 30 minutes',
      projectId: 'p1',
    })
    expect(d?.cause).toContain('construction a dépassé le temps imparti')
  })

  it('détecte un port déjà alloué par Docker', () => {
    const d = diagnoseFailure({
      status: 'failed',
      logs: 'Bind for 0.0.0.0:3000 failed: port is already allocated',
      projectId: 'p1',
    })
    expect(d).toEqual({
      cause: "Le port demandé est déjà utilisé au démarrage de l'application.",
      action: { label: 'Corriger le port', href: '/dashboard/projects/p1/settings' },
    })
  })

  it('ne diagnostique pas un journal sans motif connu', () => {
    expect(
      diagnoseFailure({ status: 'failed', logs: 'quelque chose de totalement différent', projectId: 'p1' }),
    ).toBeNull()
  })
})
