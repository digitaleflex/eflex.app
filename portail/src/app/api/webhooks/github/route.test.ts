import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NULL_SHA, isDeletedPush, matchesPushProject, normalizeRepoFullName } from '@/lib/github-push-filter'

const state = vi.hoisted(() => ({
  allowed: true,
  valid: true,
  deliveries: new Set<string>(),
  projects: [] as Array<{
    id: string
    name: string
    organizationId: string
    branch: string
    productionBranch: string | null
    installationId: string | null
    repoFullName: string | null
    repoUrl: string | null
    apps: Array<{ id: string; name: string; root: string; position: number }>
  }>,
  enqueued: [] as unknown[],
  updated: [] as unknown[],
}))

vi.mock('@/lib/rate-limit', () => ({ allowIp: async () => state.allowed }))
vi.mock('@/lib/github-app', () => ({
  getWebhookSecret: async () => 'secret-de-test',
  verifyGitHubWebhook: () => state.valid,
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    webhookDelivery: {
      create: async ({ data }: { data: { id: string } }) => {
        if (state.deliveries.has(data.id)) throw new Error('unique')
        state.deliveries.add(data.id)
      },
    },
    project: {
      findMany: async () => state.projects,
      update: async (args: unknown) => {
        state.updated.push(args)
      },
    },
  },
}))
vi.mock('@/lib/project-deployments', () => ({
  enqueueProjectDeployment: async (project: { id: string }, options: unknown) => {
    state.enqueued.push({ project, options })
    return { deploymentId: 'dep-1', deployments: [], groupId: null, skipped: [] }
  },
}))
vi.mock('@/lib/multi-app', () => ({ multiAppEnabled: () => true }))
vi.mock('@/lib/project-previews', () => ({
  parsePullRequestEvent: () => null,
  handlePullRequestEvent: async () => [],
}))

import { POST } from './route'

const SHA = 'a'.repeat(40)
let deliverySeq = 0

function pushRequest(payload: Record<string, unknown>) {
  deliverySeq += 1
  return POST(
    new NextRequest('https://eflex.test/api/webhooks/github', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-github-event': 'push',
        'x-github-delivery': `livraison-${deliverySeq}`,
      },
      body: JSON.stringify(payload),
    }),
  )
}

const pushPayload = (overrides: Record<string, unknown> = {}) => ({
  ref: 'refs/heads/main',
  after: SHA,
  repository: { full_name: 'acme/shop', default_branch: 'main' },
  installation: { id: 123 },
  commits: [],
  ...overrides,
})

function monoApp(id: string) {
  return [{ id: `app-${id}`, name: 'web', root: '', position: 0 }]
}

beforeEach(() => {
  state.allowed = true
  state.valid = true
  state.deliveries.clear()
  state.enqueued.length = 0
  state.updated.length = 0
  state.projects = []
})

describe('POST /api/webhooks/github — push', () => {
  it('ignore une branche supprimée (deleted: true)', async () => {
    state.projects = [
      {
        id: 'p1',
        name: 'Boutique',
        organizationId: 'org-1',
        branch: 'main',
        productionBranch: 'main',
        installationId: '123',
        repoFullName: 'acme/shop',
        repoUrl: 'https://github.com/acme/shop',
        apps: monoApp('p1'),
      },
    ]
    const res = await pushRequest(pushPayload({ deleted: true }))
    expect(await res.json()).toEqual({ received: true, ignored: true })
    expect(state.enqueued).toHaveLength(0)
  })

  it('ignore un SHA nul (suppression de référence sans deleted)', async () => {
    state.projects = [
      {
        id: 'p1',
        name: 'Boutique',
        organizationId: 'org-1',
        branch: 'main',
        productionBranch: 'main',
        installationId: '123',
        repoFullName: 'acme/shop',
        repoUrl: 'https://github.com/acme/shop',
        apps: monoApp('p1'),
      },
    ]
    const res = await pushRequest(pushPayload({ after: NULL_SHA }))
    expect(await res.json()).toEqual({ received: true, ignored: true })
    expect(state.enqueued).toHaveLength(0)
  })

  it('corrèle exactement (insensible à la casse) et filtre par installationId', async () => {
    state.projects = [
      {
        id: 'exact',
        name: 'Exact',
        organizationId: 'org-1',
        branch: 'main',
        productionBranch: 'main',
        installationId: '123',
        repoFullName: 'ACME/SHOP',
        repoUrl: 'https://github.com/acme/shop',
        apps: monoApp('exact'),
      },
      {
        id: 'homonyme',
        name: 'Homonyme',
        organizationId: 'org-2',
        branch: 'main',
        productionBranch: 'main',
        installationId: '999',
        repoFullName: 'acme/shop',
        repoUrl: 'https://github.com/acme/shop',
        apps: monoApp('homonyme'),
      },
      {
        id: 'autre',
        name: 'Autre',
        organizationId: 'org-3',
        branch: 'main',
        productionBranch: 'main',
        installationId: '123',
        repoFullName: 'acme/autre',
        repoUrl: 'https://github.com/acme/autre',
        apps: monoApp('autre'),
      },
    ]
    const res = await pushRequest(pushPayload())
    const body = (await res.json()) as { received: boolean; queued: number; skipped: number }
    expect(body.received).toBe(true)
    expect(state.enqueued).toHaveLength(1)
    expect((state.enqueued[0] as { project: { id: string } }).project.id).toBe('exact')
    expect(body.queued).toBe(1)
    expect(body.skipped).toBe(2)
  })

  it('replie sur l’URL exacte pour les projets historiques sans repoFullName', async () => {
    state.projects = [
      {
        id: 'legacy',
        name: 'Historique',
        organizationId: 'org-1',
        branch: 'main',
        productionBranch: 'main',
        installationId: null,
        repoFullName: null,
        repoUrl: 'https://github.com/acme/shop',
        apps: monoApp('legacy'),
      },
    ]
    const res = await pushRequest(pushPayload())
    expect((await res.json()) as { queued: number }).toMatchObject({ queued: 1 })
    expect(state.enqueued).toHaveLength(1)
  })

  it('enfile un déploiement sur push de la branche de production (repli sur branch)', async () => {
    state.projects = [
      {
        id: 'p1',
        name: 'Boutique',
        organizationId: 'org-1',
        branch: 'main',
        productionBranch: null,
        installationId: '123',
        repoFullName: 'acme/shop',
        repoUrl: 'https://github.com/acme/shop',
        apps: monoApp('p1'),
      },
    ]
    const res = await pushRequest(pushPayload())
    expect((await res.json()) as { queued: number }).toMatchObject({ queued: 1 })
    expect(state.enqueued).toHaveLength(1)
  })

  it('ignore un push sur une autre branche que la branche de production', async () => {
    state.projects = [
      {
        id: 'p1',
        name: 'Boutique',
        organizationId: 'org-1',
        branch: 'main',
        productionBranch: 'main',
        installationId: '123',
        repoFullName: 'acme/shop',
        repoUrl: 'https://github.com/acme/shop',
        apps: monoApp('p1'),
      },
    ]
    const res = await pushRequest(pushPayload({ ref: 'refs/heads/dev' }))
    expect(await res.json()).toEqual({ received: true, queued: 0, skipped: 0 })
    expect(state.enqueued).toHaveLength(0)
  })
})

