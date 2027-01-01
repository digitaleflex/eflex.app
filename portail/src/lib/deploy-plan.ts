/**
 * Pont entre le BuildPlan stocké en base et les artefacts envoyés à Coolify.
 * Le plan (et lui seul) décide du port, des services et des commandes.
 *
 * Note : Coolify 4.7.3 ne sait pas combiner un Dockerfile/compose généré avec
 * le source d'un dépôt (le champ `dockerfile` ne clone pas le dépôt, et le
 * compose brut relit le fichier du dépôt à chaque déploiement). Le portail
 * déploie donc :
 *   - les dépôts qui fournissent leur propre compose (`framework: compose`,
 *     `build_pack=dockercompose`) : le fichier fait foi, rien n'est généré ;
 *   - les dépôts qui ont leur propre Dockerfile (`build_pack=dockerfile`) ;
 *   - les frameworks sans Dockerfile via Nixpacks/Railpack, avec les commandes du
 *     plan, normalisées pour un `sh -c` générique (`normalizeJsCommand` : binaire
 *     local résolu via le gestionnaire, port de `next start` aligné sur le plan).
 */
import type { BuildPlan } from '@eflex/detector'
import {
  buildDeploymentArtifacts,
  repositoryComposeForPlan,
  traefikLabels,
  type DeploymentArtifacts,
  type RepositoryCompose,
} from '@eflex/renderer'

const STATIC_FRAMEWORKS = new Set(['static', 'vite', 'svelte', 'astro', 'react'])

/** Chemin relatif de l'application, sans slash initial ni final. */
function appRoot(plan: BuildPlan): string {
  return (plan.root ?? '').trim().replace(/^\/+|\/+$/g, '')
}

/** Échappe une valeur pour un shell POSIX (chemins et noms de paquets). */
function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

/** Exécute une commande depuis le dossier de l'application. */
function inApplication(plan: BuildPlan, command: string): string {
  const root = appRoot(plan)
  if (root === '') return command
  return `cd ${shellQuote(root)} && ${command}`
}

const JS_PACKAGE_MANAGERS = new Set(['npm', 'pnpm', 'yarn', 'bun'])

/**
 * Binaires JS usuels pouvant apparaître en commande brute dans un plan
 * historique (détecté avant que les commandes ne passent par le gestionnaire).
 */
const BARE_JS_BINARIES = new Set([
  'next',
  'nuxt',
  'nuxi',
  'nest',
  'redwood',
  'rw',
  'solid',
  'solid-start',
  'svelte',
  'svelte-kit',
  'vite',
  'astro',
  'remix',
  'react-scripts',
  'craco',
  'tsc',
  'prisma',
  'drizzle-kit',
])

function jsExecPrefixFor(manager: string): string {
  if (manager === 'pnpm') return 'pnpm exec'
  if (manager === 'bun') return 'bunx'
  // npm et yarn : `npx` est fourni avec Node et résout `./node_modules/.bin`
  // sans jamais télécharger (`--no-install` : échec franc si le binaire manque).
  return 'npx --no-install'
}

/**
 * Réécrit le port explicite de `next start -p N` / `--port=N` vers le port du
 * plan. Sans cela, un `next start -p 30000` exposé sur 3000 ne répond jamais.
 */
function alignNextStartPort(command: string, port: number): string {
  if (!/\bnext\s+start\b/.test(command)) return command
  if (!Number.isInteger(port) || port < 1 || port > 65535) return command
  return command.replace(/(?:-p|--port)(?:\s+|=)\s*\d{1,5}(?!\d)/, `-p ${port}`)
}

/**
 * Normalise une commande JS historique pour un builder générique.
 *
 * Les plans stockés avant ce correctif contiennent le contenu brut du script
 * (`next build`, `next start -p 30000`). Exécutés en `sh -c '…'` par Coolify +
 * Railpack — sans `./node_modules/.bin` dans le `PATH`, contrairement à
 * `npm run` — ils échouent avec `next: not found`. On préfixe donc le binaire
 * local (`npx --no-install …`, `pnpm exec …`) en conservant les arguments, et
 * on aligne le port de `next start` sur celui du plan.
 *
 * Les commandes déjà exécutées via le gestionnaire (`npm run …`, `npx …`,
 * `node …`) sont conservées telles quelles (seul le port est aligné).
 */
