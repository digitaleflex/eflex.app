import type { BuildPlan, Candidate, DetectionContext, ServiceSpec } from '../types.js';
import { BASE_CONFIDENCE, scoreConfidence } from '../confidence.js';
import { phpRuntime } from '../versions.js';
import { installCommand, runScriptCommand, withJsTooling } from './node.js';

/** Laravel: laravel/framework in composer.json plus an artisan entrypoint. */
export function detectLaravel(ctx: DetectionContext): Candidate | null {
  const composer = ctx.composerJson();
  const requiresLaravel = typeof composer?.require?.['laravel/framework'] === 'string';
  if (!requiresLaravel || !ctx.has('artisan')) return null;

  const php = phpRuntime(composer?.require?.php ?? null);
  const scripts = ctx.scripts();
  const buildScript = scripts.build;
  const hasBuildScript = typeof buildScript === 'string' && buildScript.trim().length > 0;
  const hasHorizon =
    typeof composer?.require?.['laravel/horizon'] === 'string' ||
    typeof composer?.['require-dev']?.['laravel/horizon'] === 'string';
  const hasJobs = ctx.list().some((file) => file.startsWith('app/Jobs/'));
  const hasScheduler = ctx.has('routes/console.php') || ctx.has('app/Console/Kernel.php');
  const hasPublicIndex = ctx.has('public/index.php');
  const hasComposerLock = ctx.has('composer.lock') || ctx.hasRepo('composer.lock');

  const hasQueue = hasJobs || hasHorizon;

  // Services Laravel supplémentaires (workers, scheduler). Ils sont déclarés
  // dans le plan à titre informatif : le serveur web reste déployable
  // automatiquement (single-service-generated), mais ces services requièrent
  // un docker-compose.yml fourni (voie D1) pour être déployés par la plateforme.
  const services: Record<string, ServiceSpec> = {};
  if (hasQueue) {
    services.queue = {
      command: 'php artisan queue:work',
      replicas: 1,
    };
  }
  if (hasScheduler) {
    services.scheduler = {
      command: 'php artisan schedule:work',
      replicas: 1,
    };
  }

  // Option A (ADR-0020): plan mono-service déployable automatiquement.
  // Les workers/scheduler déclarés ci-dessus restent à traiter via compose fourni (D1).
  const plan: BuildPlan = {
    version: 1,
    deployability: 'single-service-generated',
    framework: 'laravel',
    runtime: php.runtime,
    root: '',
    install: 'composer install --no-dev --optimize-autoloader',
    ...(hasBuildScript ? { build: `${installCommand(ctx)} && ${runScriptCommand(ctx, 'build')}` } : {}),
    start: 'php artisan serve --host=0.0.0.0 --port=${PORT:-8000}',
    port: 8000,
    healthcheck: '/',
    ...(Object.keys(services).length > 0 ? { services } : {}),
  };

  const reasons = [
    '`laravel/framework` trouvé dans `composer.json`.',
    'Fichier `artisan` présent à la racine.',
    `Version PHP retenue : ${php.version}.`,
    'Plan mono-service généré (serveur web Laravel) pour un déploiement automatique.',
  ];
  if (hasBuildScript) reasons.push('Script `build` présent : les assets front sont compilés.');
  if (hasQueue) reasons.push('Signal file d\'attente détecté (`app/Jobs/**` ou Laravel Horizon) : worker non déployé automatiquement.');
  if (hasScheduler) reasons.push('Signal planificateur Laravel détecté : scheduler non déployé automatiquement.');

  const warnings: string[] = [];
  if (!hasPublicIndex) {
    warnings.push('`public/index.php` est absent : la configuration du serveur web doit être vérifiée.');
  }
  warnings.push(
    'Plan Laravel mono-service par défaut. Pour queue/worker, scheduler, stockage partagé ou migrations orchestrées, ajoutez un docker-compose.yml (ou compose.yaml) : le compose fourni sera déployé tel quel (voie D1).',
  );
  if (hasQueue) {
    warnings.push('File d\'attente détectée : ajoutez un service worker dédié dans un compose fourni (ex. `php artisan queue:work`).');
  }
  if (hasScheduler) {
    warnings.push('Planificateur détecté : ajoutez un service scheduler dédié dans un compose fourni (ex. `php artisan schedule:work`).');
  }

  const candidate: Candidate = {
    framework: 'laravel',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.laravel, {
      lockfile: hasComposerLock,
      pinnedRuntime: php.pinned,
      missingEntrypoint: !hasPublicIndex,
    }),
    reasons,
    warnings,
  };
  return hasBuildScript ? withJsTooling(ctx, candidate) : candidate;
}
