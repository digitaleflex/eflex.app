import { prisma } from '@/lib/prisma'
import { attentionItems, dailySeries, finishedCount, successRate, summarize, type ProjectLite } from '@/lib/dashboard-metrics'
import { getPrimaryApp } from '@/lib/project-apps'
import { commitFirstLine } from '@/lib/github-push-filter'
import { statusInfo } from '@/lib/project-status'

const DAYS = 14

export type DashboardProjectApp = {
  framework: string | null
  domain: string | null
  name?: string | null
  position?: number
}

export type DashboardProject = {
  id: string
  name: string
  /** Dérivé de l'app principale (repli miroir projet en compatibilité). */
  framework: string | null
  runtime: string | null
  repoUrl: string
  branch: string
  /** Dérivé de l'app principale (repli miroir projet en compatibilité). */
  domain: string | null
  tlsValid: boolean | null
  tlsExpiresAt: string | null
  updatedAt: string
  lastStatus: string | null
  lastCommit: string | null
  /** Première ligne du message du dernier commit connu (webhook push, #331). */
  lastCommitMessage: string | null
  lastAt: string | null
  /** Statuts des derniers déploiements, du plus ancien au plus récent (pour la frise). */
  history: string[]
  /** Nombre d'applications du projet (1 en mono-app). */
  appCount: number
  /** Applications : source de vérité pour la recherche/affichage multi-app. */
  apps: DashboardProjectApp[]
}

export type DashboardActivity =
  | {
      kind: 'deployment'
      id: string
      status: string
      commitSha: string
      createdAt: string
      projectId: string
      projectName: string
      framework: string | null
    }
  | {
      kind: 'domain_verified'
      id: string
      createdAt: string
      projectId: string
      projectName: string
      hostname: string
    }
  | {
      kind: 'member_added'
      id: string
      createdAt: string
      memberName: string
    }

export type OrgRecentEvent = Extract<DashboardActivity, { kind: 'domain_verified' | 'member_added' }>

export type DashboardPreview = {
  id: string
  prNumber: number
  prTitle: string | null
  prUrl: string | null
  headRef: string
  status: string
  previewUrl: string | null
  updatedAt: string
  projectId: string
  projectName: string
}

/**
 * Événements fiables récents de l'organisation hors déploiements (domaines vérifiés, membres ajoutés),
 * dédupliqués par identifiant source et triés du plus récent au plus ancien.
 */
export async function loadRecentOrgEvents(organizationId: string, take = 15): Promise<OrgRecentEvent[]> {
  const [domainVerifications, memberEvents] = await Promise.all([
    prisma.auditLog.findMany({
      where: { organizationId, action: 'project.domain.verify' },
      orderBy: { createdAt: 'desc' },
      take,
      select: { id: true, createdAt: true, details: true },
    }),
    prisma.member.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take,
      select: { id: true, createdAt: true, user: { select: { name: true } } },
    }),
  ])

  const projectIds = Array.from(
    new Set(
      domainVerifications
        .map((entry) => (entry.details as { projectId?: unknown } | null)?.projectId)
        .filter((id): id is string => typeof id === 'string'),
    ),
  )
  const projects = projectIds.length
    ? await prisma.project.findMany({
        where: { organizationId, id: { in: projectIds } },
        select: { id: true, name: true },
      })
    : []
  const projectNameById = new Map(projects.map((p) => [p.id, p.name]))

  const domainActivity: OrgRecentEvent[] = domainVerifications.flatMap((entry) => {
    const details = entry.details as { projectId?: unknown; hostname?: unknown } | null
    const projectId = typeof details?.projectId === 'string' ? details.projectId : null
    const hostname = typeof details?.hostname === 'string' ? details.hostname : null
    const projectName = projectId ? projectNameById.get(projectId) : null
    if (!projectId || !hostname || !projectName) return []
    return [
      {
        kind: 'domain_verified' as const,
        id: `domain-verify:${entry.id}`,
        createdAt: entry.createdAt.toISOString(),
        projectId,
        projectName,
        hostname,
      },
    ]
  })

  const memberActivity: OrgRecentEvent[] = memberEvents.map((m) => ({
    kind: 'member_added',
    id: `member-added:${m.id}`,
    createdAt: m.createdAt.toISOString(),
    memberName: m.user.name,
  }))

  return [...domainActivity, ...memberActivity]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, take)
}

