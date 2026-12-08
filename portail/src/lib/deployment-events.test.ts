import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  notified: [] as Array<{ userIds: string[]; type: string; title: string; body?: string; dedupeKey?: string }>,
  groupStatuses: [] as Array<{ status: string }>,
}))

vi.mock('@/lib/event-bus', () => ({ publish: async () => undefined }))
vi.mock('@/lib/notifications', () => ({
  memberIds: async () => ['u1', 'u2'],
  notify: async (input: { userIds: string[]; type: string; title: string; body?: string; dedupeKey?: string }) => {
    state.notified.push(input)
    return input.userIds
  },
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { deployment: { findMany: async () => state.groupStatuses } },
}))

import { announceDeploymentStatus } from './deployment-events'

beforeEach(() => {
  state.notified.length = 0
  state.groupStatuses = []
})

const base = {
  organizationId: 'org-1',
  projectId: 'proj-1',
  projectName: 'Boutique',
  deploymentId: 'dep-1',
}

describe('announceDeploymentStatus — cause et destinataires', () => {
  it('un échec affiche la cause probable quand elle est connue', async () => {
    await announceDeploymentStatus({ ...base, status: 'failed', failureCause: 'Le port d’écoute n’a pas été détecté.' })
    expect(state.notified).toHaveLength(1)
    const note = state.notified[0]!
    expect(note.type).toBe('deployment.failed')
    expect(note.userIds).toEqual(['u1', 'u2'])
    expect(note.body).toContain('Le port d’écoute n’a pas été détecté.')
    expect(note.body).toMatch(/journaux/i)
  })

  it('un échec sans cause garde le texte générique', async () => {
    await announceDeploymentStatus({ ...base, status: 'failed' })
    expect(state.notified).toHaveLength(1)
    expect(state.notified[0]!.body).not.toContain('Cause probable')
    expect(state.notified[0]!.body).toMatch(/journaux/i)
  })

  it('un succès notifie sans cause', async () => {
    await announceDeploymentStatus({ ...base, status: 'live' })
    expect(state.notified).toHaveLength(1)
    expect(state.notified[0]!.type).toBe('deployment.succeeded')
  })

  it('un état intermédiaire ne notifie pas', async () => {
    await announceDeploymentStatus({ ...base, status: 'building' })
    expect(state.notified).toHaveLength(0)
  })

  it('un lot incomplet ne notifie pas tant qu’il n’est pas terminé', async () => {
    state.groupStatuses = [{ status: 'live' }, { status: 'building' }]
    await announceDeploymentStatus({ ...base, status: 'live', groupId: 'g1' })
    expect(state.notified).toHaveLength(0)
  })

  it('un lot terminé notifie une seule fois, en agrégé', async () => {
    state.groupStatuses = [{ status: 'live' }, { status: 'failed' }]
    await announceDeploymentStatus({ ...base, status: 'failed', groupId: 'g1' })
    expect(state.notified).toHaveLength(1)
    expect(state.notified[0]!.type).toBe('deployment.failed')
    expect(state.notified[0]!.dedupeKey).toBe('deployment-group:g1:mixed')
  })
})
