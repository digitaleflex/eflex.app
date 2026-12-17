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
  const cmdMains = ctx
    .list()
    .filter((f) => /^cmd\/[^/]+\/main\.go$/.test(f))
    .map((f) => f.slice(0, -'/main.go'.length));

  const buildTarget = hasRootMain ? '.' : cmdMains.length === 1 ? `./${cmdMains[0]}` : '.';

  const plan: BuildPlan = {
    version: 1,
    deployability: 'single-service-generated',
    framework: 'go',
    runtime: version.runtime,
    root: '',
    install: 'go mod download',
    build: `go build -o app ${buildTarget}`,
    start: './app',
    port: 8080,
  };

  const warnings: string[] = [];
  if (!hasRootMain && cmdMains.length === 0) {
    warnings.push(
      'Aucun `main.go` trouvé à la racine : vérifiez la commande de build et le point d’entrée.',
    );
  } else if (!hasRootMain && cmdMains.length > 1) {
    warnings.push(
      `Plusieurs points d’entrée Go détectés (${cmdMains.join(', ')}) : vérifiez la commande de build.`,
    );
  }

  const reasons = [
    'Fichier `go.mod` détecté : projet Go.',
    `Version Go retenue : ${version.version}.`,
  ];
  if (!hasRootMain && cmdMains.length === 1) {
    reasons.push(`Point d’entrée détecté dans \`${cmdMains[0]}/main.go\`.`);
  }

  return {
    framework: 'go',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.go, {
      lockfile: hasGoSum,
      pinnedRuntime: version.pinned,
      missingEntrypoint: !hasRootMain && cmdMains.length !== 1,
    }),
    reasons,
    warnings,
  };
}
