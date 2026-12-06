import { describe, expect, it } from 'vitest'
import { diagnoseFailure } from './deployment-diagnosis'

const compose = (names: string[]) =>
  names
    .map((n) => `error while interpolating services.api.environment.${n}: required variable ${n} is missing a value: ${n} est requis`)
    .join('\n')

describe('diagnostic : variables manquantes connues', () => {
  it('expose les noms (dédupliqués) quand le journal les donne avec certitude', () => {
    const d = diagnoseFailure({ status: 'failed', logs: compose(['AURA_API_URL', 'JWT_SECRET', 'AURA_API_URL']), projectId: 'p1' })
    expect(d?.missingEnvVars).toEqual(['AURA_API_URL', 'JWT_SECRET'])
  })

  it("n'expose rien pour la règle générique (noms inconnus)", () => {
    const d = diagnoseFailure({ status: 'failed', logs: 'Error: environment variable is missing', projectId: 'p1' })
    expect(d).not.toBeNull()
    expect(d?.missingEnvVars).toBeUndefined()
  })

  it('plafonne la liste à 20 noms', () => {
    const names = Array.from({ length: 30 }, (_, i) => `VAR_${String(i).padStart(2, '0')}`)
    const d = diagnoseFailure({ status: 'failed', logs: compose(names), projectId: 'p1' })
    expect(d?.missingEnvVars).toHaveLength(20)
  })

  it('ne renvoie jamais de valeur : uniquement des noms de variables valides', () => {
    const d = diagnoseFailure({ status: 'failed', logs: compose(['A_B1']) + '\nSECRET=hunter2', projectId: 'p1' })
    expect(d?.missingEnvVars).toEqual(['A_B1'])
    expect(JSON.stringify(d)).not.toContain('hunter2')
  })
})
