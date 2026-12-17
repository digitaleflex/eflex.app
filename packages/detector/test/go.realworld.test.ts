import { describe, expect, it } from 'vitest';
import { detect } from '../src/index.js';
import { makeSnapshot } from './fixtures.js';

describe('go realworld', () => {
  it('cmd/server/main.go sélectionne le bon target de build', () => {
    const result = detect(makeSnapshot({
      'go.mod': 'module example.com/app\n\ngo 1.22\n',
      'go.sum': '',
      'cmd/server/main.go': 'package main\nfunc main(){}\n',
    }));

    expect(result.framework).toBe('go');
    expect(result.plan?.build).toBe('go build -o app ./cmd/server');
    expect(result.plan?.start).toBe('./app');
    expect(result.plan?.deployability).toBe('single-service-generated');
    expect(result.warnings).toEqual([]);
  });

  it('plusieurs cmd/*/main.go avertit sans casser le plan', () => {
    const result = detect(makeSnapshot({
      'go.mod': 'module example.com/app\n\ngo 1.22\n',
      'cmd/api/main.go': 'package main\nfunc main(){}\n',
      'cmd/worker/main.go': 'package main\nfunc main(){}\n',
    }));

    expect(result.framework).toBe('go');
    expect(result.plan?.build).toBe('go build -o app .');
    expect(result.warnings.join(' ')).toContain('Plusieurs points d’entrée Go');
  });
});
