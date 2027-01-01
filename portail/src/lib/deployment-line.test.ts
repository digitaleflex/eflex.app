import { describe, expect, it } from 'vitest'
import { deploymentLine } from '@/lib/deployment-line'
import { DEPLOYMENT_STATUSES } from '@/lib/deployment-state'

describe('deploymentLine', () => {
  it('reste vide tant que rien n’a commencé', () => {
    expect(deploymentLine('queued', false)).toEqual(['todo', 'todo', 'todo'])
    expect(deploymentLine('pending', false)).toEqual(['todo', 'todo', 'todo'])
  })

  it('suit l’analyse puis la construction', () => {
    expect(deploymentLine('analyzing', false)).toEqual(['active', 'todo', 'todo'])
    expect(deploymentLine('provisioning', false)).toEqual(['active', 'todo', 'todo'])
    expect(deploymentLine('building', false)).toEqual(['done', 'active', 'todo'])
  })

  it('garde « Build » actif pendant `deploying` : la construction a lieu à ce moment-là', () => {
    expect(deploymentLine('deploying', true)).toEqual(['done', 'active', 'todo'])
  })

  it('arrête la ligne là où l’échec est connu', () => {
    expect(deploymentLine('failed', false)).toEqual(['failed', 'todo', 'todo'])
    expect(deploymentLine('failed', true)).toEqual(['done', 'failed', 'todo'])
  })

  it('n’affirme aucune étape pour un déploiement annulé ou un statut inconnu', () => {
    expect(deploymentLine('cancelled', true)).toEqual(['todo', 'todo', 'todo'])
    expect(deploymentLine('autre', true)).toEqual(['todo', 'todo', 'todo'])
  })

  it('ne remplit la fin de la ligne que pour `live`', () => {
    const complete = DEPLOYMENT_STATUSES.filter((status) => deploymentLine(status, true)[2] === 'done')
    expect(complete).toEqual(['live'])
  })
})
