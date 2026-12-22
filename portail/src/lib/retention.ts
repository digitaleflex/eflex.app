/**
 * Rétention des données éphémères et surveillance de la capacité (#353).
 *
 * Deux responsabilités, exécutées par le worker (passe immédiate puis toutes
 * les 6 h, verrou par processus, jamais bloquant pour les déploiements) :
 *
 * 1. **Purge** des seules tables éphémères :
 *    - `Event` (bus de temps réel) ;
 *    - `WebhookDelivery` (idempotence des livraisons GitHub) ;
 *    - `RateLimit` (compteurs Better Auth, expirés par inactivité) ;
 *    - `Session` et `Verification` (expirées, Better Auth).
 *
 *    Ne sont **jamais** purgés : `AuditLog` (journal en ajout seul),
 *    `Deployment`, `Project`, `Payment`, ni aucune donnée métier. Les noms des
 *    modèles supprimés sont volontairement centralisés dans ce module pour que
 *    la revue de rétention soit un seul fichier.
 *
 *    Variables d'environnement (en jours, valeurs par défaut entre parenthèses) :
 *    - `RETENTION_EVENT_DAYS` (1) : âge maximal des événements ;
 *    - `RETENTION_WEBHOOK_DELIVERY_DAYS` (30) : âge maximal des livraisons ;
 *    - `RETENTION_RATE_LIMIT_DAYS` (1) : inactivité avant purge d'un compteur ;
 *    - `RETENTION_SESSION_GRACE_DAYS` (0) : marge après expiration d'une session ;
 *    - `RETENTION_VERIFICATION_GRACE_DAYS` (0) : marge après expiration d'une vérification.
 *    Toute valeur illisible ou négative retombe sur le défaut, et les durées de
 *    purge des données vivantes ont un minimum de 1 jour.
 *
 * 2. **Capacité** : lecture du disque/inodes (`statfs`, chemin
 *    `CAPACITY_PATH`, défaut `/`), de la taille de la base PostgreSQL et du
 *    nombre d'`Event`, puis alerte des administrateurs via `notify()` quand un
 *    seuil de `infrastructure-health.ts` est dépassé. Les seuils sont
 *    documentés dans `readCapacityThresholds` (`CAPACITY_*`). Une mesure non
 *    exposée reste `null` et s'affiche « non exposé » dans l'administration :
 *    aucune valeur n'est inventée.
 *
 * La `dedupeKey` d'alerte est stable par métrique, niveau et journée : un seuil
 * durablement dépassé produit au plus un rappel par jour et par niveau, sans
 * doublon après redémarrage.
 */
import { statfs } from 'node:fs/promises'
import { prisma } from '@/lib/prisma'
import { notify } from '@/lib/notifications'
import { withDistributedLock } from '@/lib/distributed-lock'
import {
  evaluateCapacity,
  formatBytes,
  readCapacityThresholds,
  type CapacityEvaluation,
  type CapacityMetrics,
  type CapacityThresholds,
} from '@/lib/infrastructure-health'

/** Fréquence de la maintenance (6 h), comme la maintenance des abonnements. */
export const RETENTION_INTERVAL_MS = 6 * 60 * 60 * 1000

const DAY_MS = 86_400_000

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

export interface RetentionConfig {
  eventDays: number
  webhookDeliveryDays: number
  rateLimitDays: number
  sessionGraceDays: number
  verificationGraceDays: number
}

export const DEFAULT_RETENTION: RetentionConfig = {
  eventDays: 1,
  webhookDeliveryDays: 30,
  rateLimitDays: 1,
  sessionGraceDays: 0,
  verificationGraceDays: 0,
}

function retentionDays(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number.parseInt(env[name] ?? '', 10)
  if (!Number.isFinite(parsed) || parsed < 0) return fallback
  return Math.min(max, Math.max(min, parsed))
}

