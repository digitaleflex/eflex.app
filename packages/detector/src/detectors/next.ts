import type { BuildPlan, Candidate, DetectionContext } from '../types.js';
import { BASE_CONFIDENCE, scoreConfidence } from '../confidence.js';
import { installCommand, jsScriptOrExecCommand, nodeRuntimeFor, withJsTooling } from './node.js';

const NEXT_CONFIG_FILES = ['next.config.js', 'next.config.mjs', 'next.config.ts'];

/** Port explicite dans un script `next start -p 3001` / `--port=3001`. */
const NEXT_START_PORT_RE = /(?:^|\s)(?:-p|--port)(?:\s+|=)\s*(\d{1,5})(?!\d)/;

function nextStartPort(startScript: string | undefined): number | null {
  if (typeof startScript !== 'string') return null;
  const match = NEXT_START_PORT_RE.exec(startScript);
  if (!match?.[1]) return null;
  const port = Number.parseInt(match[1], 10);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
}

/** Next.js: dependency or config file. */
export function detectNext(ctx: DetectionContext): Candidate | null {
  const pkg = ctx.packageJson();
  const deps = ctx.deps();
  const hasConfig = NEXT_CONFIG_FILES.some((file) => ctx.has(file));
  const hasNextDependency = typeof deps.next === 'string';
  if (!hasNextDependency && !hasConfig) return null;

  const runtime = nodeRuntimeFor(ctx);
  const scripts = ctx.scripts();
  const buildScript = scripts.build;
  const hasBuildScript = typeof buildScript === 'string' && buildScript.trim().length > 0;
  const pm = ctx.packageManager();
  // Le port du plan suit le script `start` (`-p/--port`) pour que le routage
  // reste cohérent : un `next start -p 30000` exposé sur 3000 ne répond jamais.
  // Sans port explicite, Next.js écoute sur 3000 par défaut.
  const port = nextStartPort(scripts.start) ?? 3000;

  const plan: BuildPlan = {
    version: 1,
    deployability: 'single-service-generated',
    framework: 'nextjs',
    runtime: runtime.runtime,
    root: '',
    ...(pkg ? { install: installCommand(ctx) } : {}),
    // Toujours via le gestionnaire (`npm run build`) ou le binaire local
    // (`npx --no-install next build`) : `next build` brut échoue sous les
    // builders génériques (`sh: 1: next: not found`), `npm run` non.
    build: jsScriptOrExecCommand(ctx, 'build', 'next build'),
    start: jsScriptOrExecCommand(ctx, 'start', 'next start'),
    port,
  };

  const reasons: string[] = [];
  if (hasNextDependency) reasons.push('Dépendance `next` trouvée dans `package.json`.');
  if (hasConfig) reasons.push('Fichier de configuration Next.js détecté.');
  reasons.push(`Gestionnaire de paquets détecté : ${pm}.`);

  const warnings: string[] = ["Pour un démarrage optimisé, activez `output: 'standalone'` dans next.config."];
  if (port !== 3000) {
    warnings.push(
      `Port de démarrage personnalisé détecté dans le script \`start\` (${port}) : le déploiement exposera ce port.`,
    );
  }

  return withJsTooling(ctx, {
    framework: 'nextjs',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.nextjs, {
      lockfile: ctx.hasJsLockfile(),
      pinnedRuntime: runtime.pinned,
      missingBuildScript: !hasBuildScript,
    }),
    reasons,
    warnings,
  });
}
