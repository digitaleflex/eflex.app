import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { detect } from '../src/index.js';
import { allFixtures } from './fixtures.js';

const schemaPath = fileURLToPath(new URL('../../../schema/v1.json', import.meta.url));
const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as Record<string, unknown>;

const ajv = new Ajv2020({ allErrors: true, strict: false });
const validate = ajv.compile(schema);

describe('schema v1', () => {
  it('validates every produced build plan and alternative', () => {
    for (const fixture of allFixtures()) {
      const result = detect(fixture.snapshot);

      if (result.plan) {
        expect(
          validate(result.plan),
          `${fixture.name}: ${ajv.errorsText(validate.errors)}`,
        ).toBe(true);
      }

      for (const alternative of result.alternatives) {
        expect(
          validate(alternative),
          `${fixture.name} (alternative): ${ajv.errorsText(validate.errors)}`,
        ).toBe(true);
      }
    }
  });

  it('rejects any plan containing a top-level env key', () => {
    expect(validate({ version: 1, env: { DATABASE_URL: 'postgres://secret' } })).toBe(false);
  });

  it('accepts a string map in buildEnv', () => {
    expect(
      validate({ version: 1, deployability: 'single-service-generated', buildEnv: { PUBLIC_URL: 'https://example.com', FLAG: 'true' } }),
    ).toBe(true);
    expect(validate({ version: 1, deployability: 'single-service-generated', buildEnv: { RETRIES: 3 } })).toBe(false);
  });

  it('exige un fichier compose quand le framework vaut compose', () => {
    const base = { version: 1, framework: 'compose', runtime: 'docker@1', root: '', port: 80, deployability: 'compose-provided' };
    expect(validate(base)).toBe(false);
    expect(validate({ ...base, compose: { location: '/compose.yaml' } })).toBe(true);
    expect(validate({ ...base, compose: { location: '../compose.yaml' } })).toBe(false);
    expect(
      validate({
        ...base,
        compose: { location: '/compose.yaml', services: ['app', 'web'], service: 'web' },
      }),
    ).toBe(true);
  });

  it('accepte les runtimes Go et le framework react/go', () => {
    expect(
      validate({ version: 1, framework: 'go', runtime: 'go@1.22', root: '', port: 8080, deployability: 'single-service-generated' }),
    ).toBe(true);
    expect(
      validate({ version: 1, framework: 'react', runtime: 'static@1', root: '', port: 80, deployability: 'single-service-generated' }),
    ).toBe(true);
  });
});
