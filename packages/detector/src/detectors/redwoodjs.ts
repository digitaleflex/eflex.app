import type { BuildPlan, Candidate, DetectionContext } from '../types.js';
import { BASE_CONFIDENCE, scoreConfidence } from '../confidence.js';
import { installCommand, jsScriptOrExecCommand, runScriptCommand, withJsTooling } from './node.js';

/** RedwoodJS: dépendances @redwoodjs/api, @redwoodjs/db, etc. */
export function detectRedwoodjs(ctx: DetectionContext): Candidate | null {
  const deps = ctx.deps();
  const hasRedwood =
    typeof deps['@redwoodjs/api'] === 'string' ||
    typeof deps['@redwoodjs/db'] === 'string';

  if (!hasRedwood) return null;

  const pkg = ctx.packageJson();
  const scripts = ctx.scripts();
  const hasBuildScript = typeof scripts.build === 'string' && scripts.build.trim().length > 0;
  const pm = ctx.packageManager();

  const plan: BuildPlan = {
    version: 1,
    deployability: 'single-service-generated',
    framework: 'redwoodjs',
    runtime: 'node@20',
    root: '',
    ...(pkg ? { install: installCommand(ctx) } : {}),
    build: hasBuildScript ? runScriptCommand(ctx, 'build') : `${pm} run build`,
    start: jsScriptOrExecCommand(ctx, 'start', 'redwood serve'),
    port: 8910,
  };

  return withJsTooling(ctx, {
    framework: 'redwoodjs',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.redwoodjs, {
      lockfile: ctx.hasJsLockfile(),
      missingBuildScript: !hasBuildScript,
    }),
    reasons: [
      'Dépendances RedwoodJS détectées (@redwoodjs/api, @redwoodjs/db).',
      'Framework fullstack React + Prisma + GraphQL.',
      `Gestionnaire de paquets détecté : ${pm}.`,
    ],
    warnings: [],
  });
}