describe('POST /api/webhooks/github — multi-applications', () => {
  const multiApps = [
    { id: 'app-front', name: 'vitrine', root: 'frontend', position: 0 },
    { id: 'app-back', name: 'api', root: 'backend', position: 1 },
  ]
  const multiProject = () => ({
    id: 'multi',
    name: 'Multi',
    organizationId: 'org-1',
    branch: 'main',
    productionBranch: 'main',
    installationId: '123',
    repoFullName: 'acme/shop',
    repoUrl: 'https://github.com/acme/shop',
    apps: multiApps,
  })

  it('ne redéploie que les applications dont le dossier est touché', async () => {
    state.projects = [multiProject()]
    const res = await pushRequest(
      pushPayload({ commits: [{ added: ['frontend/app/page.tsx'], modified: [], removed: [] }] }),
    )
    expect((await res.json()) as { queued: number }).toMatchObject({ queued: 1 })
    expect(state.enqueued).toHaveLength(1)
    const options = (state.enqueued[0] as { options: { apps?: Array<{ id: string }> } }).options
    expect(options.apps?.map((a) => a.id)).toEqual(['app-front'])
  })

  it('ne déploie rien quand aucun dossier d’application n’est touché', async () => {
    state.projects = [multiProject()]
    const res = await pushRequest(pushPayload({ commits: [{ added: ['docs/lisez-moi.md'], modified: [], removed: [] }] }))
    expect(await res.json()).toEqual({ received: true, queued: 0, skipped: 1 })
    expect(state.enqueued).toHaveLength(0)
  })

  it('redéploie toutes les applications quand la charge ne liste aucun chemin', async () => {
    state.projects = [multiProject()]
    const res = await pushRequest(pushPayload({ commits: [] }))
    expect((await res.json()) as { queued: number }).toMatchObject({ queued: 1 })
    expect(state.enqueued).toHaveLength(1)
    const options = (state.enqueued[0] as { options: { apps?: unknown } }).options
    expect(options.apps).toBeUndefined()
  })
})

describe('helpers de corrélation', () => {
  it('normalise owner/repo', () => {
    expect(normalizeRepoFullName('  ACME/Shop ')).toBe('acme/shop')
    expect(normalizeRepoFullName(null)).toBe('')
  })

  it('détecte les push supprimés', () => {
    expect(isDeletedPush({ deleted: true, after: SHA })).toBe(true)
    expect(isDeletedPush({ after: NULL_SHA })).toBe(true)
    expect(isDeletedPush({ after: '0'.repeat(40).toUpperCase() })).toBe(true)
    expect(isDeletedPush({ after: SHA })).toBe(false)
  })

  it('exige une correspondance exacte, pas un simple suffixe', () => {
    const installationId = '123'
    expect(
      matchesPushProject({ repoFullName: 'acme/shop', repoUrl: null, installationId: '123' }, 'acme/shop', installationId),
    ).toBe(true)
    // Suffixe trompeur sans repoFullName exact : refusé.
    expect(
      matchesPushProject({ repoFullName: 'evil/acme/shop', repoUrl: null, installationId: null }, 'acme/shop', null),
    ).toBe(false)
    // Installation différente : refusé.
    expect(
      matchesPushProject({ repoFullName: 'acme/shop', repoUrl: null, installationId: '999' }, 'acme/shop', installationId),
    ).toBe(false)
    // Installation inconnue côté projet : accepté (rétro-remplissage).
    expect(
      matchesPushProject({ repoFullName: 'acme/shop', repoUrl: null, installationId: null }, 'acme/shop', installationId),
    ).toBe(true)
  })
})
