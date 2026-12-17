import { describe, expect, it } from 'vitest'
import { buildProjectArtifacts, deploymentKind, planDeployability } from './deploy-plan'
import type { BuildPlan } from '@eflex/detector'

function plan(overrides: Partial<BuildPlan>): BuildPlan {
  return {
    version: 1,
    deployability: 'single-service-generated',
    framework: 'node',
    runtime: 'node@22',
    root: '',
    port: 3000,
    start: 'node server.js',
    ...overrides,
  }
}

describe('deploy-plan matrix (EPRO-02)', () => {
  it('node single-service => deployable single-service-generated', () => {
    const p = plan({ framework: 'node', runtime: 'node@22', port: 3000, start: 'node server.js' })
    const artifacts = buildProjectArtifacts(p, 'p1', 'a.eflex.app')
    expect(planDeployability(p)).toBe('single-service-generated')
    expect(deploymentKind(p, artifacts)).toBe('single')
    expect(artifacts.portsExposes).toBe(3000)
  })

  it('dockerfile fourni => dockerfile-provided / single kind', () => {
    const p = plan({ framework: 'docker', runtime: 'docker@1', port: 8080, dockerfile: 'Dockerfile', deployability: 'dockerfile-provided' })
    const artifacts = buildProjectArtifacts(p, 'p1', 'a.eflex.app')
    expect(planDeployability(p)).toBe('dockerfile-provided')
    expect(deploymentKind(p, artifacts)).toBe('single')
  })

  it('compose fourni => compose-provided / compose kind', () => {
    const p = plan({
      framework: 'compose',
      runtime: 'docker@1',
      port: 80,
      deployability: 'compose-provided',
      compose: { location: '/compose.yaml' },
    })
    const artifacts = buildProjectArtifacts(p, 'p1', 'a.eflex.app')
    expect(planDeployability(p)).toBe('compose-provided')
    expect(deploymentKind(p, artifacts)).toBe('compose')
  })

  it('multi-services généré => unsupported (refus)', () => {
    const p = plan({
      framework: 'laravel',
      deployability: 'generated-multiservice-unsupported',
      port: 8000,
      services: { app: { command: 'php artisan serve' }, queue: { command: 'php artisan queue:work' } },
    })
    const artifacts = buildProjectArtifacts(p, 'p1', 'a.eflex.app')
    expect(planDeployability(p)).toBe('generated-multiservice-unsupported')
    expect(deploymentKind(p, artifacts)).toBe('multiple-without-compose')
  })
})
