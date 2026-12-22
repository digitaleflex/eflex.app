/**
 * Rétention des journaux de build/déploiement (issue #348).
 *
 * Les journaux de build sont stockés dans `Deployment.logsSummary` (masqués
 * avant écriture). On les conserve 30 jours pour diagnostic, puis on les purge
 * pour limiter le volume en base. La suppression ne touche jamais l'enregistrement
 * du déploiement lui-même, seulement son contenu de journal.
 */
import { prisma } from '@/lib/prisma'
import { withDistributedLock } from '@/lib/distributed-lock'

/** Durée de conservation des journaux de build (30 jours). */
export const BUILD_LOG_RETENTION_DAYS = 30
export const BUILD_LOG_RETENTION_MS = BUILD_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000
export const BUILD_LOG_RETENTION_INTERVAL_MS = 6 * 60 * 60 * 1000

const RETENTION_MARKER = '[journaux expirés — rétention 30 jours]'

export interface BuildLogPurgeResult {
  cutoff: Date
  cleared: number
}

export function buildLogRetentionCutoff(now = new Date()): Date {
  return new Date(now.getTime() - BUILD_LOG_RETENTION_MS)
}

/** Purge les journaux de build plus anciens que la rétention. Idempotent. */
export async function purgeExpiredBuildLogs(now = new Date()): Promise<BuildLogPurgeResult> {
  const cutoff = buildLogRetentionCutoff(now)
  const result = await prisma.deployment.updateMany({
    where: {
      createdAt: { lt: cutoff },
      logsSummary: { not: null },
      NOT: { logsSummary: RETENTION_MARKER },
    },
    data: { logsSummary: RETENTION_MARKER },
  })
  return { cutoff, cleared: result.count }
}

let started = false
let running: Promise<BuildLogPurgeResult | null> | null = null

/** Démarre la purge périodique (une fois par processus). */
export function startBuildLogRetentionMaintenance(): void {
  if (started) return
  started = true

  const tick = async () => {
    if (running) return running
    running = withDistributedLock('build-log-retention', BUILD_LOG_RETENTION_INTERVAL_MS - 60_000, async () => {
      const result = await purgeExpiredBuildLogs()
      if (result.cleared > 0) {
        console.info(`[logs-retention] ${result.cleared} journal(aux) de build purgé(s) (avant ${result.cutoff.toISOString()}).`)
      }
      return result
    })
      .catch((error) => {
        console.error('[logs-retention] purge échouée :', error)
        return null
      })
      .finally(() => {
        running = null
      })
    return running
  }

  void tick()
  const timer = setInterval(() => void tick(), BUILD_LOG_RETENTION_INTERVAL_MS)
  timer.unref?.()
}
