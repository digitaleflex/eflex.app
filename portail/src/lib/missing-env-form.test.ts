import { describe, expect, it } from 'vitest'
import { bulkBody, splitMissingEnv, submitLabel, validateMissingEnv } from './missing-env-form'

describe('validateMissingEnv', () => {
  it('accepte quand chaque variable a une valeur', () => {
    const result = validateMissingEnv({ names: ['A', 'B'], values: { A: 'x', B: 'y z' } })
    expect(result).toEqual({ ok: true, vars: [{ key: 'A', value: 'x' }, { key: 'B', value: 'y z' }] })
  })

  it('refuse une valeur vide ou faite d’espaces, champ par champ', () => {
    const result = validateMissingEnv({ names: ['A', 'B', 'C'], values: { A: 'ok', B: '', C: '   ' } })
    expect(result).toEqual({ ok: false, errors: { B: 'Saisissez une valeur.', C: 'Saisissez une valeur.' } })
  })

  it('traite une valeur absente comme vide', () => {
    expect(validateMissingEnv({ names: ['A'], values: {} })).toMatchObject({ ok: false })
  })

  it('ne modifie pas les valeurs saisies (espaces conservés)', () => {
    const result = validateMissingEnv({ names: ['A'], values: { A: ' avec espaces ' } })
    expect(result).toEqual({ ok: true, vars: [{ key: 'A', value: ' avec espaces ' }] })
  })
})

describe('bulkBody / submitLabel', () => {
  it('ajoute appId seulement s’il est fourni', () => {
    expect(bulkBody([{ key: 'A', value: '1' }])).toEqual({ vars: [{ key: 'A', value: '1' }] })
    expect(bulkBody([{ key: 'A', value: '1' }], 'app-1')).toEqual({ vars: [{ key: 'A', value: '1' }], appId: 'app-1' })
  })
  it('accorde le libellé', () => {
    expect(submitLabel(1)).toBe('Enregistrer la variable et relancer')
    expect(submitLabel(3)).toBe('Enregistrer les variables et relancer')
  })
})

describe('splitMissingEnv', () => {
  it('ne redemande pas une variable déjà enregistrée', () => {
    expect(splitMissingEnv(['A', 'B', 'C'], ['B', 'Z'])).toEqual({ toFill: ['A', 'C'], saved: ['B'] })
  })
  it('tout est enregistré : plus rien à saisir', () => {
    expect(splitMissingEnv(['A', 'B'], ['A', 'B'])).toEqual({ toFill: [], saved: ['A', 'B'] })
  })
  it('rien d’enregistré : tout reste à saisir', () => {
    expect(splitMissingEnv(['A'], [])).toEqual({ toFill: ['A'], saved: [] })
  })
})
