import type {
  BuildPlan,
  Candidate,
  ComposerJson,
  DetectionContext,
  DetectionResult,
  PackageJson,
  PackageManager,
  Question,
  RepoSnapshot,
  WorkspaceContext,
} from './types.js';
import { clampConfidence, scaleConfidence } from './confidence.js';
import { discoverApps, isMonorepo, repoRootFromApp } from './monorepo.js';
import { detectDocker } from './detectors/dockerfile.js';
import { detectCompose } from './detectors/compose.js';
import { detectEflexConfig } from './detectors/eflex-config.js';
import { detectLaravel } from './detectors/laravel.js';
import { detectPhp } from './detectors/php.js';
import { detectNext } from './detectors/next.js';
import { detectNuxt } from './detectors/nuxt.js';
import { detectAstro } from './detectors/astro.js';
import { detectSvelte } from './detectors/svelte.js';
import { detectVite } from './detectors/vite.js';
import { detectRemix } from './detectors/remix.js';
import { detectSolidStart } from './detectors/solidstart.js';
import { detectRedwoodjs } from './detectors/redwoodjs.js';
import { detectReact } from './detectors/react.js';
import { detectNest, detectNodeFallback, detectServerFramework } from './detectors/node.js';
import { detectPython } from './detectors/python.js';
import { detectGo } from './detectors/go.js';
import { detectStaticBuild, detectStaticIndex, hasRootHtmlFiles } from './detectors/static.js';

/** Path segments that never participate in detection. */
export const IGNORED_SEGMENTS = new Set([
  '.git',
  'node_modules',
  'vendor',
  '.next',
  'dist',
  'build',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  '.turbo',
  '.cache',
]);

const STACK_OPTIONS = ['Next.js', 'Vite', 'Node', 'Laravel', 'PHP', 'Python', 'Site statique'];

/**
 * Vue normalisée d'un `RepoSnapshot`, partagée par `detect()` et
 * `detectApplications()` (export interne, non ré-exporté par `index.ts`).
 */
export interface RepoView {
  files: string[];
  read: (path: string) => string | null;
}

/** Normalize a path: forward slashes, no leading "./" or "/". */
export function normalizePath(input: string): string {
  let path = input.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  while (path.startsWith('./')) path = path.slice(2);
  path = path.replace(/^\/+/, '');
  return path;
}

/** True when any path segment is on the ignore list. */
export function isIgnoredPath(input: string): boolean {
  const path = normalizePath(input);
  if (path === '') return false;
  return path.split('/').some((segment) => IGNORED_SEGMENTS.has(segment));
}

/** Normalize, filter ignored paths, deduplicate and sort. */
export function normalizeFiles(files: readonly string[]): string[] {
  const result = new Set<string>();
  for (const file of files) {
    const normalized = normalizePath(file);
    if (normalized === '' || isIgnoredPath(normalized)) continue;
    result.add(normalized);
  }
  return [...result].sort((a, b) => a.localeCompare(b));
}

function parseJsonObject(text: string | null): Record<string, unknown> | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Export interne : construit la vue normalisée (fichiers triés, chemins ignorés retirés). */
export function createView(snapshot: RepoSnapshot): RepoView {
  const files = normalizeFiles(snapshot.files);
  const originalByNormalized = new Map<string, string>();

  for (const file of snapshot.files) {
    const normalized = normalizePath(file);
    if (!originalByNormalized.has(normalized)) originalByNormalized.set(normalized, file);
  }

  const cache = new Map<string, string | null>();

  return {
    files,
    read: (path: string): string | null => {
      const normalized = normalizePath(path);
      const cached = cache.get(normalized);
      if (cached !== undefined) return cached;
      const original = originalByNormalized.get(normalized);
      const value = snapshot.read(original ?? normalized);
      cache.set(normalized, value);
      return value;
    },
  };
}

