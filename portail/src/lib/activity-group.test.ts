import { describe, expect, it } from 'vitest'
import { groupActivity, groupLabel } from './activity-group'
import type { DashboardActivity } from './dashboard-data'

const dep = (id: string, projectId: string, status: string, createdAt: string): DashboardActivity => ({
  kind: 'deployment', id, status, createdAt, projectId, projectName: projectId, commitSha: 'abc1234', framework: null,
})

describe('groupActivity', () => {
  it('fusionne les déploiements consécutifs du même projet, statut et jour', () => {
    const items = [
      dep('1', 'jeu-aris', 'live', '2026-11-22T18:00:00Z'),
      dep('2', 'jeu-aris', 'live', '2026-11-22T16:00:00Z'),
      dep('3', 'jeu-aris', 'live', '2026-11-22T09:00:00Z'),
    ]
    const grouped = groupActivity(items)
    expect(grouped).toHaveLength(1)
    expect(grouped[0]).toMatchObject({ id: '1', count: 3 })
  })

  it('ne fusionne pas des projets, statuts ou jours différents', () => {
    const grouped = groupActivity([
      dep('1', 'a', 'live', '2026-11-22T18:00:00Z'),
      dep('2', 'b', 'live', '2026-11-22T17:00:00Z'),
      dep('3', 'b', 'failed', '2026-11-22T16:00:00Z'),
      dep('4', 'b', 'failed', '2026-11-21T16:00:00Z'),
    ])
    expect(grouped.map((g) => g.id)).toEqual(['1', '2', '3', '4'])
    expect(grouped.every((g) => g.kind !== 'deployment' || g.count === 1)).toBe(true)
  })

  it("n'est pas interrompu à tort et conserve les autres événements", () => {
    const grouped = groupActivity([
      dep('1', 'a', 'live', '2026-11-22T18:00:00Z'),
      { kind: 'member_added', id: 'm', createdAt: '2026-11-22T17:00:00Z', memberName: 'Awa' },
      dep('2', 'a', 'live', '2026-11-22T16:00:00Z'),
    ])
    expect(grouped).toHaveLength(3)
  })

  it('ne modifie pas la liste reçue', () => {
    const items = [dep('1', 'a', 'live', '2026-11-22T18:00:00Z'), dep('2', 'a', 'live', '2026-11-22T17:00:00Z')]
    const copy = JSON.stringify(items)
    groupActivity(items)
    expect(JSON.stringify(items)).toBe(copy)
  })
})

describe('groupLabel', () => {
  it('formule le groupe', () => {
    expect(groupLabel('live', 6, 'En ligne')).toBe('6 mises en ligne')
    expect(groupLabel('failed', 2, 'Échec')).toBe('2 échecs')
    expect(groupLabel('building', 3, 'Build en cours')).toBe('3 × build en cours')
    expect(groupLabel('live', 1, 'En ligne')).toBe('En ligne')
  })
})
