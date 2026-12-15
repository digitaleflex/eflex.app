import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_RETENTION,
  capacityDedupeKey,
  readRetentionConfig,
  retentionCutoffs,
  runRetention,
  type RetentionDeps,
} from '@/lib/retention'

const DAY = 86_400_000
const NOW = new Date('2026-12-11T12:00:00.000Z')

function fakeDeps(overrides: Partial<RetentionDeps> = {}): RetentionDeps {
  return {
    deleteEvents: async () => 0,
    deleteWebhookDeliveries: async () => 0,
    deleteRateLimits: async () => 0,
    deleteSessions: async () => 0,
    deleteVerifications: async () => 0,
    ...overrides,
  }
}

describe('configuration de rétention', () => {
  it('applique les valeurs par défaut', () => {
    expect(readRetentionConfig({})).toEqual(DEFAULT_RETENTION)
  })

  it('lit les variables, ignore l’invalide et borne les durées', () => {
    const config = readRetentionConfig({
      RETENTION_EVENT_DAYS: '7',
      RETENTION_WEBHOOK_DELIVERY_DAYS: '-3',
      RETENTION_RATE_LIMIT_DAYS: 'abc',
      RETENTION_SESSION_GRACE_DAYS: '2',
      RETENTION_VERIFICATION_GRACE_DAYS: '99999',
    })
    expect(config.eventDays).toBe(7)
    // Une durée négative retombe sur le défaut, elle ne purge pas tout.
    expect(config.webhookDeliveryDays).toBe(DEFAULT_RETENTION.webhookDeliveryDays)
    expect(config.rateLimitDays).toBe(DEFAULT_RETENTION.rateLimitDays)
    expect(config.sessionGraceDays).toBe(2)
    expect(config.verificationGraceDays).toBe(365)
  })

  it('ne laisse jamais une durée de purge descendre sous un jour', () => {
    expect(readRetentionConfig({ RETENTION_EVENT_DAYS: '0' }).eventDays).toBe(1)
    expect(readRetentionConfig({ RETENTION_RATE_LIMIT_DAYS: '0' }).rateLimitDays).toBe(1)
  })
})

describe('bornes de purge', () => {
  it('calcule chaque coupure à partir de maintenant', () => {
    const cutoffs = retentionCutoffs(NOW, {
      eventDays: 1,
      webhookDeliveryDays: 30,
      rateLimitDays: 2,
      sessionGraceDays: 0,
      verificationGraceDays: 3,
    })
    expect(cutoffs.eventsBefore.getTime()).toBe(NOW.getTime() - DAY)
    expect(cutoffs.webhookDeliveriesBefore.getTime()).toBe(NOW.getTime() - 30 * DAY)
    expect(cutoffs.rateLimitsBefore.getTime()).toBe(NOW.getTime() - 2 * DAY)
    expect(cutoffs.sessionsBefore.getTime()).toBe(NOW.getTime())
    expect(cutoffs.verificationsBefore.getTime()).toBe(NOW.getTime() - 3 * DAY)
  })
})

describe('runRetention', () => {
  it('purge chaque catégorie et additionne les totaux', async () => {
    const seen: Date[] = []
    const result = await runRetention(
      fakeDeps({
        deleteEvents: async (before) => {
          seen.push(before)
          return 4
        },
        deleteWebhookDeliveries: async () => 2,
        deleteRateLimits: async () => 3,
        deleteSessions: async () => 1,
        deleteVerifications: async () => 5,
      }),
      { now: NOW, config: DEFAULT_RETENTION },
    )

    expect(result).toMatchObject({
      skipped: false,
      events: 4,
      webhookDeliveries: 2,
      rateLimits: 3,
      sessions: 1,
      verifications: 5,
      total: 15,
    })
    expect(seen[0]?.getTime()).toBe(NOW.getTime() - DAY)
  })

  it('continue après l’échec d’une catégorie', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const result = await runRetention(
      fakeDeps({
        deleteEvents: async () => {
          throw new Error('boom')
        },
        deleteSessions: async () => 2,
      }),
      { now: NOW, config: DEFAULT_RETENTION },
    )

    expect(result.events).toBe(0)
    expect(result.sessions).toBe(2)
    expect(result.total).toBe(2)
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('ignore une exécution concurrente dans le même processus', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })

    const first = runRetention(
      fakeDeps({
        deleteEvents: async () => {
          await gate
          return 1
        },
      }),
      { now: NOW, config: DEFAULT_RETENTION },
    )
    const second = await runRetention(fakeDeps(), { now: NOW, config: DEFAULT_RETENTION })
    expect(second.skipped).toBe(true)

    release()
    await first
  })
})

describe('clé d’alerte de capacité', () => {
  it('est stable par métrique, niveau et journée', () => {
    expect(capacityDedupeKey({ key: 'disk', level: 'danger' }, NOW)).toBe('capacity:disk:danger:2026-12-11')
    expect(capacityDedupeKey({ key: 'disk', level: 'danger' }, new Date(NOW.getTime() + 3_600_000))).toBe(
      'capacity:disk:danger:2026-12-11',
    )
    expect(capacityDedupeKey({ key: 'disk', level: 'warning' }, NOW)).not.toBe(
      capacityDedupeKey({ key: 'disk', level: 'danger' }, NOW),
    )
  })
})