/** Export interne : contexte de détection d'une application (chemins relatifs à `root`). */
export function createContext(view: RepoView, root: string): DetectionContext {
  const fileSet = new Set(view.files);
  const prefix = root === '' ? '' : `${root}/`;
  const full = (path: string): string => `${prefix}${normalizePath(path)}`;

  const has = (path: string): boolean => fileSet.has(full(path));
  const hasRepo = (path: string): boolean => fileSet.has(normalizePath(path));
  const read = (path: string): string | null => view.read(full(path));
  const readRepo = (path: string): string | null => view.read(normalizePath(path));
  const list = (): string[] =>
    view.files
      .filter((file) => file.startsWith(prefix) && file !== prefix)
      .map((file) => file.slice(prefix.length));

  const packageJson = (): PackageJson | null => {
    const value = parseJsonObject(read('package.json'));
    return value === null ? null : (value as PackageJson);
  };

  const composerJson = (): ComposerJson | null => {
    const value = parseJsonObject(read('composer.json'));
    return value === null ? null : (value as ComposerJson);
  };

  const deps = (): Record<string, string> => {
    const pkg = packageJson();
    return {
      ...(pkg?.dependencies ?? {}),
      ...(pkg?.devDependencies ?? {}),
    };
  };

  const scripts = (): Record<string, string> => packageJson()?.scripts ?? {};

  const hasAny = (name: string): boolean => has(name) || hasRepo(name);

  const hasJsLockfile = (): boolean =>
    ['pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock', 'package-lock.json'].some(hasAny);

  const hasLockfile = (): boolean =>
    hasJsLockfile() ||
    ['composer.lock', 'poetry.lock', 'Pipfile.lock', 'uv.lock'].some(hasAny);

  const packageManager = (): PackageManager => {
    // Champ `packageManager` (Corepack) prioritaire : il décrit l'outil que le
    // dépôt attend, même sans lockfile ou avec plusieurs lockfiles résiduels.
    // On regarde d'abord le manifeste de l'app, puis celui de la racine du dépôt
    // (cas monorepo : la version de l'outil est souvent déclarée à la racine).
    const declaredLocal = packageJson()?.packageManager;
    const declaredRootRaw = readRepo('package.json');
    let declaredRoot: unknown = null;
    if (declaredRootRaw) {
      try {
        const parsed = JSON.parse(declaredRootRaw) as { packageManager?: unknown };
        declaredRoot = parsed?.packageManager;
      } catch {
        declaredRoot = null;
      }
    }
    const declared = typeof declaredLocal === 'string' ? declaredLocal : declaredRoot;
    if (typeof declared === 'string') {
      const name = declared.split('@')[0]?.trim().toLowerCase();
      if (name === 'pnpm' || name === 'yarn' || name === 'bun' || name === 'npm') return name;
    }
    if (hasAny('pnpm-lock.yaml')) return 'pnpm';
    if (hasAny('yarn.lock')) return 'yarn';
    if (hasAny('bun.lockb') || hasAny('bun.lock')) return 'bun';
    if (hasAny('package-lock.json')) return 'npm';
    return 'npm';
  };

  return {
    root,
    repoRoot: '',
    files: view.files,
    has,
    hasRepo,
    read,
    readRepo,
    list,
    packageJson,
    composerJson,
    deps,
    scripts,
    packageManager,
    hasJsLockfile,
    hasLockfile,
  };
}

function stackQuestion(): Question {
  return {
    id: 'stack',
    prompt: 'Quelle est la stack de ce projet ?',
    kind: 'select',
    options: STACK_OPTIONS,
  };
}

