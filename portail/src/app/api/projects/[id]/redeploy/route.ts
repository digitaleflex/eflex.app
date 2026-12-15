import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { enqueueProjectDeployment } from '@/lib/project-deployments'
import { multiAppEnabled } from '@/lib/multi-app'
import { check, checkOrg, rateLimitedResponse } from '@/lib/rate-limit'
import { getPrimaryApp } from '@/lib/project-primary'
import { blockingIssues, preflightChecks } from '@/lib/deploy-preflight'
import { persistentVolumesEnabled } from '@/lib/deploy-plan'
import { prisma } from '@/lib/prisma'
import { assertProjectManager, requireOrg, requireProject, tenantNotFound } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Relance un déploiement : une ligne `Deployment` par application (même
 * `groupId`) ou une seule avec `?appId=`.
 *
 * Drapeau `EFLEX_MULTI_APP` désactivé : déploiement de portée projet, comme
 * avant le lot C (le worker lit alors les colonnes `Project.*`).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
  }

  const userLimit = await check(`redeploy:${session.user.id}`, 10, 60_000, { action: 'redeploy', scope: 'user' })
  if (!userLimit.allowed) {
    return rateLimitedResponse(userLimit, 'Trop de redéploiements en peu de temps. Patientez une minute.')
  }

  const { id } = await params
  const url = new URL(request.url)
  const appId = url.searchParams.get('appId')
  // Le projet doit appartenir à l'organisation active, et le rôle doit permettre de déployer.
  const org = await requireOrg(session)
  if (!org) return tenantNotFound('Projet introuvable')
  const denied = assertProjectManager(org)
  if (denied) {
    return NextResponse.json({ error: 'Votre rôle dans cette organisation ne permet pas de relancer un déploiement.' }, { status: 403 })
  }
  const orgLimit = await checkOrg(org.organizationId, 'redeploy', 30, 60_000)
  if (!orgLimit.allowed) {
    return rateLimitedResponse(orgLimit, 'Trop de redéploiements pour cette organisation en peu de temps. Patientez une minute.')
  }
  const projectResult = await requireProject(org, id, {
    id: true,
    name: true,
    organizationId: true,
    repoUrl: true,
    branch: true,
    framework: true,
    plan: true,
    apps: {
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, position: true, coolifyAppId: true },
    },
  })
  if ('response' in projectResult) return projectResult.response
  const project = projectResult.project

  // Pré-vérifications (#164) : on s'arrête avant la file si le déploiement échouerait à coup sûr.
  const envKeys = (await prisma.envVar.findMany({ where: { projectId: project.id }, select: { key: true } })).map((v) => v.key)
  const plan = project.plan as { deployability?: string; framework?: string; services?: Record<string, unknown>; compose?: { services?: string[] } } | null
  if (plan?.deployability === 'generated-multiservice-unsupported' || (plan?.framework !== 'compose' && plan?.services && Object.keys(plan.services).length > 1 && plan?.deployability !== 'single-service-generated' && plan?.deployability !== 'dockerfile-provided')) {
    // Compat legacy : si deployability absent, on ne bloque pas ici (le worker garde-fou).
    if (plan?.deployability === 'generated-multiservice-unsupported') {
      return NextResponse.json(
        { error: 'Ce projet nécessite plusieurs services mais aucun compose fourni n’est déployable automatiquement. Ajoutez un docker-compose.yml (ou compose.yaml) puis relancez.', code: 'deployability_unsupported' },
        { status: 422 },
      )
    }
  }

  const planVolumes = (project.plan as { volumes?: unknown } | null)?.volumes
  const issues = preflightChecks({
    repoUrl: project.repoUrl,
    branch: project.branch,
    framework: project.framework,
    envKeys,
    volumeMounts: Array.isArray(planVolumes) ? planVolumes.filter((v): v is string => typeof v === 'string') : [],
    persistentVolumesEnabled: persistentVolumesEnabled(),
  })
  const blocking = blockingIssues(issues)
  if (blocking.length > 0) {
    return NextResponse.json(
      { error: `${blocking[0]!.message} ${blocking[0]!.action}`, code: 'preflight_failed', issues: blocking },
      { status: 422 },
    )
  }
  const warnings = issues.filter((issue) => issue.level === 'warning')

  const multi = multiAppEnabled()
  let apps = project.apps
  if (appId) {
    apps = project.apps.filter((app) => app.id === appId)
    if (apps.length === 0) {
      return NextResponse.json(
        { error: 'Application introuvable dans ce projet.', code: 'app_not_found' },
        { status: 404 },
      )
    }
  } else if (!multi && project.apps.length > 0) {
    // Mono-app / drapeau désactivé : cibler l’app principale ou déjà déployée
    // (source ProjectApp), jamais un déploiement de portée projet basé sur les miroirs.
    const target = project.apps.find((app) => app.coolifyAppId) ?? getPrimaryApp(project.apps)
    apps = target ? [target] : []
  } else if (!multi) {
    // Aucune application connue : repli historique de portée projet.
    apps = []
  }

  const queued = await enqueueProjectDeployment(project, {
    exclusive: true,
    apps: apps.map((app) => ({ id: app.id, name: app.name })),
  })
  if ('error' in queued) {
    // Un déploiement tourne déjà : message explicite plutôt qu'une file qui
    // écraserait le build en cours. La facturation renvoie 402/403 pour que le
    // client distingue un blocage d'abonnement d'une panne de file.
    const status =
      queued.code === 'deployment_in_progress'
        ? 409
        : queued.status ?? (queued.code === 'organization_suspended' ? 403 : queued.code === 'payment_past_due' ? 402 : 503)
    return NextResponse.json(
      {
        error: queued.error,
        ...(queued.code ? { code: queued.code } : {}),
        ...(queued.activeDeploymentId ? { deploymentId: queued.activeDeploymentId } : {}),
        ...(queued.deployments ? { deployments: queued.deployments } : {}),
      },
      { status },
    )
  }

  return NextResponse.json(
    {
      deployment: { id: queued.deploymentId, status: 'queued' },
      deployments: queued.deployments,
      groupId: queued.groupId,
      skipped: queued.skipped,
      ...(warnings.length > 0 ? { warnings } : {}),
    },
    { status: 202 },
  )
}
