import { describe, expect, it } from 'vitest'
import { rollbackWarnings } from './rollback-guard'

describe('rollbackWarnings', () => {
  it('retourne les avertissements honnêtes attendus', () => {
    const codes = rollbackWarnings().map((w) => w.code)
    expect(codes).toEqual(['env_current', 'db_not_restored', 'volumes_unchanged'])
  })

  it('contient des messages explicites', () => {
    const text = rollbackWarnings().map((w) => w.message).join(' ')
    expect(text).toMatch(/variables d’environnement actuelles/i)
    expect(text).toMatch(/base de données ne sera pas restaurée/i)
    expect(text).toMatch(/volumes/i)
  })
})
