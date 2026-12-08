import { describe, expect, it } from 'vitest'
import { filterMigrationStates, projectMigrationState, type MigrationProjectInput } from '@/lib/migration-tracking'

const base: MigrationProjectInput = {
  projectId: 'p1',
  name: 'Site',
  repoUrl: 'https://github.com/org/site.git',
  envVarCount: 3,
  firstLiveAt: new Date('2026-11-20T10:00:00Z'),
  domains: [
    {
      hostname: 'www.example.com',
      verifiedAt: new Date('2026-11-21T10:00:00Z'),
      tlsValid: true,
      tlsCheckedAt: new Date('2026-11-22T10:00:00Z'),
    },
  ],
  monitors: [{ enabled: true, lastStatus: 'up', lastCheckedAt: new Date('2026-12-01T10:00:00Z') }],
}

describe('projectMigrationState', () => {
  it('termine un projet migré de bout en bout, sans prochaine action', () => {
    const state = projectMigrationState(base)
    expect(state.overall).toBe('done')
    expect(state.steps.every((step) => step.status === 'done')).toBe(true)
    expect(state.nextAction).toBeNull()
  })

  it('marque « à migrer » sans déploiement et propose les variables', () => {
    const state = projectMigrationState({ ...base, envVarCount: 0, firstLiveAt: null, domains: [], monitors: [] })
    expect(state.overall).toBe('todo')
    expect(state.nextAction?.label).toBe('Configurer les variables')
    expect(state.nextAction?.href).toBe('/dashboard/projects/p1/settings#variables')
  })

  it('marque « en cours » après le premier déploiement', () => {
    const state = projectMigrationState({ ...base, domains: [], monitors: [] })
    expect(state.overall).toBe('doing')
    expect(state.nextAction?.label).toBe('Ajouter un domaine')
  })

  it('exige un certificat valide pour la bascule, pas seulement la vérification', () => {
    const state = projectMigrationState({
      ...base,
      domains: [{ hostname: 'www.example.com', verifiedAt: new Date('2026-11-21T10:00:00Z'), tlsValid: false, tlsCheckedAt: null }],
      monitors: [],
    })
    expect(state.steps.find((step) => step.id === 'domain')?.status).toBe('done')
    expect(state.steps.find((step) => step.id === 'cutover')?.status).toBe('todo')
    expect(state.nextAction?.label).toBe('Relancer un déploiement')
  })

  it('exige une sonde reçue pour la surveillance (activée ne suffit pas)', () => {
    const state = projectMigrationState({
      ...base,
      monitors: [{ enabled: true, lastStatus: 'unknown', lastCheckedAt: null }],
    })
    expect(state.steps.find((step) => step.id === 'monitoring')?.status).toBe('todo')
  })

  it('n’invente pas de dépôt quand il est absent', () => {
    const state = projectMigrationState({ ...base, repoUrl: null })
    expect(state.steps.find((step) => step.id === 'repo')?.status).toBe('todo')
  })
})

describe('filterMigrationStates', () => {
  it('filtre à migrer / en cours / terminé', () => {
    const done = projectMigrationState(base)
    const doing = projectMigrationState({ ...base, projectId: 'p2', domains: [], monitors: [] })
    const todo = projectMigrationState({ ...base, projectId: 'p3', firstLiveAt: null })
    expect(filterMigrationStates([done, doing, todo], 'all')).toHaveLength(3)
    expect(filterMigrationStates([done, doing, todo], 'done').map((s) => s.projectId)).toEqual(['p1'])
    expect(filterMigrationStates([done, doing, todo], 'doing').map((s) => s.projectId)).toEqual(['p2'])
    expect(filterMigrationStates([done, doing, todo], 'todo').map((s) => s.projectId)).toEqual(['p3'])
  })
})