export function readRetentionConfig(
  env: Record<string, string | undefined> = process.env,
): RetentionConfig {
  return {
    eventDays: retentionDays(env, 'RETENTION_EVENT_DAYS', 1, 1, 365),
    webhookDeliveryDays: retentionDays(env, 'RETENTION_WEBHOOK_DELIVERY_DAYS', 30, 1, 3_650),
    rateLimitDays: retentionDays(env, 'RETENTION_RATE_LIMIT_DAYS', 1, 1, 365),
    sessionGraceDays: retentionDays(env, 'RETENTION_SESSION_GRACE_DAYS', 0, 0, 365),
    verificationGraceDays: retentionDays(env, 'RETENTION_VERIFICATION_GRACE_DAYS', 0, 0, 365),
  }
}

export interface RetentionCutoffs {
  eventsBefore: Date
  webhookDeliveriesBefore: Date
  rateLimitsBefore: Date
  /** Bornes comparées à `expiresAt` (session déjà expirée à cette date). */
  sessionsBefore: Date
  verificationsBefore: Date
}

/** Bornes de purge, calculées sans effet de bord (le temps vient de l'appelant). */
export function retentionCutoffs(
  now: Date,
  config: RetentionConfig = DEFAULT_RETENTION,
): RetentionCutoffs {
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS)
  return {
    eventsBefore: ago(config.eventDays),
    webhookDeliveriesBefore: ago(config.webhookDeliveryDays),
    rateLimitsBefore: ago(config.rateLimitDays),
    sessionsBefore: ago(config.sessionGraceDays),
    verificationsBefore: ago(config.verificationGraceDays),
  }
}

/* ------------------------------------------------------------------ */
/* Purge                                                               */
/* ------------------------------------------------------------------ */

export interface RetentionDeps {
  deleteEvents: (before: Date) => Promise<number>
  deleteWebhookDeliveries: (before: Date) => Promise<number>
  deleteRateLimits: (before: Date) => Promise<number>
  deleteSessions: (before: Date) => Promise<number>
  deleteVerifications: (before: Date) => Promise<number>
}

export interface RetentionResult {
  /** Vrai si une exécution était déjà en cours dans ce processus. */
  skipped: boolean
  events: number
  webhookDeliveries: number
  rateLimits: number
  sessions: number
  verifications: number
  total: number
}

// Verrou simple par processus : le worker peut lancer la passe au démarrage
// puis par intervalle sans superposer deux exécutions. Idempotent par nature
// (une suppression conditionnelle ne dépend que des dates).
let retentionRunning = false

/**
 * Exécute une passe de purge. Une erreur sur une catégorie n'empêche pas les
 * suivantes ; aucune donnée métier n'est accessible par `RetentionDeps`.
 */
export async function runRetention(
  deps: RetentionDeps,
  options: { now?: Date; config?: RetentionConfig } = {},
): Promise<RetentionResult> {
  const result: RetentionResult = {
    skipped: false,
    events: 0,
    webhookDeliveries: 0,
    rateLimits: 0,
    sessions: 0,
    verifications: 0,
    total: 0,
  }
  if (retentionRunning) return { ...result, skipped: true }
  retentionRunning = true

  const now = options.now ?? new Date()
  const cutoffs = retentionCutoffs(now, options.config ?? readRetentionConfig())

  try {
    const tasks: Array<[Exclude<keyof RetentionResult, 'skipped' | 'total'>, () => Promise<number>]> = [
      ['events', () => deps.deleteEvents(cutoffs.eventsBefore)],
      ['webhookDeliveries', () => deps.deleteWebhookDeliveries(cutoffs.webhookDeliveriesBefore)],
      ['rateLimits', () => deps.deleteRateLimits(cutoffs.rateLimitsBefore)],
      ['sessions', () => deps.deleteSessions(cutoffs.sessionsBefore)],
      ['verifications', () => deps.deleteVerifications(cutoffs.verificationsBefore)],
    ]

    for (const [key, run] of tasks) {
      try {
        result[key] += await run()
      } catch (error) {
        console.error(
          `[eflex/rétention] purge « ${key} » impossible :`,
          error instanceof Error ? error.message : String(error),
        )
      }
    }

    result.total =
      result.events +
      result.webhookDeliveries +
      result.rateLimits +
      result.sessions +
      result.verifications
    return result
  } finally {
    retentionRunning = false
  }
}

