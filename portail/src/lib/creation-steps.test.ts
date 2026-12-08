import { describe, expect, it } from 'vitest'
import { creationStep } from '@/lib/creation-steps'

describe('creationStep', () => {
  it('mode dépôt : commence à l’étape 1 (source), jamais terminée d’avance', () => {
    expect(creationStep('git', { analyzed: false, planSelected: false, ready: false })).toBe(1)
  })

  it('mode dépôt : analyse sans plan sélectionné → étape 2 (monorepo, stack inconnue)', () => {
    expect(creationStep('git', { analyzed: true, planSelected: false, ready: false })).toBe(2)
  })

  it('mode dépôt : plan sélectionné mais nom manquant → étape 3 (configuration)', () => {
    expect(creationStep('git', { analyzed: true, planSelected: true, ready: false })).toBe(3)
  })

  it('mode dépôt : tout est prêt → étape 4 (déployer)', () => {
    expect(creationStep('git', { analyzed: true, planSelected: true, ready: true })).toBe(4)
  })

  it('mode image : saisie en cours → étape 2, prête → étape 4 (variables facultatives)', () => {
    expect(creationStep('image', { analyzed: false, planSelected: false, ready: false })).toBe(2)
    expect(creationStep('image', { analyzed: false, planSelected: false, ready: true })).toBe(4)
  })
})
