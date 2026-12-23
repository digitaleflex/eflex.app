/**
 * Diagnostic heuristique des échecs de déploiement, en français.
 * Ne renvoie une cause que sur des motifs observables ; sinon null (aucune invention).
 */

export type DiagnosisAction = { label: string; href: string }

export interface Diagnosis {
  cause: string
  action: DiagnosisAction
  /**
   * Noms des variables manquantes quand la cause est certaine (règle
   * `compose-missing-env`). Absent sinon : le formulaire de saisie sur place
   * (#330) ne s'affiche que dans ce cas.
   */
  missingVars?: string[]
}

type Rule = {
  id: string
  test: (text: string) => boolean
  cause: string | ((text: string) => string)
  action: (projectId: string) => DiagnosisAction
  /** Noms structurés quand la règle les connaît avec certitude. */
  vars?: (text: string) => string[]
}

/**
 * Une preuve de variable d'environnement manquante doit tenir sur UNE ligne.
 * Un simple « required » (ex. `required: false` d'un dump Compose) ne doit jamais
 * suffire, même si un autre endroit du journal parle d'« environment ».
 */
const MISSING_ENV_LINE_PATTERNS: RegExp[] = [
  /\b(?:environment\s+variable|env(?:ironment)?\s+var(?:iable)?)\b[^\n]*\b(?:missing|not\s+set|undefined|required|empty)\b/i,
  /\b(?:missing|not\s+set|undefined)\b[^\n]*\b(?:environment\s+variable|env(?:ironment)?\s+var(?:iable)?)\b/i,
  /\bprocess\.env\.[A-Z][A-Z0-9_]*\b[^\n]*\b(?:undefined|missing|null)\b/i,
  /\b[A-Z][A-Z0-9_]{2,}\b[^\n]*\b(?:is\s+not\s+set|not\s+defined|is\s+missing)\b/i,
]

const BENIGN_ENV_LINES: RegExp[] = [
  /All required ARG declarations already exist/i,
  /^\s*required:\s*(?:true|false)\s*$/i,
  /variable is not set\. Defaulting to a blank string/i,
]

function hasMissingEnvEvidence(text: string): boolean {
  return text.split(/\r?\n/).some((line) => {
    if (!line.trim() || BENIGN_ENV_LINES.some((re) => re.test(line))) return false
    return MISSING_ENV_LINE_PATTERNS.some((re) => re.test(line))
  })
}

