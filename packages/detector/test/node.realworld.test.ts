import { describe, expect, it } from 'vitest';
import { detect } from '../src/index.js';
import { makeSnapshot } from './fixtures.js';

describe('node realworld', () => {
  it('Next.js standard (package-lock + scripts)', () => {
    const result = detect(makeSnapshot({
      'package.json': JSON.stringify({
        scripts: { build: 'next build', start: 'next start' },
        dependencies: { next: '14.2.0', react: '18.3.0', 'react-dom': '18.3.0' },
      }),
      'package-lock.json': '{"lockfileVersion":3}',
      'next.config.mjs': 'export default {};\n',
    }));

    expect(result.framework).toBe('nextjs');
    expect(result.plan?.install).toBe('npm ci');
    expect(result.plan?.build).toBe('npm run build');
    expect(result.plan?.start).toBe('npm run start');
    expect(result.plan?.deployability).toBe('single-service-generated');
  });

  it('Node generic avec start script', () => {
    const result = detect(makeSnapshot({
      'package.json': JSON.stringify({
        scripts: { start: 'node server.js' },
        dependencies: { express: '^4.19.0' },
      }),
      'package-lock.json': '{"lockfileVersion":3}',
      'server.js': 'console.log("api")\n',
    }));

    expect(result.plan?.framework).toBe('node');
    expect(result.plan?.start).toContain('start');
    expect(result.plan?.deployability).toBe('single-service-generated');
  });

  it('Node express sans script start utilise server.js', () => {
    const result = detect(makeSnapshot({
      'package.json': JSON.stringify({ dependencies: { express: '^4.19.0' } }),
      'package-lock.json': '{"lockfileVersion":3}',
      'server.js': 'const app = require("express")();\n',
    }));

    expect(result.plan?.framework).toBe('node');
    expect(result.plan?.start).toBe('node server.js');
  });

  it('Node TS avec script start non standard (node dist/index.js) conserve npm run start', () => {
    const result = detect(makeSnapshot({
      'package.json': JSON.stringify({
        scripts: { build: 'tsc -p tsconfig.json', start: 'node dist/index.js' },
        dependencies: { express: '^4.19.0' },
      }),
      'package-lock.json': '{"lockfileVersion":3}',
      'src/index.ts': 'import express from "express";\n',
    }));

    expect(result.plan?.framework).toBe('node');
    expect(result.plan?.install).toBe('npm ci');
    expect(result.plan?.build).toBe('npm run build');
    expect(result.plan?.start).toBe('npm run start');
    expect(result.plan?.deployability).toBe('single-service-generated');
  });

  it('Node avec start préfixé par env (NODE_ENV=production node server.js) utilise le script start', () => {
    const result = detect(makeSnapshot({
      'package.json': JSON.stringify({
        scripts: { start: 'NODE_ENV=production node server.js' },
        dependencies: { express: '^4.19.0' },
      }),
      'yarn.lock': '',
      'server.js': 'require("express")();\n',
    }));

    expect(result.plan?.framework).toBe('node');
    expect(result.plan?.install).toBe('yarn install --frozen-lockfile');
    expect(result.plan?.start).toBe('yarn run start');
  });

  it('Node sans script start utilise le champ main comme point d’entrée', () => {
    const result = detect(makeSnapshot({
      'package.json': JSON.stringify({
        main: 'src/server.js',
        dependencies: { fastify: '^4.0.0' },
      }),
      'package-lock.json': '{"lockfileVersion":3}',
      'src/server.js': 'module.exports = {};\n',
    }));

    expect(result.plan?.framework).toBe('node');
    expect(result.plan?.start).toBe('node src/server.js');
  });
});
