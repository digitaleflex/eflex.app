import type { BuildPlan, Candidate, DetectionContext } from '../types.js';
import { BASE_CONFIDENCE, scoreConfidence } from '../confidence.js';
import { installCommand, jsScriptOrExecCommand, nodeRuntimeFor, withJsTooling } from './node.js';

/** Nuxt: dependency `nuxt`, served by the Nitro Node server. */
export function detectNuxt(ctx: DetectionContext): Candidate | null {
  const pkg = ctx.packageJson();
  const deps = ctx.deps();
  if (typeof deps.nuxt !== 'string') return null;

  const runtime = nodeRuntimeFor(ctx);
  const scripts = ctx.scripts();
  const hasBuildScript = typeof scripts.build === 'string' && scripts.build.trim().length > 0;
  const pm = ctx.packageManager();

  const plan: BuildPlan = {
    version: 1,
    deployability: 'single-service-generated',
    framework: 'nuxt',
    runtime: runtime.runtime,
    root: '',
    ...(pkg ? { install: installCommand(ctx) } : {}),
    build: jsScriptOrExecCommand(ctx, 'build', 'nuxt build'),
    start: 'node .output/server/index.mjs',
    port: 3000,
  };

  return withJsTooling(ctx, {
    framework: 'nuxt',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.nuxt, {
      lockfile: ctx.hasJsLockfile(),
      pinnedRuntime: runtime.pinned,
      missingBuildScript: !hasBuildScript,
    }),
    reasons: [
      'Dépendance `nuxt` trouvée dans `package.json`.',
      'Sortie Nitro servie par `node .output/server/index.mjs`.',
      `Gestionnaire de paquets détecté : ${pm}.`,
    ],
    warnings: [],
  });
}