const RULES: Rule[] = [
  {
    id: 'repo-private',
    test: (t) =>
      /repository not found|permission denied \(publickey\)|could not read from remote repository|fatal: could not read|Host key verification failed|remote: HTTP Basic: Access denied|remote: Invalid username or password|could not read Username for|fatal: unable to access .*returned error: (401|403|404)/i.test(
        t,
      ) ||
      // « authentication failed » seul est trop générique (Postgres, Redis, registre…) :
      // n'accepter que les formes propres à Git.
      /fatal: authentication failed|remote: .*authentication failed|authentication failed for 'https?:\/\//i.test(t),
    cause: "Le dépôt semble inaccessible (privé ou droits insuffisants).",
    action: (id) => ({ label: 'Vérifier la connexion Git', href: `/dashboard/projects/${id}/settings` }),
  },
  {
    id: 'compose-missing-env',
    test: (t) =>
      /required variable\s+[A-Z][A-Z0-9_]*\s+is missing a value/i.test(t) ||
      /error while interpolating/i.test(t) && /missing a value/i.test(t),
    cause: (text) => {
      const vars = extractComposeMissingEnvVars(text)
      const list = vars.length > 0 ? vars.join(', ') : 'certaines variables requises'
      const prefix =
        vars.length === 1
          ? `La variable d'environnement ${list} est manquante`
          : `Des variables d'environnement sont manquantes (${list})`
      return `${prefix}. Ajoutez-les dans les variables du projet puis relancez le déploiement.`
    },
    action: (id) => ({ label: 'Ouvrir les variables', href: `/dashboard/projects/${id}?tab=variables` }),
    vars: extractComposeMissingEnvVars,
  },
  {
    id: 'missing-env',
    test: hasMissingEnvEvidence,
    cause: "Une variable d'environnement semble manquante.",
    action: (id) => ({ label: 'Ouvrir les variables', href: `/dashboard/projects/${id}?tab=variables` }),
  },
  {
    id: 'healthcheck-failed',
    test: (t) =>
      /health ?check.*(fail|unhealthy|timeout)|container .* (unhealthy|did not become healthy)|Readiness probe failed|Liveness probe failed|Startup probe failed|did not become healthy in time/i.test(
        t,
      ),
    cause: "Le contrôle de santé de l'application a échoué après le démarrage.",
    action: (id) => ({ label: 'Vérifier le port et les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'port',
    test: (t) =>
      /no (open )?ports? detected|port .*not (found|listening)|exposed port|health ?check.*(fail|timeout)/i.test(
        t,
      ),
    cause: "Le port d'écoute de l'application n'a pas été détecté.",
    action: (id) => ({ label: 'Corriger le port', href: `/dashboard/projects/${id}/settings#avance` }),
  },
  {
    id: 'disk-space',
    test: (t) =>
      /no space left on device|\bENOSPC\b|\bEDQUOT\b|disk quota exceeded|insufficient (disk )?space|write .*no space left|not enough (disk )?space/i.test(
        t,
      ),
    cause: "L'espace disque du serveur de build ou d'exécution semble insuffisant.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'oom',
    test: (t) =>
      /out of memory|\boom\b|killed process|exit code 137|javascript heap out of memory|Cannot allocate memory/i.test(
        t,
      ),
    cause: "La construction ou l'exécution semble avoir manqué de mémoire.",
    action: () => ({ label: 'Voir le plan', href: '/dashboard/organization' }),
  },
  {
    id: 'lockfile-mismatch',
    test: (t) =>
      /npm ci`? can only install packages when your package\.json and package-lock\.json|npm ERR! code EUSAGE/i.test(
        t,
      ) ||
      /ERR_PNPM_OUTDATED_LOCKFILE|Cannot install with "frozen-lockfile" because pnpm-lock\.yaml/i.test(t) ||
      /Your lockfile needs to be updated, but yarn was run with `--frozen-lockfile`|YN0028/i.test(t) ||
      /lockfile.*(out of date|needs to be updated)|package-lock\.json.*out of sync/i.test(t),
    cause: 'Le fichier de verrouillage des dépendances ne correspond pas au gestionnaire de paquets.',
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'deps-resolution',
    test: (t) =>
      /Could not find a version that satisfies the requirement|No matching distribution found for/i.test(t) ||
      /Your requirements could not be resolved to an installable set of packages/i.test(t) ||
      ((/because these conflicting requirements exist|SolverProblemError/i.test(t)) && /poetry|pyproject/i.test(t)) ||
      /Could not find gem '[^']+' in|Bundler::GemNotFound/i.test(t),
    cause: 'La résolution des dépendances a échoué (version introuvable ou contraintes incompatibles).',
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'dockerfile-missing',
    test: (t) =>
      /failed to read dockerfile|Cannot locate specified Dockerfile|unable to prepare context: unable to evaluate symlinks in Dockerfile path/i.test(
        t,
      ) ||
      /open .*Dockerfile: no such file or directory/i.test(t),
    cause: 'Le Dockerfile est introuvable ou son chemin est incorrect.',
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'copy-missing',
    test: (t) =>
      /COPY failed:.*(file not found|not found)|ADD failed:.*(file not found|not found)/i.test(t) ||
      /failed to compute cache key:.*not found/i.test(t),
    cause: "Un fichier référencé pendant la construction est introuvable (COPY/ADD).",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'image-registry-auth',
    test: (t) =>
      /unauthorized:?\s*(authentication required|incorrect username or password)|requested access to the resource is denied|access forbidden/i.test(
        t,
      ) ||
      (/\bpull access denied\b/i.test(t) && !/repository does not exist/i.test(t)),
    cause:
      "L’accès à l’image du registre a été refusé. Vérifiez que l’image et le tag existent ; pour un registre privé, les identifiants doivent être configurés sur le serveur d’hébergement (registre Docker du serveur) par un administrateur.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'base-image-missing',
    test: (t) =>
      /manifest unknown|failed to resolve source metadata|pull access denied.*repository does not exist/i.test(t) ||
      /not found: manifest unknown|repository .* not found/i.test(t) ||
      /ERROR \[internal\] load metadata for/i.test(t),
    cause: "L'image de base ou de déploiement est introuvable ou inaccessible. Vérifiez le nom, le tag/digest et l’existence de l’image sur le registre.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'dns-resolution',
    test: (t) => {
      const dns =
        /\b(getaddrinfo (ENOTFOUND|EAI_AGAIN|EAI_FAIL)|no such host|Name or service not known|Temporary failure in name resolution|Could not resolve host)\b/i.test(
          t,
        )
      if (!dns) return false
      const depsContext =
        /\b(npm ERR|pnpm|yarn|pip install|pip3 install|composer install|bundle install|gem install|apk add|apt-get|dpkg|registry\.|lockfile|node_modules|requirements\.txt)\b/i.test(
          t,
        )
      return !depsContext
    },
    cause: "La résolution d'un nom de domaine a échoué (DNS). Vérifiez le domaine, l'URL ou la connectivité réseau.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'network-deps',
    test: (t) =>
      /npm ERR!.*network|ERR_PNPM_FETCH|YARN_NETWORK_ERROR/i.test(t) ||
      (/\b(ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN)\b/i.test(t) &&
        /(registry|fetch|download|resolve|getaddrinfo|Could not resolve host|network)/i.test(t)) ||
      /Could not resolve host|Temporary failure in (resolving|name resolution)|Failed to fetch .*packages?/i.test(
        t,
      ) ||
      (/\b(i\/o timeout|timed out)\b/i.test(t) &&
        /(registry|fetch|download|resolve|getaddrinfo|dial tcp|Could not resolve host|packages?)/i.test(t)),
    cause: 'Le téléchargement des dépendances a échoué (erreur réseau).',
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'nixpacks-build-detect',
    test: (t) =>
      /could not determine how to build/i.test(t) ||
      (/nixpacks/i.test(t) &&
        /\b(Error|failed|unable)\b/i.test(t) &&
        /\b(detect|detected|determine|plan|provider|generate a build plan)\b/i.test(t) &&
        !/start command/i.test(t)),
    cause: "Le système de build (Nixpacks/buildpack) n'a pas pu déterminer comment construire l'application.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'start-command-missing',
    test: (t) =>
      /No start command (could be found|was found)|could not determine how to start|Missing start command|Procfile declares types\s*->\s*\(none\)|Error: Please specify a start command/i.test(
        t,
      ),
    cause: "Aucune commande de démarrage n'a été détectée pour l'application.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'startup-command-failed',
    test: (t) =>
      /executable file not found in \$PATH/i.test(t) ||
      /OCI runtime create failed:.*(not found|no such file)/i.test(t) ||
      /starting container process caused:.*exec:.*(not found|no such file)/i.test(t) ||
      /\bError: Cannot find module ['"][^'"]+['"]/i.test(t) ||
      /\bMODULE_NOT_FOUND\b/i.test(t) ||
      (/\bsh: (?:\d+: )?\S+: not found\b/i.test(t) &&
        /(entrypoint|start\.sh|docker-entrypoint|cmd\.sh|boot\.sh)/i.test(t) &&
        !/\b(bundler|bundle|composer|php): not found\b/i.test(t)),
    cause: "La commande de démarrage a échoué : un exécutable ou un module requis est introuvable.",
    action: (id) => ({ label: 'Vérifier la commande de démarrage et les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'missing-tooling',
    test: (t) =>
      /\b(bundler|bundle|composer|php): command not found\b/i.test(t) ||
      /\bsh: \d+: (bundler|bundle|composer|php): not found\b/i.test(t),
    cause: "Un outil requis pour la construction ou le démarrage est introuvable dans l'environnement.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'go-module-missing',
    test: (t) => /go: cannot find main module/i.test(t),
    cause: "Le module Go principal est introuvable (fichier go.mod manquant ou contexte de build incorrect).",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'python-module-missing',
    test: (t) =>
      /\bModuleNotFoundError: No module named ['"][^'"]+['"]/i.test(t) ||
      /\bImportError: No module named ['"]?[^\s'"]+['"]?/i.test(t),
    cause: "Un module Python requis est introuvable au démarrage ou à l'exécution.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'java-class-missing',
    test: (t) =>
      /\bjava\.lang\.ClassNotFoundException\b/i.test(t) ||
      /\bError: Could not find or load main class\b/i.test(t),
    cause: "Une classe Java requise est introuvable au démarrage.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'docker-socket-permission',
    test: (t) =>
      /permission denied while trying to connect to the Docker daemon socket/i.test(t) ||
      /Got permission denied while trying to connect to the Docker daemon socket/i.test(t) ||
      /Cannot connect to the Docker daemon .* permission denied/i.test(t),
    cause: "L'accès au démon Docker a été refusé (socket ou permissions insuffisantes).",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'exec-format-error',
    test: (t) => /\bexec format error\b/i.test(t),
    cause: "Le binaire exécuté est incompatible avec l'architecture du serveur (exec format error).",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'port-in-use',
    test: (t) =>
      /\bEADDRINUSE\b/i.test(t) ||
      /\baddress already in use\b/i.test(t) ||
      /listen EADDRINUSE/i.test(t) ||
      /port is already allocated/i.test(t) ||
      /bind: address already in use/i.test(t),
    cause: "Le port demandé est déjà utilisé au démarrage de l'application.",
    action: (id) => ({ label: 'Corriger le port', href: `/dashboard/projects/${id}/settings` }),
  },
  {
    id: 'db-migration',
    test: (t) =>
      /\b(Error: P3009|Error: P3018|Error: P3006)\b/i.test(t) ||
      /prisma migrate .*failed|migrate deploy.*failed/i.test(t) ||
      /alembic\.util\.exc|alembic .*upgrade.*(failed|error)/i.test(t) ||
      /django\.db\.migrations\.exceptions|MigrationSchemaMissing/i.test(t) ||
      /knex.*migration.*(failed|error)|rake db:migrate.*(failed|error)/i.test(t) ||
      /flyway.*(migration|migrate).*(failed|error)|liquibase.*(migration|update).*(failed|error)/i.test(t) ||
      (/\bmigrations?\b/i.test(t) && /\b(failed to apply|failed|error applying)\b/i.test(t) &&
        /\b(prisma|alembic|django|knex|sequelize|typeorm|flyway|liquibase|drizzle|sql|database|schema)\b/i.test(t)),
    cause: "L'application des migrations de base de données a échoué.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'db-connection',
    test: (t) =>
      (/ECONNREFUSED|connection refused|could not connect to server/i.test(t) &&
        /\b(postgres|postgresql|mysql|mariadb|redis|mongo|database|db|5432|3306|6379|27017)\b/i.test(t)) ||
      /P1001|Can't reach database server|Connection refused \(os error 111\)/i.test(t),
    cause: "La connexion à une base de données ou un service dépendant a échoué.",
    action: (id) => ({ label: 'Vérifier les variables', href: `/dashboard/projects/${id}?tab=variables` }),
  },
  {
    id: 'tls-certificate',
    test: (t) =>
      /x509: certificate|certificate (verify|validation) failed|self[- ]signed certificate in certificate chain|unable to get local issuer certificate|tls: failed to verify certificate/i.test(
        t,
      ),
    cause: "La validation d'un certificat TLS a échoué (registre, dépendance ou service distant).",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'image-pull-rate-limit',
    test: (t) =>
      /toomanyrequests|You have reached your pull rate limit|rate limit.*(pull|docker|registry)|429 Too Many Requests/i.test(
        t,
      ),
    cause: "Le téléchargement d'une image a été limité (quota du registre atteint).",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'deploy-timeout',
    test: (t) =>
      /deployment (timed out|timeout)/i.test(t) ||
      /timed out waiting for (the )?(container|deployment|service|application|app|pod) to (start|become ready|become healthy|be ready)/i.test(
        t,
      ) ||
      /container did not (start|become healthy|become ready) (within|in time)/i.test(t) ||
      /startup (timed out|timeout)/i.test(t),
    cause: "Le déploiement a dépassé le temps imparti avant que l'application ne soit prête.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'build-timeout',
    test: (t) =>
      /build (timed out|timeout)|context deadline exceeded|deadline exceeded|execution expired|Job exceeded/i.test(
        t,
      ),
    cause: 'La construction a dépassé le temps imparti.',
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'permission-build',
    test: (t) =>
      /\bEACCES\b/i.test(t) ||
      (/\bpermission denied\b/i.test(t) &&
        !/permission denied \(publickey\)|could not read from remote repository/i.test(t) &&
        /(npm|pnpm|yarn|install|build|mkdir|open|write|copy|sh:|\/app|node_modules|cache)/i.test(t)),
    cause: "Une opération de construction a échoué faute de permissions (accès refusé).",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'compose-rejected',
    test: (t) =>
      /Compose refusé pour raison de sécurité|Compose invalide|Le fichier Docker Compose est invalide|section `services`/i.test(t),
    cause: 'Le fichier Docker Compose fourni est invalide ou refusé pour raison de sécurité.',
    action: (id) => ({ label: 'Voir les journaux et corriger le compose', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'multi-services-without-compose',
    test: (t) =>
      /plusieurs services .* mais la plateforme ne génère pas de compose multi-services|nécessite plusieurs services/i.test(t),
    cause: 'Ce déploiement nécessite plusieurs services sans fichier Docker Compose fourni : la plateforme ne peut pas le générer automatiquement.',
    action: (id) => ({ label: 'Ajouter un docker-compose.yml au dépôt', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'volumes-not-persisted',
    test: (t) =>
      /Volumes persistants non configurés|EFLEX_PERSISTENT_VOLUMES n.?est pas activé|non montés/i.test(t) && /volumes?/i.test(t),
    cause: 'Les volumes persistants requis ne sont pas montés : les données pourraient ne pas être conservées.',
    action: (id) => ({ label: 'Voir les journaux et la configuration des volumes', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'build-infra-unavailable',
    test: (t) =>
      /Server is not functional/i.test(t) ||
      (/Illuminate\\Queue\\ManuallyFailedException/i.test(t) && /deployment failed|Server is not functional/i.test(t)),
    cause:
      "Le serveur de build ou d’hébergement ne répond pas correctement. Vérifiez la version actuellement servie avant de relancer. Réessayez le déploiement ; si le problème persiste, vérifiez l’état de l’hébergement.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'hosting-platform-error',
    test: (t) =>
      /\bCoolify\b/i.test(t) && /\b(erreur|impossible|refus|indisponible|échou|timeout)\b/i.test(t),
    cause: "La plateforme d'hébergement a signalé une erreur pendant le déploiement.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'tsbuildinfo-cache-mount',
    test: (t) =>
      /tsconfig(?:\.[^/\s"'`]*)*\.tsbuildinfo/i.test(t) &&
      /not a directory|is not a directory/i.test(t) &&
      /(error mounting|mount .* to rootfs|failed to (?:prepare|mount)|cache mount)/i.test(t),
    cause:
      "La construction échoue car un fichier `tsconfig.tsbuildinfo` (artefact TypeScript) est traité comme un dossier par un montage de cache. Supprimez ce fichier du dépôt (et ajoutez-le au `.gitignore`/`.dockerignore`), puis videz le cache de build et relancez le déploiement.",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'native-deps-build',
    test: (t) =>
      /E: Unable to locate package\s+\S+/i.test(t) ||
      /ERROR: unsatisfiable constraints:|unable to select packages:/i.test(t) ||
      /fatal error: [^\n]*\.(h|hpp): No such file or directory/i.test(t) ||
      /pg_config.*not found|mysql_config.*not found/i.test(t) ||
      /error: command '(gcc|cc|g\+\+|c\+\+)' failed/i.test(t) ||
      /Package [^\n]+ was not found in the pkg-config search path/i.test(t),
    cause:
      "La construction a échoué car une dépendance système ou native est manquante (paquet système, en-tête ou compilateur).",
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
  {
    id: 'build-failed',
    test: (t) =>
      /build (failed|error)|command failed|npm (err|error)|pnpm .*err|yarn .*error|exit code [1-9]/i.test(t),
    cause: 'La commande de build a échoué.',
    action: (id) => ({ label: 'Voir les journaux', href: `/dashboard/projects/${id}?tab=logs` }),
  },
]

function extractComposeMissingEnvVars(text: string): string[] {
  const found = new Set<string>()
  const patterns = [
    /required variable\s+([A-Z][A-Z0-9_]*)\s+is missing a value/gi,
    /interpolating\s+[^\n:]*?\.([A-Z][A-Z0-9_]*)\s*:[^\n]*?variable\s+([A-Z][A-Z0-9_]*)\s+is missing a value/gi,
  ]
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const name = match[2] ?? match[1]
      if (name) found.add(name)
    }
  }
  return [...found]
}

/** Retourne un diagnostic uniquement si un motif reconnu est présent. */
export function diagnoseFailure(input: { status: string; logs?: string | null; projectId: string }): Diagnosis | null {
  if (input.status !== 'failed') return null
  const text = (input.logs ?? '').toString()
  if (!text.trim()) return null
  for (const rule of RULES) {
    try {
      if (rule.test(text)) {
        const cause = typeof rule.cause === 'function' ? rule.cause(text) : rule.cause
        const vars = rule.vars?.(text) ?? []
        return {
          cause,
          action: rule.action(input.projectId),
          ...(vars.length > 0 ? { missingVars: vars } : {}),
        }
      }
    } catch {
      // Un motif défectueux ne doit jamais casser l'affichage.
    }
  }
  return null
}