/** Dépendances réelles : les cinq tables éphémères, rien d'autre. */
export function createRetentionDeps(): RetentionDeps {
  return {
    deleteEvents: async (before) =>
      (await prisma.event.deleteMany({ where: { createdAt: { lt: before } } })).count,
    deleteWebhookDeliveries: async (before) =>
      (await prisma.webhookDelivery.deleteMany({ where: { createdAt: { lt: before } } })).count,
    deleteRateLimits: async (before) =>
      (
        await prisma.rateLimit.deleteMany({
          where: { lastRequest: { lt: BigInt(before.getTime()) } },
        })
      ).count,
    deleteSessions: async (before) =>
      (await prisma.session.deleteMany({ where: { expiresAt: { lt: before } } })).count,
    deleteVerifications: async (before) =>
      (await prisma.verification.deleteMany({ where: { expiresAt: { lt: before } } })).count,
  }
}

/* ------------------------------------------------------------------ */
/* Capacité                                                            */
/* ------------------------------------------------------------------ */

function usedPercent(used: number, total: number): number | null {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return null
  return Math.min(100, Math.max(0, Math.round((used / total) * 1_000) / 10))
}

export interface CapacitySources {
  /** Lecture `statfs` injectable pour les tests. */
  statfs?: typeof statfs
  databaseBytes?: () => Promise<number | null>
  eventCount?: () => Promise<number | null>
}

async function databaseBytes(): Promise<number | null> {
  try {
    const [row] = await prisma.$queryRaw<Array<{ size: bigint | number }>>`
      SELECT pg_database_size(current_database()) AS size
    `
    return row ? Number(row.size) : null
  } catch (error) {
    console.warn(
      '[eflex/capacité] taille de la base illisible :',
      error instanceof Error ? error.message : String(error),
    )
    return null
  }
}

async function eventCount(): Promise<number | null> {
  try {
    return await prisma.event.count()
  } catch (error) {
    console.warn(
      '[eflex/capacité] nombre d’événements illisible :',
      error instanceof Error ? error.message : String(error),
    )
    return null
  }
}

/**
 * Lit les mesures réelles. Chaque source échoue séparément : une mesure
 * indisponible vaut `null` (« non exposé ») plutôt qu'une valeur inventée.
 */
export async function collectCapacityMetrics(
  path: string = process.env.CAPACITY_PATH ?? '/',
  sources: CapacitySources = {},
): Promise<CapacityMetrics> {
  const read = sources.statfs ?? statfs
  let diskPercent: number | null = null
  let inodesPercent: number | null = null
  try {
    const stats = await read(path)
    diskPercent = usedPercent(Number(stats.blocks - stats.bavail), Number(stats.blocks))
    inodesPercent = usedPercent(Number(stats.files - stats.ffree), Number(stats.files))
  } catch (error) {
    console.warn(
      '[eflex/capacité] occupation du disque illisible :',
      error instanceof Error ? error.message : String(error),
    )
  }

  return {
    diskPercent,
    inodesPercent,
    databaseBytes: sources.databaseBytes ? await sources.databaseBytes() : await databaseBytes(),
    events: sources.eventCount ? await sources.eventCount() : await eventCount(),
  }
}

/**
 * Type de notification des alertes de capacité, déclaré dans
 * `NOTIFICATION_TYPES` pour être réglable dans les préférences.
 */
const CAPACITY_ALERT_TYPE = 'infrastructure.capacity'

/** Clé stable : une alerte par métrique, niveau et journée. */
export function capacityDedupeKey(
  metric: { key: string; level: string },
  now: Date,
): string {
  return `capacity:${metric.key}:${metric.level}:${now.toISOString().slice(0, 10)}`
}

export interface CapacityAlertDeps {
  listAdmins: () => Promise<string[]>
  notify: typeof notify
}

export function createCapacityAlertDeps(): CapacityAlertDeps {
  return {
    listAdmins: async () => {
      const admins = await prisma.user.findMany({
        where: { role: 'admin', banned: false },
        select: { id: true },
      })
      return admins.map((admin) => admin.id)
    },
    notify,
  }
}

