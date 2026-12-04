import { beforeEach, describe, expect, it, vi } from 'vitest'

// Concurrence du quota : `assertProjectQuota` seul est une lecture non
// protégée (TOCTOU) ; `withQuotaLock` sérialise la section
// « revérification + écriture » comme le fait POST /api/projects.
const store = vi.hoisted(() => ({
  apps: 0,
  locked: false,
  waiters: [] as Array<() => void>,
}))

vi.mock('@/lib/queue', () => ({
  acquireDeploymentLocks: async () => {
    while (store.locked) {
      await new Promise<void>((resolve) => {
        store.waiters.push(resolve)
      })
    }
    store.locked = true
    let released = false
    return {
      acquired: true,
      release: async () => {
        if (released) return
        released = true
        store.locked = false
        const next = store.waiters.shift()
        next?.()
      },
    }
  },
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    organization: {
      findUnique: async () => ({ suspendedAt: null, suspensionReason: null }),
    },
    subscription: {
      findUnique: async () => ({
        status: 'active',
        plan: 'free',
        pendingPlan: null,
        currentPeriodEnd: null,
        graceUntil: null,
        creditFcfa: 0,
        manualOverride: false,
        // Quota de test : 2 applications via dérogation (plafond du plan remplacé).
        projectLimitOverride: 2,
        memberLimitOverride: null,
        quotaOverrideUntil: null,
      }),
    },
    projectApp: {
      count: async () => store.apps,
    },
    project: {
      count: async () => 0,
    },
  },
}))

import { QuotaExceededError, assertProjectQuota, quotaLockKey, withQuotaLock } from './billing'

beforeEach(() => {
  store.apps = 0
  store.locked = false
  store.waiters.length = 0
})

describe('quota sous verrou (TOCTOU)', () => {
  it('sérialise les créations concurrentes : seules 2 aboutissent pour un quota de 2', async () => {
    const attempt = async (): Promise<'created' | 'refused'> =>
      withQuotaLock('org-1', async () => {
        const check = await assertProjectQuota('org-1', 1)
        if ('error' in check) throw new QuotaExceededError(check)
        store.apps += 1
        return 'created' as const
      }).catch((error: unknown) => {
        expect(error).toBeInstanceOf(QuotaExceededError)
        return 'refused' as const
      })

    const results = await Promise.all([attempt(), attempt(), attempt(), attempt(), attempt()])
    expect(results.filter((r) => r === 'created')).toHaveLength(2)
    expect(results.filter((r) => r === 'refused')).toHaveLength(3)
    expect(store.apps).toBe(2)
  })

  it('libère le verrou même quand la section critique échoue', async () => {
    await expect(
      withQuotaLock('org-1', async () => {
        throw new Error('écriture impossible')
      }),
    ).rejects.toThrow('écriture impossible')
    // Le verrou est libre : une sonde passe immédiatement.
    await expect(withQuotaLock('org-1', async () => 'sonde')).resolves.toBe('sonde')
  })

  it('expose une clé de verrou stable par organisation', () => {
    expect(quotaLockKey('org-1')).toBe('eflex:quota-lock:org:org-1')
    expect(quotaLockKey('org-1')).not.toBe(quotaLockKey('org-2'))
  })
})
