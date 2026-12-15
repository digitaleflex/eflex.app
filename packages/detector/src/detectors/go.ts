import type { BuildPlan, Candidate, DetectionContext } from '../types.js';
import { BASE_CONFIDENCE, scoreConfidence } from '../confidence.js';
import { goRuntime } from '../versions.js';

/** Go: présence de go.mod. */
export function detectGo(ctx: DetectionContext): Candidate | null {
  if (!ctx.has('go.mod')) return null;

  const goMod = ctx.read('go.mod');
  const version = goRuntime(goMod);
  const hasRootMain = ctx.has('main.go');
  const hasGoSum = ctx.has('go.sum');

  const plan: BuildPlan = {
    version: 1,
    deployability: 'single-service-generated',
    framework: 'go',
    runtime: version.runtime,
    root: '',
    install: 'go mod download',
    build: 'go build -o app .',
    start: './app',
    port: 8080,
  };

  const warnings: string[] = [];
  if (!hasRootMain) {
    warnings.push(
      'Aucun `main.go` trouvé à la racine : vérifiez la commande de build et le point d’entrée.',
    );
  }

  return {
    framework: 'go',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.go, {
      lockfile: hasGoSum,
      pinnedRuntime: version.pinned,
      missingEntrypoint: !hasRootMain,
    }),
    reasons: [
      'Fichier `go.mod` détecté : projet Go.',
      `Version Go retenue : ${version.version}.`,
    ],
    warnings,
  };
}