function thresholdLabel(metric: CapacityEvaluation['disk']): string {
  const unit = metric.unit === 'percent' ? '%' : ''
  const format = (value: number) => (metric.unit === 'percent' ? `${value} ${unit}` : formatBytes(value))
  return `alerte ${format(metric.warning)}, critique ${format(metric.danger)}`
}

/**
 * Notifie les administrateurs quand un seuil est dépassé. Jamais bloquant,
 * jamais de doublon grâce à `dedupeKey`. Renvoie le nombre de notifications
 * réellement créées.
 */
export async function runCapacityAlert(
  evaluation: CapacityEvaluation,
  deps: CapacityAlertDeps = createCapacityAlertDeps(),
  now: Date = new Date(),
): Promise<number> {
  if (evaluation.exceeded.length === 0) return 0
  try {
    const admins = await deps.listAdmins()
    if (admins.length === 0) return 0

    let sent = 0
    for (const metric of evaluation.exceeded) {
      const value = metric.value === null
        ? 'non exposé'
        : metric.unit === 'percent'
          ? `${metric.value} %`
          : formatBytes(metric.value)
      const notified = await deps.notify({
        userIds: admins,
        type: CAPACITY_ALERT_TYPE,
        title: `Capacité ${metric.label.toLowerCase()} : ${metric.level === 'danger' ? 'seuil critique' : 'seuil d’alerte'} atteint`,
        body:
          `${metric.label} : ${value} (${thresholdLabel(metric)}). ` +
          'Consultez /admin/infrastructure pour le détail et le nettoyage éventuel (images Docker, sauvegardes, rétention).',
        href: '/admin/infrastructure',
        dedupeKey: capacityDedupeKey(metric, now),
      })
      sent += notified.length
    }
    return sent
  } catch (error) {
    console.error(
      '[eflex/capacité] alerte impossible :',
      error instanceof Error ? error.message : String(error),
    )
    return 0
  }
}

/** Évalue la capacité courante avec les seuils de l'environnement. */
export async function checkCapacity(
  thresholds: CapacityThresholds = readCapacityThresholds(),
): Promise<CapacityEvaluation> {
  return evaluateCapacity(await collectCapacityMetrics(), thresholds)
}

/* ------------------------------------------------------------------ */
/* Ordonnancement dans le worker                                       */
/* ------------------------------------------------------------------ */

let maintenanceTimer: ReturnType<typeof setInterval> | null = null

async function runScheduledRetention(): Promise<void> {
  try {
    const result = await runRetention(createRetentionDeps())
    if (!result.skipped && result.total > 0) {
      console.info(
        `[eflex/rétention] purge : ${result.events} événement(s), ${result.webhookDeliveries} livraison(s), ` +
          `${result.rateLimits} compteur(s) de débit, ${result.sessions} session(s), ${result.verifications} vérification(s).`,
      )
    }
  } catch (error) {
    console.error(
      '[eflex/rétention] purge automatique impossible :',
      error instanceof Error ? error.message : String(error),
    )
  }
}

async function runScheduledCapacity(): Promise<void> {
  try {
    await runCapacityAlert(await checkCapacity())
  } catch (error) {
    console.error(
      '[eflex/capacité] contrôle automatique impossible :',
      error instanceof Error ? error.message : String(error),
    )
  }
}

async function runScheduledMaintenance(): Promise<void> {
  // Verrou distribué (Redis) : une seule instance exécute la passe quand plusieurs
  // processus tournent. Sans Redis, exécution locale (mono-instance).
  await withDistributedLock('retention-maintenance', RETENTION_INTERVAL_MS - 60_000, async () => {
    await runScheduledRetention()
    await runScheduledCapacity()
  })
}

/**
 * Démarre la maintenance dans le processus du worker : une passe immédiate
 * (rattrapage après redémarrage) puis toutes les 6 heures. `unref()` évite de
 * retenir le processus ; un seul minuteur par processus, même après HMR.
 */
export function startRetentionMaintenance(): void {
  if (maintenanceTimer) return
  maintenanceTimer = setInterval(() => {
    void runScheduledMaintenance()
  }, RETENTION_INTERVAL_MS)
  maintenanceTimer.unref()
  void runScheduledMaintenance()
}
