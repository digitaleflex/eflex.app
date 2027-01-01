import { describe, expect, it } from 'vitest';
import {
  buildPlane,
  deployBuiltImage,
  canReuseImage,
  type BuildManifest,
  type BuildContext,
} from '../src/build-plane.js';
import { generateDockerfile } from '../src/dockerfile.js';

function basePlan(overrides: Record<string, unknown> = {}): import('../src/types.js').BuildPlan {
  return {
    version: 1,
    framework: 'nextjs',
    runtime: 'node@22',
    root: '',
    port: 3000,
    deployability: 'single-service-generated',
    install: 'npm ci --omit=dev',
    build: 'npm run build',
    start: 'npm run start',
    ...overrides,
  } as import('../src/types.js').BuildPlan;
}

const ctx: BuildContext = {
  projectId: 'mon-projet',
  imageBase: 'eflex/mon-projet',
};

describe('build plane (EPRO-07)', () => {
  it('génère un manifest de build déterministe', () => {
    const plan = basePlan();
    const manifest = buildPlane(plan, ctx);

    expect(manifest.imageDigest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(manifest.imageTag).toBe(`eflex/mon-projet@${manifest.imageDigest}`);
    expect(manifest.dockerfile).toBeDefined();
    expect(manifest.dockerfile).toContain('FROM node:22-alpine');
    expect(manifest.port).toBe(3000);
    expect(manifest.startCommand).toBe('npm run start');
    expect(manifest.buildEnv).toEqual({});
    expect(manifest.buildArgs).toEqual({});
    expect(manifest.generatedAt).toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  it('deux plans identiques produisent le même digest', () => {
    const plan1 = basePlan();
    const plan2 = basePlan();
    const m1 = buildPlane(plan1, ctx);
    const m2 = buildPlane(plan2, ctx);
    expect(m1.imageDigest).toBe(m2.imageDigest);
    expect(m1.imageTag).toBe(m2.imageTag);
  });

  it('deux plans différents produisent des digests différents', () => {
    const plan1 = basePlan({ port: 3000 });
    const plan2 = basePlan({ port: 8000 });
    const m1 = buildPlane(plan1, ctx);
    const m2 = buildPlane(plan2, ctx);
    expect(m1.imageDigest).not.toBe(m2.imageDigest);
  });

  it('le framework docker (Dockerfile du dépôt) a un digest basé sur le plan seul', () => {
    const plan = basePlan({ framework: 'docker' as const, runtime: 'docker@1' });
    const manifest = buildPlane(plan, ctx);
    expect(manifest.dockerfile).toBeNull();
    expect(manifest.imageDigest).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it('deployBuiltImage déploie une image existante sans rebuild', () => {
    const plan = basePlan();
    const manifest = buildPlane(plan, ctx);
    const result = deployBuiltImage(plan, manifest, ctx);

    expect(result.imageTag).toBe(manifest.imageTag);
    expect(result.compose).toBeDefined();
    expect(result.portsExposes).toBe(3000);
    expect(result.services).toContain('app');
    expect(result.warnings.length).toBeGreaterThanOrEqual(0);
  });

  it('canReuseImage retourne true pour le même plan', () => {
    const plan = basePlan();
    const manifest = buildPlane(plan, ctx);
    expect(canReuseImage(manifest.imageDigest, plan, ctx)).toBe(true);
  });

  it('canReuseImage retourne false pour un plan différent', () => {
    const plan1 = basePlan({ port: 3000 });
    const plan2 = basePlan({ port: 8000 });
    const m1 = buildPlane(plan1, ctx);
    expect(canReuseImage(m1.imageDigest, plan2, ctx)).toBe(false);
  });

  it('les buildArgs et buildEnv sont conservés dans le manifest', () => {
    const plan = basePlan({
      buildArgs: { NEXT_PUBLIC_API_URL: 'https://api.example.com' },
      buildEnv: { PUBLIC_URL: 'https://example.com' },
    });
    const manifest = buildPlane(plan, ctx);
    expect(manifest.buildArgs).toEqual({ NEXT_PUBLIC_API_URL: 'https://api.example.com' });
    expect(manifest.buildEnv).toEqual({ PUBLIC_URL: 'https://example.com' });
    expect(manifest.dockerfile).toContain('ARG NEXT_PUBLIC_API_URL');
    expect(manifest.dockerfile).toContain('ENV PUBLIC_URL=https://example.com');
  });

  it('le contexte de build contient le Dockerfile', () => {
    const plan = basePlan();
    const manifest = buildPlane(plan, ctx);
    expect(manifest.buildContext['Dockerfile']).toBeDefined();
    expect(manifest.buildContext['Dockerfile']).toContain('FROM node:22-alpine');
  });
});