/**
 * Tout ce qu'il faut pour la page d'accueil, calculé côté serveur pour l'organisation donnée
 * (jamais pour un autre locataire) et sérialisé en types simples (dates en ISO).
 */
export async function loadDashboard(organizationId: string, now = new Date(), options?: { quota?: { used: number; limit: number } | null }) {
  const since = new Date(now.getTime() - DAYS * 86_400_000)
  const [projects, recent, deployments, domainVerifications, memberEvents, previews] = await Promise.all([
    prisma.project.findMany({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        framework: true,
        runtime: true,
        repoUrl: true,
        branch: true,
        domain: true,
        updatedAt: true,
        tlsValid: true,
        tlsExpiresAt: true,
        deployments: { orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, status: true, commitSha: true, commitMessage: true, createdAt: true, app: { select: { id: true, name: true } } } },
        apps: {
          orderBy: [{ position: 'asc' }, { name: 'asc' }],
          select: { id: true, name: true, position: true, framework: true, runtime: true, domain: true, tlsValid: true, tlsExpiresAt: true },
        },
        _count: { select: { apps: true } },
      },
    }),
    prisma.deployment.findMany({
      where: { project: { organizationId }, createdAt: { gte: since } },
      select: { status: true, createdAt: true },
      take: 5_000,
    }),
    prisma.deployment.findMany({
      where: { project: { organizationId } },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: {
        id: true,
        status: true,
        commitSha: true,
        createdAt: true,
        project: {
          select: {
            id: true,
            name: true,
            framework: true,
            apps: {
              orderBy: [{ position: 'asc' }, { name: 'asc' }],
              take: 1,
              select: { framework: true },
            },
          },
        },
      },
    }),
    prisma.auditLog.findMany({
      where: { organizationId, action: 'project.domain.verify' },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: { id: true, createdAt: true, details: true, targetId: true },
    }),
    prisma.member.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: { id: true, createdAt: true, user: { select: { name: true } } },
    }),
    prisma.projectPreview.findMany({
      where: { project: { organizationId }, status: { in: ['active', 'updating'] } },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: {
        id: true,
        prNumber: true,
        prTitle: true,
        prUrl: true,
        headRef: true,
        status: true,
        previewUrl: true,
        updatedAt: true,
        project: { select: { id: true, name: true } },
      },
    }),
  ])

  // Journaux : lus uniquement pour le dernier déploiement des projets dont il est en échec. Avant, les
  // 8 derniers déploiements de chaque projet les emportaient (jusqu'à 4 000 caractères chacun).
  const failedIds = projects
    .map((p) => p.deployments[0])
    .filter((d): d is NonNullable<typeof d> => Boolean(d) && statusInfo(d?.status).tone === 'danger')
    .map((d) => d.id)
  const failedLogs = new Map<string, string | null>()
  if (failedIds.length > 0) {
    const rows = await prisma.deployment.findMany({
      where: { id: { in: failedIds } },
      select: { id: true, logsSummary: true },
    })
    for (const row of rows) failedLogs.set(row.id, row.logsSummary)
  }

  // Version en ligne des projets en échec : une seule requête groupée (jamais
  // devinée depuis la fenêtre de 8 déploiements, qui peut être trop courte).
  const failedProjectIds = [...new Set(projects.filter((p) => {
    const last = p.deployments[0]
    return last && statusInfo(last.status).tone === 'danger'
  }).map((p) => p.id))]
  const liveByProject = new Set<string>()
  if (failedProjectIds.length > 0) {
    const liveRows = await prisma.deployment.findMany({
      where: { projectId: { in: failedProjectIds }, status: 'live' },
      select: { projectId: true },
    })
    for (const row of liveRows) liveByProject.add(row.projectId)
  }

  const derived = projects.map((p) => {
    const primary = getPrimaryApp(p.apps)
    return {
      ...p,
      _framework: primary?.framework ?? p.framework,
      _runtime: primary?.runtime ?? p.runtime,
      _domain: primary?.domain ?? p.domain,
      _tlsValid: (primary?.tlsValid ?? p.tlsValid) ?? null,
      _tlsExpiresAt: primary?.tlsExpiresAt ?? p.tlsExpiresAt ?? null,
    }
  })

  const lite: ProjectLite[] = derived.map((p) => ({
    id: p.id,
    name: p.name,
    framework: p._framework,
    domain: p._domain,
    tlsExpiresAt: p._tlsExpiresAt,
    // Le journal ne sert qu'au diagnostic du DERNIER déploiement, et seulement s'il a échoué.
    deployments: p.deployments.map((d, index) => ({
      id: d.id,
      status: d.status,
      createdAt: d.createdAt,
      commitSha: d.commitSha,
      logsSummary: index === 0 ? failedLogs.get(d.id) ?? null : null,
      app: d.app ?? null,
    })),
    apps: p.apps.map((app) => ({ framework: app.framework, domain: app.domain, position: app.position, name: app.name })),
  }))
  const cards: DashboardProject[] = derived.map((p) => {
    const last = p.deployments[0]
    return {
      id: p.id,
      name: p.name,
      framework: p._framework,
      runtime: p._runtime,
      repoUrl: p.repoUrl,
      branch: p.branch,
      domain: p._domain,
      tlsValid: p._tlsValid,
      tlsExpiresAt: p._tlsExpiresAt ? p._tlsExpiresAt.toISOString() : null,
      updatedAt: p.updatedAt.toISOString(),
      lastStatus: last?.status ?? null,
      lastCommit: last && last.commitSha !== 'pending' ? last.commitSha.slice(0, 7) : null,
      lastCommitMessage: commitFirstLine(p.deployments.find((d) => d.commitMessage)?.commitMessage ?? '') || null,
      lastAt: last?.createdAt.toISOString() ?? null,
      history: [...p.deployments].reverse().map((d) => d.status),
      appCount: p._count.apps,
      apps: p.apps.map((app) => ({ framework: app.framework, domain: app.domain, name: app.name, position: app.position })),
    }
  })

  const deploymentActivity: DashboardActivity[] = deployments.map((d) => ({
    kind: 'deployment',
    id: d.id,
    status: d.status,
    commitSha: d.commitSha === 'pending' ? '' : d.commitSha.slice(0, 7),
    createdAt: d.createdAt.toISOString(),
    projectId: d.project.id,
    projectName: d.project.name,
    framework: d.project.apps[0]?.framework ?? d.project.framework,
  }))

  const projectNameById = new Map(projects.map((p) => [p.id, p.name]))
  const domainActivity: DashboardActivity[] = domainVerifications.flatMap((entry) => {
    const details = entry.details as { projectId?: unknown; hostname?: unknown } | null
    const projectId = typeof details?.projectId === 'string' ? details.projectId : null
    const hostname = typeof details?.hostname === 'string' ? details.hostname : null
    const projectName = projectId ? projectNameById.get(projectId) : null
    if (!projectId || !hostname || !projectName) return []
    return [
      {
        kind: 'domain_verified' as const,
        id: `domain-verify:${entry.id}`,
        createdAt: entry.createdAt.toISOString(),
        projectId,
        projectName,
        hostname,
      },
    ]
  })

  const memberActivity: DashboardActivity[] = memberEvents.map((m) => ({
    kind: 'member_added',
    id: `member-added:${m.id}`,
    createdAt: m.createdAt.toISOString(),
    memberName: m.user.name,
  }))

  const activity = [...deploymentActivity, ...domainActivity, ...memberActivity]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12)

  return {
    projects: cards,
    summary: summarize(lite, { now, quota: options?.quota }),
    attention: attentionItems(lite, { now, quota: options?.quota, hasLiveProduction: (projectId) => liveByProject.has(projectId) }).map((a) => ({
      ...a,
      at: a.at.toISOString(),
      ...(a.kind === 'certificate' ? { expiresAt: a.expiresAt.toISOString() } : {}),
    })),
    series: dailySeries(recent, DAYS, now),
    deploymentsInWindow: recent.length,
    successRate: successRate(recent),
    finishedInWindow: finishedCount(recent),
    activity,
    previews: previews.map((preview) => ({
      id: preview.id,
      prNumber: preview.prNumber,
      prTitle: preview.prTitle,
      prUrl: preview.prUrl,
      headRef: preview.headRef,
      status: preview.status,
      previewUrl: preview.previewUrl,
      updatedAt: preview.updatedAt.toISOString(),
      projectId: preview.project.id,
      projectName: preview.project.name,
    })),
    windowDays: DAYS,
  }
}
export type DashboardData = Awaited<ReturnType<typeof loadDashboard>>