export function normalizeJsCommand(
  plan: Pick<BuildPlan, 'packageManager' | 'port' | 'workspace'>,
  command: string,
): string {
  const manager = plan.packageManager ?? plan.workspace?.manager
  if (!manager || !JS_PACKAGE_MANAGERS.has(manager)) return command
  const cd = command.match(/^cd\s+'[^']*'\s*&&\s*([\s\S]*)$/)
  const prefix = cd ? command.slice(0, command.length - (cd[1]?.length ?? 0)) : ''
  const inner = (cd?.[1] ?? command).trim()
  if (inner === '') return command
  if (
    /^(npm|pnpm|yarn|bun|npx|bunx|corepack|node\b|deno\b|\.\/|\/|['"])/.test(inner) ||
    /^[A-Z_][A-Z0-9_]*=/.test(inner)
  ) {
    return `${prefix}${alignNextStartPort(inner, plan.port)}`
  }
  const first = inner.split(/\s+/, 1)[0] ?? ''
  if (!BARE_JS_BINARIES.has(first)) return command
  return `${prefix}${jsExecPrefixFor(manager)} ${alignNextStartPort(inner, plan.port)}`
}

/**
 * Réglages d'application Coolify dérivés du plan.
 *
 * Coolify exécute toutes les commandes Nixpacks dans
 * `clone + base_directory`. Un monorepo de workspace doit donc être construit
 * depuis la racine du dépôt (lockfile, paquets voisins), puis démarré depuis le
 * dossier de l'application. À l'inverse, un sous-dossier autonome (hors
 * workspace) garde `base_directory` sur son propre dossier.
 */
export interface CoolifyApplicationSettings {
  /** Répertoire de travail réel (toujours absolu). */
  baseDirectory: string
  /** `true` quand `baseDirectory` vaut la valeur par défaut `/`. */
  baseDirectoryIsDefault: boolean
  installCommand?: string
  buildCommand?: string
  startCommand?: string
  publishDirectory?: string
  /** Chemin du Dockerfile relatif à `baseDirectory` (framework `docker`). */
  dockerfileLocation?: string
  /**
   * Chemin du compose relatif à `baseDirectory` (framework `compose`), avec un
   * `/` initial. Coolify cherche `base_directory + docker_compose_location`.
   */
  dockerComposeLocation?: string
}

export function coolifyApplicationSettings(plan: BuildPlan): CoolifyApplicationSettings {
  const root = appRoot(plan)
  // Le contexte Docker et le compose font exception : le Dockerfile, le contexte
  // de build et le compose sont pensés par l'auteur du dépôt relativement au
  // dossier de l'application. Un workspace JS ne s'applique pas ici.
  const workspace =
    plan.framework === 'docker' || plan.framework === 'compose' ? undefined : plan.workspace
  const baseDirectory = workspace || root === '' ? '/' : `/${root}`

  const installCommand = plan.install
  let buildCommand = plan.build
  let startCommand = plan.start

  if (workspace && root !== '') {
    // `pnpm install` depuis la racine installe tout le workspace (lockfile inclus).
    // Le filtre construit le paquet et ses dépendances internes, dans l'ordre.
    // Bun reprend la même sémantique de filtre (`--filter <paquet>...`) que pnpm.
    // npm/yarn workspaces : la commande ciblée par nom exécute le script du paquet
    // depuis la racine (lockfile et dépendances internes du workspace visibles),
    // ce qui évite un `cd` fragile quand des paquets voisins doivent être liés.
    if (buildCommand && workspace.name && workspace.buildScript) {
      if (workspace.manager === 'pnpm' || workspace.manager === 'bun') {
        const runner = workspace.manager === 'pnpm' ? 'pnpm' : 'bun'
        buildCommand = `${runner} --filter ${shellQuote(workspace.name)}... run ${shellQuote(workspace.buildScript)}`
      } else if (workspace.manager === 'npm') {
        buildCommand = `npm run ${shellQuote(workspace.buildScript)} --workspace=${shellQuote(workspace.name)}`
      } else {
        buildCommand = `yarn workspace ${shellQuote(workspace.name)} run ${shellQuote(workspace.buildScript)}`
      }
    } else if (buildCommand) {
      buildCommand = inApplication(plan, buildCommand)
    }
    if (startCommand) startCommand = inApplication(plan, startCommand)
  }

  const dockerfileLocation =
    plan.framework === 'docker' && plan.dockerfile ? `/${plan.dockerfile}` : undefined

  // Filet de sécurité : les plans stockés avant la normalisation contiennent le
  // contenu brut des scripts (`next build`, …), inexécutable en `sh -c` sous un
  // builder générique (`next: not found`). Les plans récents passent déjà par
  // le gestionnaire et traversent ce normaliseur inchangés.
  const normalizedBuild = buildCommand ? normalizeJsCommand(plan, buildCommand) : undefined
  const normalizedStart = startCommand ? normalizeJsCommand(plan, startCommand) : undefined

  return {
    baseDirectory,
    baseDirectoryIsDefault: baseDirectory === '/',
    installCommand,
    buildCommand: normalizedBuild,
    startCommand: normalizedStart,
    publishDirectory: publishDirectoryForPlan(plan),
    dockerfileLocation,
    dockerComposeLocation:
      plan.framework === 'compose' && plan.compose ? normalizeComposeLocation(plan.compose.location) : undefined,
  }
}

/** Chemin compose normalisé (`/` initial, pas de `..`, pas de dossier vide). */
export function normalizeComposeLocation(location: string): string {
  const parts = location
    .replace(/\\/g, '/')
    .split('/')
    .filter((part) => part !== '' && part !== '.')
  if (parts.some((part) => part === '..')) return '/docker-compose.yaml'
  if (parts.length === 0) return '/docker-compose.yaml'
  return `/${parts.join('/')}`
}

/** Compose fourni par le dépôt, ou `null` pour un plan sans compose. */
export function repositoryCompose(plan: BuildPlan): RepositoryCompose | null {
  return repositoryComposeForPlan(plan)
}

/** Entrée `docker_compose_domains` de Coolify 4.7.3. */
export interface DockerComposeDomain {
  name: string
  /** Un ou plusieurs domaines séparés par une virgule (Coolify les éclate). */
  domain: string
  redirect?: 'www' | 'non-www' | 'both'
}

/**
 * Domaines attachés au service compose qui porte le trafic public.
 *
 * Coolify refuse `domains` pour une application `dockercompose` : le routage
 * passe uniquement par `docker_compose_domains`. Sans service identifié, on
 * n'attache rien plutôt que de router le domaine vers une base de données.
 */
export function composeDomains(
  hosts: readonly string[],
  service: string | undefined,
): DockerComposeDomain[] {
  const normalized = hosts.map(normalizeHost).filter(Boolean)
  if (!service || normalized.length === 0) return []
  return [
    {
      name: service,
      domain: normalized.map((host) => `https://${host}`).join(','),
    },
  ]
}

/**
 * Volumes persistants activés explicitement. Désactivé par défaut : un
 * déploiement existant ne doit jamais échouer parce que le jeton Coolify ne
 * peut pas créer de stockage.
 */
export function persistentVolumesEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = env.EFLEX_PERSISTENT_VOLUMES?.trim().toLowerCase()
  return raw === '1' || raw === 'true'
}

export function buildProjectArtifacts(
  plan: BuildPlan,
  projectId: string,
  domain?: string,
): DeploymentArtifacts {
  return buildDeploymentArtifacts(plan, {
    projectId,
    domain,
    image: `eflex/${projectId}:latest`,
  })
}

/**
 * Aiguillage du worker, testable sans Coolify ni base :
 * - `compose` : le dépôt fournit son compose, l'Application Coolify le lit ;
 * - `single` : chemin mono-service historique (Nixpacks/Dockerfile) ;
 * - `multiple-without-compose` : plan généré multi-services → refus explicite ;
 * - `invalid-compose` : framework compose sans fichier décrit.
 */
export type DeploymentKind =
  | 'compose'
  | 'single'
  | 'multiple-without-compose'
  | 'invalid-compose'

/**
 * Déployabilité portée par le contrat BuildPlan (source unique).
 * Garde-fou legacy : si `deployability` est absent (ancien plan stocké),
 * on retombe sur l'heuristique historique pour ne pas casser les projets existants.
 */
/**
 * Normalise la déployabilité d'un plan (compat legacy : anciens plans sans champ).
 * Source unique pour l'inférence legacy.
 */
export function planDeployability(plan: BuildPlan): NonNullable<BuildPlan['deployability']> {
  const d = (plan as BuildPlan & { deployability?: string }).deployability
  if (d === 'single-service-generated' || d === 'compose-provided' || d === 'dockerfile-provided' || d === 'generated-multiservice-unsupported') return d
  if (plan.framework === 'compose') return 'compose-provided'
  if (plan.framework === 'docker') return 'dockerfile-provided'
  if (plan.services && Object.keys(plan.services).length > 1) return 'generated-multiservice-unsupported'
  return 'single-service-generated'
}

export function deploymentKind(plan: BuildPlan, artifacts: DeploymentArtifacts): DeploymentKind {
  const d = planDeployability(plan)
  if (d === 'compose-provided') {
    return artifacts.repositoryCompose ? 'compose' : 'invalid-compose'
  }
  if (d === 'generated-multiservice-unsupported') {
    return 'multiple-without-compose'
  }
  return 'single'
}

export function isDockerImageSourcePlan(plan: unknown): boolean {
  return Boolean(plan && typeof plan === 'object' && (plan as Record<string, unknown>).source === 'docker-image' && typeof (plan as Record<string, unknown>).image === 'string')
}

export function dockerImageRef(plan: unknown): string | null {
  if (!plan || typeof plan !== 'object') return null
  const image = (plan as Record<string, unknown>).image
  return typeof image === 'string' && image.trim() ? image.trim() : null
}

/**
 * Constructeur par défaut pour les plans sans Dockerfile ni compose fourni.
 * `EFLEX_BUILD_PACK=railpack` bascule sur Railpack (successeur de Nixpacks,
 * supporté par Coolify 4.7) ; toute autre valeur garde Nixpacks.
 */
export function resolveDefaultBuildPack(): 'nixpacks' | 'railpack' {
  return process.env.EFLEX_BUILD_PACK === 'railpack' ? 'railpack' : 'nixpacks'
}

/**
 * Mode de construction réellement utilisé par Coolify pour ce plan (affichage
 * et logique portail). Voir `resolveDefaultBuildPack` pour le constructeur
 * par défaut.
 */
export function effectiveBuildPack(
  plan: BuildPlan,
): 'dockercompose' | 'dockerfile' | 'nixpacks' | 'railpack' | 'dockerimage' {
  if (isDockerImageSourcePlan(plan)) return 'dockerimage'
  if (plan.framework === 'compose') return 'dockercompose'
  if (plan.framework === 'docker') return 'dockerfile'
  return resolveDefaultBuildPack()
}

/** Normalise un domaine en nom d'hôte (sans schéma ni chemin). */
export function normalizeHost(domain: string): string {
  return domain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
}

/**
 * Labels Traefik pour le Traefik existant. Coolify tourne avec un proxy `none`
 * et `generate_exact_labels=true` : les labels doivent venir de l'application.
 */
export function buildApplicationLabels(
  projectId: string,
  domain: string | readonly string[],
  port: number,
): string[] {
  const hosts = (Array.isArray(domain) ? domain : [domain]).map(normalizeHost).filter(Boolean)
  return traefikLabels(projectId, 'app', hosts, port, 'proxy')
}

/**
 * Répertoire publié pour un site statique avec Nixpacks. Le chemin reste
 * relatif à `base_directory` : Coolify copie `/app` + ce chemin depuis l'image
 * de build.
 *
 * - application à la racine : comportement historique (`/dist` ou `/`) ;
 * - monorepo de workspace : sortie sous `<root>/<publish>` depuis la racine ;
 * - sous-dossier autonome : la sortie est déjà relative à son propre dossier.
 */
export function publishDirectoryForPlan(plan: BuildPlan): string | undefined {
  const isStaticLike =
    STATIC_FRAMEWORKS.has(plan.framework) ||
    (plan.framework === 'eflex-config' && (plan.runtime ?? '').startsWith('static@'))
  if (!isStaticLike) return undefined
  const root = appRoot(plan)
  const publish = (plan.publish ?? '').trim().replace(/^\/+|\/+$/g, '')
  if (root === '') {
    // Coolify valide un chemin absolu (`DIRECTORY_PATH_PATTERN` exige un `/` initial).
    if (publish !== '') return `/${publish}`
    return plan.build ? '/dist' : '/'
  }
  if (plan.workspace) {
    const output = publish !== '' ? publish : plan.build ? 'dist' : ''
    return `/${[root, output].filter(Boolean).join('/')}`
  }
  if (publish !== '') return `/${publish}`
  return plan.build ? '/dist' : '/'
}

/**
 * Variables d'environnement de build qui forcent les versions connues du plan
 * (ex. `node@22`, `python@3.12`, `php@8.3`) et, le cas échéant, la version de
 * Bun quand le projet l'utilise comme gestionnaire de paquets/outillage.
 */
export function nixpacksRuntimeVariables(
  plan: Pick<BuildPlan, 'runtime' | 'packageManager' | 'packageManagerVersion'>,
): Array<{ key: string; value: string }> {
  const variables: Array<{ key: string; value: string }> = []
  const runtime = plan.runtime
  const at = runtime.indexOf('@')
  if (at !== -1) {
    const name = runtime.slice(0, at)
    const version = runtime.slice(at + 1).trim()
    if (version) {
      if (name === 'node') variables.push({ key: 'NIXPACKS_NODE_VERSION', value: version })
      else if (name === 'python') variables.push({ key: 'NIXPACKS_PYTHON_VERSION', value: version })
      else if (name === 'php') variables.push({ key: 'NIXPACKS_PHP_VERSION', value: version })
    }
  }

  if (plan.packageManager === 'bun' && plan.packageManagerVersion) {
    variables.push({ key: 'NIXPACKS_BUN_VERSION', value: plan.packageManagerVersion })
  }

  return variables
}

/** @deprecated Utilisez `nixpacksRuntimeVariables` (supporte Bun). */
export function nixpacksRuntimeVariable(
  runtime: string,
): { key: string; value: string } | null {
  const vars = nixpacksRuntimeVariables({ runtime })
  return vars[0] ?? null
}

const UNSAFE_MOUNT_PREFIXES = [
  '/', '/etc', '/var', '/root', '/proc', '/sys', '/dev', '/boot',
  '/bin', '/sbin', '/usr', '/lib', '/lib64', '/opt', '/run',
];

export function isSafeMountPath(mountPath: string): boolean {
  if (typeof mountPath !== 'string' || mountPath.trim() === '') return false;
  const p = mountPath.trim();
  if (!p.startsWith('/')) return false;
  if (p.includes('..')) return false;
  if (/[^a-zA-Z0-9_./-]/.test(p)) return false;
  const lower = p.toLowerCase();
  for (const prefix of UNSAFE_MOUNT_PREFIXES) {
    if (lower === prefix || lower.startsWith(prefix + '/')) return false;
  }
  if (p.split('/').filter(Boolean).length < 1) return false;
  return true;
}

export function safePersistentVolumes(
  volumes: readonly { name: string; mountPath: string }[],
): { safe: { name: string; mountPath: string }[]; rejected: string[] } {
  const safe: { name: string; mountPath: string }[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();
  for (const v of volumes) {
    if (!isSafeMountPath(v.mountPath)) {
      rejected.push(v.mountPath);
      continue;
    }
    if (seen.has(v.mountPath)) continue;
    seen.add(v.mountPath);
    safe.push(v);
  }
  return { safe, rejected };
}
