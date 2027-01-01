import { describe, expect, it } from 'vitest';
import { detect } from '../src/detect.js';
import { dockerfile, laravelFull, laravelMultiServices, nextjs, staticSite, vite } from './fixtures.js';

function snapshot(files: Record<string, string>) {
  return { files: Object.keys(files), read: (p: string) => files[p] ?? null };
}

describe('deployability (EPRO-01)', () => {
  it('marks single-service framework plans as single-service-generated', () => {
    expect(detect(nextjs).plan?.deployability).toBe('single-service-generated');
    expect(detect(vite).plan?.deployability).toBe('single-service-generated');
    expect(detect(staticSite).plan?.deployability).toBe('single-service-generated');
  });

  it('marks dockerfile plans as dockerfile-provided', () => {
    expect(detect(dockerfile).plan?.deployability).toBe('dockerfile-provided');
  });

  it('marks compose-provided plans as compose-provided', () => {
    const result = detect(snapshot({ 'docker-compose.yml': "services:\n  web:\n    image: nginx\n    ports:\n      - '80:80'\n" }));
    expect(result.plan?.framework).toBe('compose');
    expect(result.plan?.deployability).toBe('compose-provided');
  });

  it('marks Laravel generated plan as single-service-generated (Option A)', () => {
    const result = detect(laravelFull);
    expect(result.plan?.framework).toBe('laravel');
    expect(result.plan?.deployability).toBe('single-service-generated');
    // laravelFull déclare des jobs et un scheduler → services supplémentaires déclarés
    expect(result.plan?.services).toBeDefined();
    expect(result.plan?.services?.queue).toBeDefined();
    expect(result.plan?.services?.queue.command).toBe('php artisan queue:work');
    expect(result.plan?.services?.scheduler).toBeDefined();
    expect(result.plan?.services?.scheduler.command).toBe('php artisan schedule:work');
    expect(result.plan?.start).toContain('php artisan serve');
  });

  it('declares queue and scheduler services for Laravel multi-services', () => {
    const result = detect(laravelMultiServices);
    expect(result.plan?.framework).toBe('laravel');
    expect(result.plan?.deployability).toBe('single-service-generated');
    expect(result.plan?.services).toBeDefined();
    expect(result.plan?.services?.queue).toBeDefined();
    expect(result.plan?.services?.queue.command).toBe('php artisan queue:work');
    expect(result.plan?.services?.scheduler).toBeDefined();
    expect(result.plan?.services?.scheduler.command).toBe('php artisan schedule:work');
    expect(result.warnings.join(' ')).toContain('docker-compose.yml');
  });
});
