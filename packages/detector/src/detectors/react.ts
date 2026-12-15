import type { BuildPlan, Candidate, DetectionContext } from '../types.js';
import { BASE_CONFIDENCE, scoreConfidence } from '../confidence.js';
import { installCommand, withJsTooling } from './node.js';

function hasReactScripts(ctx: DetectionContext): boolean {
  const deps = ctx.deps();
  if (typeof deps['react-scripts'] === 'string') return true;
  const scripts = ctx.scripts();
  return Object.values(scripts).some(
    (value) => typeof value === 'string' && value.includes('react-scripts'),
  );
}

/** Create React App: react-scripts produit un build statique dans build/. */
export function detectReact(ctx: DetectionContext): Candidate | null {
  if (!hasReactScripts(ctx)) return null;

  const pm = ctx.packageManager();
  const plan: BuildPlan = {
    version: 1,
    deployability: 'single-service-generated',
    framework: 'react',
    runtime: 'static@1',
    root: '',
    install: installCommand(ctx),
    build: `${pm} run build`,
    publish: 'build',
    port: 80,
  };

  return withJsTooling(ctx, {
    framework: 'react',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.react, {
      lockfile: ctx.hasJsLockfile(),
    }),
    reasons: [
      'Dépendance ou script `react-scripts` détecté (Create React App).',
      'La sortie est servie en statique avec `publish: build`.',
      `Gestionnaire de paquets détecté : ${pm}.`,
    ],
    warnings: [],
  });
}
