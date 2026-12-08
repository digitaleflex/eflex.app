import { prisma } from '@/lib/prisma'
import { projectMigrationState, type ProjectMigrationState } from '@/lib/migration-tracking'

/**
 * Suivi de migration par projet (MIG-4, #335), calculé côté serveur pour
 * l'organisation active. Deux requêtes groupées : les projets (avec domaines,
 * moniteurs et compteurs) puis les premiers déploiements `live`.
 */
export async function loadMigrationTracking(organizationId: string): Promise<ProjectMigrationState[]> {
  const projects = await prisma.project.findMany({
    where: { organizationId },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      repoUrl: true,
      _count: { select: { envVars: true } },
      domains: {
        select: { hostname: true, verifiedAt: true, tlsValid: true, tlsCheckedAt: true },
      },
      siteMonitors: {
        select: { enabled: true, lastStatus: true, lastCheckedAt: true },
      },
    },
  })
  if (projects.length === 0) return []

  const liveRows = await prisma.deployment.findMany({
    where: { projectId: { in: projects.map((project) => project.id) }, status: 'live' },
    select: { projectId: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })
  const firstLiveByProject = new Map<string, Date>()
  for (const row of liveRows) {
    if (!firstLiveByProject.has(row.projectId)) firstLiveByProject.set(row.projectId, row.createdAt)
  }

  return projects.map((project) =>
    projectMigrationState({
      projectId: project.id,
      name: project.name,
      repoUrl: project.repoUrl,
      envVarCount: project._count.envVars,
      firstLiveAt: firstLiveByProject.get(project.id) ?? null,
      domains: project.domains,
      monitors: project.siteMonitors,
    }),
  )
}
