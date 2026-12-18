import { describe, expect, it } from 'vitest'

import { BUILD_LOG_RETENTION_DAYS, buildLogRetentionCutoff } from './deployment-log-retention'

describe('rétention des journaux de build (#348)', () => {
  it('calcule un seuil de 30 jours', () => {
    expect(BUILD_LOG_RETENTION_DAYS).toBe(30)
    const now = new Date('2026-12-18T12:00:00Z')
    expect(buildLogRetentionCutoff(now).toISOString()).toBe('2026-11-18T12:00:00.000Z')
  })
})
