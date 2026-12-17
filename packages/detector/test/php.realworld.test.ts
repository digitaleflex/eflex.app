import { describe, expect, it } from 'vitest';
import { detect } from '../src/index.js';
import { makeSnapshot } from './fixtures.js';

describe('php/laravel realworld', () => {
  it('PHP composer sans lock (public/index.php) détecte php avec install composer', () => {
    const result = detect(makeSnapshot({
      'composer.json': JSON.stringify({ require: { php: '^8.2' } }),
      'public/index.php': '<?php echo "ok";\n',
    }));

    expect(result.framework).toBe('php');
    expect(result.plan?.install).toBe('composer install --no-dev --optimize-autoloader');
    expect(result.plan?.start).toBe('php -S 0.0.0.0:80 -t public');
    expect(result.plan?.port).toBe(80);
    expect(result.plan?.deployability).toBe('single-service-generated');
  });

  it('PHP composer.lock présent augmente la confiance', () => {
    const withoutLock = detect(makeSnapshot({
      'composer.json': JSON.stringify({ require: { php: '^8.2' } }),
      'public/index.php': '<?php echo "ok";\n',
    }));
    const withLock = detect(makeSnapshot({
      'composer.json': JSON.stringify({ require: { php: '^8.2' } }),
      'composer.lock': '{"packages":[]}',
      'public/index.php': '<?php echo "ok";\n',
    }));

    expect(withLock.framework).toBe('php');
    expect(withLock.confidence).toBeGreaterThan(withoutLock.confidence);
  });

  it('PHP racine index.php sans dossier public utilise le document root par défaut', () => {
    const result = detect(makeSnapshot({
      'composer.json': JSON.stringify({ require: { php: '^8.1' } }),
      'index.php': '<?php echo "ok";\n',
    }));

    expect(result.framework).toBe('php');
    expect(result.plan?.start).toBe('php -S 0.0.0.0:80');
    expect(result.plan?.port).toBe(80);
  });

  it('Laravel sans composer.lock reste détecté (serveur artisan)', () => {
    const result = detect(makeSnapshot({
      'composer.json': JSON.stringify({ require: { 'laravel/framework': '^11.0', php: '^8.2' } }),
      'artisan': '#!/usr/bin/env php',
      'public/index.php': '<?php // laravel\n',
    }));

    expect(result.framework).toBe('laravel');
    expect(result.plan?.start).toBe('php artisan serve --host=0.0.0.0 --port=${PORT:-8000}');
    expect(result.plan?.install).toBe('composer install --no-dev --optimize-autoloader');
    expect(result.plan?.port).toBe(8000);
  });

  it('Laravel avec build front Vite (package-lock) compose install + build', () => {
    const result = detect(makeSnapshot({
      'composer.json': JSON.stringify({ require: { 'laravel/framework': '^11.0', php: '^8.2' } }),
      'composer.lock': '{"packages":[]}',
      'artisan': '#!/usr/bin/env php',
      'public/index.php': '<?php // laravel\n',
      'package.json': JSON.stringify({ scripts: { build: 'vite build' }, devDependencies: { vite: '^5.0.0' } }),
      'package-lock.json': '{"lockfileVersion":3}',
    }));

    expect(result.framework).toBe('laravel');
    expect(result.plan?.install).toBe('composer install --no-dev --optimize-autoloader');
    expect(result.plan?.build).toBe('npm ci && npm run build');
    expect(result.plan?.start).toBe('php artisan serve --host=0.0.0.0 --port=${PORT:-8000}');
  });
});