function defaultQuestions(candidate: Candidate): Question[] {
  const start = candidate.plan.start ?? 'node index.js';

  switch (candidate.framework) {
    case 'node':
      return [
        {
          id: 'start',
          prompt: 'Quelle commande faut-il utiliser pour démarrer l\'application ?',
          kind: 'text',
          default: start,
        },
      ];
    case 'php':
      return [
        {
          id: 'start',
          prompt: 'Quelle commande faut-il utiliser pour démarrer le serveur PHP ?',
          kind: 'text',
          default: start,
        },
      ];
    case 'python':
      return [
        {
          id: 'start',
          prompt: 'Quelle commande faut-il utiliser pour démarrer l\'application Python ?',
          kind: 'text',
          default: start,
        },
      ];
    default:
      return [stackQuestion()];
  }
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

const TSBUILDINFO_WARNING =
  'Un fichier `*.tsbuildinfo` est présent dans le dépôt. Retirez-le du suivi Git et ajoutez `*.tsbuildinfo` au `.gitignore` (et au `.dockerignore`) : il peut provoquer un échec de build (montage de cache BuildKit sur un fichier).';

function buildArtifactWarnings(view: RepoView): string[] {
  return view.files.some((file) => file.endsWith('.tsbuildinfo')) ? [TSBUILDINFO_WARNING] : [];
}

function withBuildArtifactWarnings(result: DetectionResult, view: RepoView): DetectionResult {
  const extra = buildArtifactWarnings(view);
  if (extra.length === 0) return result;
  return { ...result, warnings: unique([...result.warnings, ...extra]) };
}

/** Keep at most two alternatives that differ from the primary plan. */
function selectAlternatives(primary: BuildPlan, plans: readonly BuildPlan[]): BuildPlan[] {
  const seen = new Set<string>([JSON.stringify(primary)]);
  const result: BuildPlan[] = [];

  for (const plan of plans) {
    const key = JSON.stringify(plan);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(plan);
    if (result.length === 2) break;
  }

  return result;
}

function collectCandidates(ctx: DetectionContext): Candidate[] {
  const candidates: Candidate[] = [];
  const add = (candidate: Candidate | null): void => {
    if (candidate) candidates.push(candidate);
  };

  // Un compose fourni par le dépôt est le contrat de déploiement le plus
  // complet : il décrit l'application et ses voisins, et c'est la seule voie
  // Coolify pour un vrai multi-services. Il passe donc avant le Dockerfile,
  // qu'il référence souvent lui-même. `eflex.json` reste l'échappatoire
  // explicite pour un compose réservé au développement local.
  add(detectCompose(ctx));
  // Laravel d'abord : il exige `laravel/framework` ET `artisan`, donc aucun faux positif
  // possible, et un projet Laravel embarque presque toujours un `package.json` avec Vite
  // (assets front) qui serait sinon pris pour un site statique.
  add(detectLaravel(ctx));
  add(detectNext(ctx));
  add(detectNuxt(ctx));
  add(detectAstro(ctx));
  add(detectSvelte(ctx));
  add(detectVite(ctx));
  add(detectRemix(ctx));
  add(detectSolidStart(ctx));
  add(detectRedwoodjs(ctx));
  add(detectNest(ctx));
  add(detectServerFramework(ctx));
  add(detectReact(ctx));
  add(detectStaticBuild(ctx));
  add(detectPhp(ctx));
  add(detectPython(ctx));
  add(detectGo(ctx));
  add(detectNodeFallback(ctx));
  add(detectStaticIndex(ctx));

  return candidates;
}

function finalizeCandidate(candidate: Candidate, alternativePlans: readonly BuildPlan[]): DetectionResult {
  const confidence = clampConfidence(candidate.confidence);
  let questions: Question[];
  if (candidate.questions && candidate.questions.length > 0) {
    // Required build args are actionable even when detection is highly confident.
    questions = candidate.questions;
  } else if (confidence < 0.7) {
    questions = defaultQuestions(candidate);
  } else {
    questions = [];
  }

  return {
    plan: candidate.plan,
    confidence,
    framework: candidate.framework,
    reasons: unique(candidate.reasons),
    warnings: unique(candidate.warnings),
    questions,
    alternatives: selectAlternatives(candidate.plan, alternativePlans),
  };
}

function unknownResult(): DetectionResult {
  return {
    plan: null,
    confidence: 0,
    framework: null,
    reasons: ['Aucun manifeste ou framework reconnu à la racine du dépôt.'],
    warnings: [],
    questions: [stackQuestion()],
    alternatives: [],
  };
}

/**
 * Contexte de workspace d'une application : présent uniquement quand le dépôt
 * déclare un workspace à sa racine (pnpm/turbo/nx/lerna ou `workspaces`) et que
 * l'application a un `package.json`. Le script de build n'est retenu que s'il
 * correspond exactement à la commande du plan, pour ne jamais remplacer une
 * commande personnalisée par `run build`.
 */
function workspaceContext(
  view: RepoView,
  app: string,
  plan: BuildPlan,
): WorkspaceContext | undefined {
  if (app === '') return undefined;
  if (!isMonorepo(createContext(view, ''))) return undefined;

  const ctx = createContext(view, app);
  const pkg = ctx.packageJson();
  if (!pkg) return undefined;

  const manager = ctx.packageManager();
  const name = typeof pkg.name === 'string' ? pkg.name.trim() : '';
  const declaredBuild =
    typeof pkg.scripts?.build === 'string' ? pkg.scripts.build.trim() : '';
  const buildScript =
    declaredBuild !== '' &&
    (plan.build === declaredBuild || plan.build === `${manager} run build`)
      ? 'build'
      : '';

  return {
    manager,
    ...(name !== '' ? { name } : {}),
    ...(buildScript !== '' ? { buildScript } : {}),
  };
}

/**
 * Export interne : détecte une application de monorepo à un dossier donné, en
 * ajoutant `root`, `repoRoot` et le contexte de workspace (build filtré).
 */
export function resolveApplication(view: RepoView, app: string): DetectionResult {
  const subResult = detectAt(view, app, false);
  if (!subResult.plan) return subResult;

  const repoRoot = repoRootFromApp(app);
  const confidence = scaleConfidence(subResult.confidence, 0.95);
  const plan: BuildPlan = { ...subResult.plan, root: app, repoRoot };
  const workspace = workspaceContext(view, app, plan);
  if (workspace) plan.workspace = workspace;

  return withBuildArtifactWarnings(
    {
      plan,
      confidence,
      framework: subResult.framework,
      reasons: unique([`Application détectée dans \`${app}\`.`, ...subResult.reasons]),
      warnings: subResult.warnings,
      questions: confidence < 0.7 ? subResult.questions : [],
      alternatives: subResult.alternatives.map((alternative) => ({
        ...alternative,
        root: app,
        repoRoot,
      })),
    },
    view,
  );
}

/**
 * Export interne : détection à un dossier précis. `allowMonorepo` reste faux
 * pour les applications d'un monorepo (on ne redescend pas récursivement).
 */
export function detectAt(view: RepoView, root: string, allowMonorepo: boolean): DetectionResult {
  const ctx = createContext(view, root);

  // Step 0: explicit configuration always wins.
  const eflex = detectEflexConfig(ctx);
  if (eflex) {
    const manifestPlans = collectCandidates(ctx).map((candidate) => candidate.plan);

    if (!eflex.candidate) {
      return {
        plan: null,
        confidence: 0,
        framework: null,
        reasons: [],
        warnings: [eflex.error ?? 'Configuration `eflex.json` invalide.'],
        questions: [stackQuestion()],
        alternatives: [],
      };
    }

    return {
      plan: eflex.candidate.plan,
      confidence: 1,
      framework: 'eflex-config',
      reasons: unique(eflex.candidate.reasons),
      warnings: unique(eflex.candidate.warnings),
      questions: [],
      alternatives: selectAlternatives(eflex.candidate.plan, manifestPlans),
    };
  }

  // Step 0.5: a compose file supplied by the repository wins over a lone
  // Dockerfile (the compose usually builds it) and over monorepo discovery (a
  // root compose describes the whole stack). It stays descriptive: no service
  // is invented, the file is deployed as-is by Coolify.
  const compose = detectCompose(ctx);
  if (compose) {
    return finalizeCandidate(compose, collectCandidates(ctx).map((candidate) => candidate.plan));
  }

  // Step 1: an explicit Dockerfile is an opaque build.
  const docker = detectDocker(ctx);
  if (docker) {
    return finalizeCandidate(docker, collectCandidates(ctx).map((candidate) => candidate.plan));
  }

  // Step 2: workspace markers and candidate applications.
  if (allowMonorepo && isMonorepo(ctx)) {
    const apps = discoverApps(view.files, root);

    if (apps.length === 1) {
      const app = apps[0];
      if (app) return resolveApplication(view, app);
    }

    if (apps.length > 1) {
      const alternatives: BuildPlan[] = [];
      for (const app of apps) {
        const result = detectAt(view, app, false);
        if (!result.plan) continue;
        const alternative: BuildPlan = { ...result.plan, root: app, repoRoot: repoRootFromApp(app) };
        const workspace = workspaceContext(view, app, alternative);
        if (workspace) alternative.workspace = workspace;
        alternatives.push(alternative);
        if (alternatives.length === 2) break;
      }

      return {
        plan: null,
        confidence: 0.45,
        framework: null,
        reasons: [
          `Monorepo détecté : ${apps.length} applications candidates (${apps.map((app) => `\`${app}\``).join(', ')}).`,
        ],
        warnings: [],
        questions: [
          {
            id: 'app',
            prompt: 'Quelle application de ce monorepo faut-il déployer ?',
            kind: 'select',
            options: apps,
          },
        ],
        alternatives,
      };
    }
  }

  // Step 3: manifest-based detection, first match wins.
  const candidates = collectCandidates(ctx);
  const primary = candidates[0];
  if (!primary) {
    const htmlFiles = hasRootHtmlFiles(ctx);
    if (htmlFiles.length > 0) {
      if (htmlFiles.length === 1) {
        const only = htmlFiles[0] ?? 'index.html';
        return {
          plan: {
            version: 1,
            framework: 'static',
            runtime: 'static@1',
            root: '',
            port: 80,
            deployability: 'single-service-generated',
          },
          confidence: 0.7,
          framework: 'static',
          reasons: [
            `Un seul fichier HTML a été détecté à la racine (\`${only}\`) : site statique probable.`,
          ],
          warnings: [
            `Aucun \`index.html\` n'a été trouvé. Le fichier \`${only}\` sera servi comme page d'accueil lors du déploiement.`,
          ],
          questions: [],
          alternatives: [],
        };
      }

      const listed = htmlFiles.slice(0, 5).map((file) => `\`${file}\``).join(', ');
      const extra = htmlFiles.length > 5 ? ` (+${htmlFiles.length - 5} autre${htmlFiles.length - 5 > 1 ? 's' : ''})` : '';
      return {
        plan: null,
        confidence: 0.4,
        framework: null,
        reasons: [
          `Des fichiers HTML ont été détectés à la racine (${listed}${extra}), mais aucun \`index.html\` ou \`index.htm\` n'a été trouvé.`,
        ],
        warnings: [
          'Un site statique doit avoir un fichier `index.html` à la racine pour être servi correctement. Renommez votre page d\'accueil en `index.html`, ou ajoutez un `Dockerfile` / `eflex.json`.',
        ],
        questions: [stackQuestion()],
        alternatives: [],
      };
    }

    const rootFiles = ctx.list().filter((file) => !file.includes('/'));
    const webAssets = rootFiles.filter((file) => /\.(css|js|mjs|cjs|png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|eot)$/i.test(file));
    const hostingSignals = ['_redirects', '_headers', 'netlify.toml', 'vercel.json', 'staticwebapp.config.json', 'CNAME', '.nojekyll'].filter((file) => ctx.has(file));
    if (webAssets.length > 0 || hostingSignals.length > 0) {
      const reasons = webAssets.length > 0
        ? ['Des fichiers web (CSS/JS/images) ont été détectés à la racine, mais aucun fichier HTML n’a été trouvé.']
        : [`Des signaux d'hébergement statique ont été détectés (${hostingSignals.map((f) => `\`${f}\``).join(', ')}), mais aucun fichier HTML n'a été trouvé.`];
      const warnings = [
        'Pour un site statique, ajoutez un fichier `index.html` à la racine. S’il s’agit d’une application avec build, ajoutez son manifeste ou un `Dockerfile`.',
      ];
      if (hostingSignals.length > 0 && webAssets.length > 0) {
        warnings.push(`Signaux d'hébergement statique détectés : ${hostingSignals.map((f) => `\`${f}\``).join(', ')}.`);
      }
      return {
        plan: null,
        confidence: hostingSignals.length > 0 ? 0.45 : 0.35,
        framework: null,
        reasons,
        warnings,
        questions: [stackQuestion()],
        alternatives: [],
      };
    }

    return unknownResult();
  }

  return finalizeCandidate(primary, candidates.slice(1).map((candidate) => candidate.plan));
}

/** Deterministically turn a repository snapshot into a deployment build plan. */
export function detect(snapshot: RepoSnapshot): DetectionResult {
  const view = createView(snapshot);
  return withBuildArtifactWarnings(detectAt(view, '', true), view);
}

/**
 * Detect a specific application directory of a monorepo, typically the one the user picked
 * after `detect()` asked which application to deploy. `app` must be one of the applications
 * discovered in the repository; otherwise the result carries no plan.
 */
export function detectApplication(snapshot: RepoSnapshot, app: string): DetectionResult {
  const view = createView(snapshot);
  const wanted = normalizePath(app).replace(/\/+$/, '');
  if (!discoverApps(view.files, '').includes(wanted)) return withBuildArtifactWarnings(unknownResult(), view);
  return resolveApplication(view, wanted);
}
