import { prisma } from '@/lib/prisma'
import { notify } from '@/lib/notifications'
import { effectivePlan } from '@/lib/billing'

export type BuildQuotaStatus = {
  used: number
  limit: number
  percent: number
  blocked: boolean
}

function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

export function buildQuotaPercent(used: number, limit: number): number {
  if (!Number.isFinite(limit) || limit <= 0) return 0
  return Math.round((used / limit) * 100)
}

/** Compte les déploiements du mois courant pour l'organisation. */
export async function countMonthlyBuilds(organizationId: string, now = new Date()): Promise<number> {
  return prisma.deployment.count({
    where: { project: { organizationId }, createdAt: { gte: monthStart(now) } },
  })
}

export async function getBuildQuotaStatus(organizationId: string, now = new Date()): Promise<BuildQuotaStatus> {
  const plan = await effectivePlan(organizationId)
  const limit = plan.maxBuildsPerMonth
  const used = await countMonthlyBuilds(organizationId, now)
  const percent = buildQuotaPercent(used, limit)
  return { used, limit, percent, blocked: Number.isFinite(limit) && used >= limit }
}

/**
 * Quota mensuel de builds/déploiements par organisation (issue #346).
 * - >= 80 % : notification (dédupliquée par mois)
 * - >= 100 % : blocage explicite (jamais de coupure silencieuse d'une app en ligne)
 */
export async function assertBuildQuota(
  organizationId: string,
  now = new Date(),
): Promise<
  | { ok: true; status: BuildQuotaStatus }
  | { ok: false; status: BuildQuotaStatus; error: string; code: 'build_quota_exceeded'; statusCode: 429 }
> {
  const status = await getBuildQuotaStatus(organizationId, now)
  const month = monthStart(now).toISOString().slice(0, 7)

  if (Number.isFinite(status.limit) && status.limit > 0 && status.percent >= 80) {
    const admins = await prisma.member.findMany({
      where: { organizationId, role: { in: ['owner', 'admin', 'billing'] } },
      select: { userId: true },
    })
    void notify({
      userIds: admins.map((m) => m.userId),
      type: 'quota.builds_warning',
      title: status.blocked ? 'Quota de déploiements atteint' : 'Quota de déploiements bientôt atteint',
      body: status.blocked
        ? `${status.used}/${status.limit} déploiements ce mois. Les nouveaux déploiements sont bloqués jusqu'au mois prochain ou changement d'offre.`
        : `${status.used}/${status.limit} déploiements ce mois (${status.percent} %). Les nouveaux déploiements seront bloqués au-delà du quota.`,
      href: '/dashboard/organization',
      organizationId,
      dedupeKey: `build-quota:${organizationId}:${month}:${status.blocked ? 'blocked' : '80'}`,
    }).catch(() => {})
  }

  if (status.blocked) {
    return {
      ok: false,
      status,
      code: 'build_quota_exceeded',
      statusCode: 429,
      error: `Quota mensuel de déploiements atteint (${status.used}/${status.limit}). Les applications en ligne restent actives. Attendez le mois prochain ou changez d’offre.`,
    }
  }

  return { ok: true, status }
}
