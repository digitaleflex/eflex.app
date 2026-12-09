import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/lib/session'
import { audit } from '@/lib/audit'
import { prisma } from '@/lib/prisma'
import { checkOrg, rateLimitedResponse } from '@/lib/rate-limit'
import { canManageProjects, resolveOrganization } from '@/lib/organizations'
import { requireProject } from '@/lib/tenant'
import {
  DATABASE_KINDS,
  createProjectDatabase,
  isDatabaseKind,
  readInternalUrl,
} from '@/lib/project-databases'
import { uniqueSlug } from '@/lib/project-slug'
import { assertDeploymentAllowed, assertProjectQuota, withQuotaLock, QuotaExceededError, QuotaLockTimeoutError } from '@/lib/billing'
import { MAINTENANCE_DEPLOYMENT_MESSAGE, isMaintenanceActive } from '@/lib/platform-settings'
import { publish } from '@/lib/event-bus'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Création de base managée au niveau de l'organisation (page Données).
 *
 * Deux modes exclusifs :
 * - `projectId` : provisionne dans un projet existant (mêmes contrôles que
 *   `POST /api/projects/[id]/databases`).
 * - `newProjectName` : crée d'abord un projet conteneur « données uniquement »
 *   (aucun dépôt, aucun déploiement, aucun domaine), puis provisionne la base
 *   dedans. Le conteneur consomme 1 emplacement projet du plan.
 *
 * La chaîne de connexion est renvoyée **une seule fois** à la création
 * (copie immédiate côté client, jamais ré-affichée ni persistée en clair) :
 * c'est le seul moyen d'utiliser la base depuis une application hébergée
 * ailleurs, les routes GET ne renvoyant jamais de secret.
 */
const schema = z
  .object({
    kind: z.string().trim(),
    projectId: z.string().trim().min(1).optional(),
    newProjectName: z.string().trim().min(1, 'Donnez un nom au conteneur.').max(60, 'Le nom du conteneur est trop long (60 caractères maximum).').optional(),
    /** Exposition publique opt-in (DBaaS) : accès depuis Internet, sans TLS ni filtrage IP. */
    public: z.boolean().optional(),
  })
  .refine((value) => Boolean(value.projectId) !== Boolean(value.newProjectName), {
    message: 'Choisissez un projet existant ou un nom de conteneur, pas les deux.',
  })

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

  const org = await resolveOrganization(session)
  if (!org) return NextResponse.json({ error: 'Aucune organisation active.' }, { status: 403 })
  if (!canManageProjects(org.role)) {
    return NextResponse.json({ error: 'Votre rôle ne permet pas de créer une base.' }, { status: 403 })
  }

  const mutateLimit = await checkOrg(org.organizationId, 'database-mutate', 20, 60_000)
  if (!mutateLimit.allowed) {
    return rateLimitedResponse(
      mutateLimit,
      'Trop de modifications de bases pour cette organisation en peu de temps. Patientez une minute.',
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success || !isDatabaseKind(parsed.data.kind)) {
    const message = parsed.success ? 'Type de base invalide.' : (parsed.error.issues[0]?.message ?? 'Données invalides.')
    return NextResponse.json({ error: message }, { status: 400 })
  }
  const kind = parsed.data.kind

  let project: { id: string; slug: string; name: string; organizationId: string; coolifyAppId: string | null; apps: Array<{ coolifyAppId: string | null }> }
  let containerCreated = false

  if (parsed.data.projectId) {
    const result = await requireProject(org, parsed.data.projectId, {
      id: true,
      slug: true,
      name: true,
      organizationId: true,
      coolifyAppId: true,
      apps: { select: { coolifyAppId: true } },
    })
    if ('response' in result) return result.response
    // `requireProject` renvoie le projet scopé à l'organisation (404 anti-fuite sinon).
    project = {
      id: result.project.id,
      slug: result.project.slug,
      name: result.project.name,
      organizationId: result.project.organizationId,
      coolifyAppId: result.project.coolifyAppId,
      apps: result.project.apps ?? [],
    }
  } else {
    // Conteneur « données uniquement » : aucun dépôt, aucun déploiement, aucun domaine.
    if (await isMaintenanceActive()) {
      return NextResponse.json({ error: MAINTENANCE_DEPLOYMENT_MESSAGE, code: 'maintenance' }, { status: 503 })
    }
    const billing = await assertDeploymentAllowed(org.organizationId)
    if (!billing.ok) {
      return NextResponse.json({ error: billing.error, code: billing.code }, { status: billing.status })
    }
    const name = parsed.data.newProjectName as string
    const slug = await uniqueSlug(name, async (candidate) =>
      Boolean(await prisma.project.findUnique({ where: { slug: candidate }, select: { id: true } })),
    )
    try {
      const created = await withQuotaLock(org.organizationId, async () => {
        const quota = await assertProjectQuota(org.organizationId, 1)
        if ('error' in quota) throw new QuotaExceededError(quota)
        return prisma.project.create({
          data: {
            userId: session.user.id,
            organizationId: org.organizationId,
            name,
            slug,
            repoUrl: 'internal://donnees',
            framework: 'data-only',
          },
          select: { id: true, slug: true, name: true, organizationId: true, coolifyAppId: true },
        })
      })
      project = { ...created, apps: [] }
      containerCreated = true
    } catch (error) {
      if (error instanceof QuotaExceededError) {
        return NextResponse.json(
          {
            error: error.quota.error,
            code: 'plan_limit',
            plan: error.quota.plan.id,
            required: error.quota.required,
            limit: error.quota.limit,
            used: error.quota.used,
          },
          { status: 403 },
        )
      }
      if (error instanceof QuotaLockTimeoutError) {
        return NextResponse.json({ error: error.message, code: 'quota_lock_timeout' }, { status: 409 })
      }
      throw error
    }
    await publish({
      type: 'project.created',
      organizationId: org.organizationId,
      payload: { projectId: project.id, name: project.name },
    })
  }

  const result = await createProjectDatabase(project, kind, { isPublic: parsed.data.public === true })
  if ('error' in result) {
    // Le conteneur reste en place (vide, sans coût d'hébergement) pour réessayer
    // avec un autre moteur ; il peut être supprimé depuis les paramètres du projet.
    return NextResponse.json(
      {
        error: result.error,
        ...(containerCreated ? { projectId: project.id, projectName: project.name, containerCreated: true } : {}),
      },
      { status: result.status },
    )
  }

  await audit({
    actor: { id: session.user.id, email: session.user.email },
    action: 'project.database.create',
    target: { type: 'project_database', id: result.database.id },
    organizationId: org.organizationId,
    details: { projectId: project.id, kind: result.database.kind, deploymentId: result.deploymentId, containerCreated },
    request,
  })

  const label = DATABASE_KINDS[kind].label
  const primaryKey = DATABASE_KINDS[kind].envKey
  const aliases = DATABASE_KINDS[kind].envAliases ?? []
  const varsHint = aliases.length > 0 ? `${primaryKey} (+ alias compatibles si disponibles)` : primaryKey
  // Chaîne affichée une seule fois : les GET ne la renvoient jamais.
  const internalUrl = readInternalUrl(result.database)
  const connectionUrl = result.externalUrl ?? internalUrl

  return NextResponse.json(
    {
      project: { id: project.id, name: project.name, slug: project.slug, containerCreated },
      database: { id: result.database.id, kind: result.database.kind, status: result.database.status },
      deploymentId: result.deploymentId,
      ready: result.ready,
      connection: connectionUrl ? { envKey: primaryKey, url: connectionUrl } : null,
      message: `${containerCreated
        ? `Conteneur « ${project.name} » créé et base ${label} en cours de provisionnement. Copiez la chaîne de connexion affichée ci-dessous : elle ne sera plus ré-affichée.`
        : result.ready
          ? `Base ${label} créée. Les variables de connexion (${varsHint}) sont injectées et un déploiement a été lancé.`
          : `Base ${label} créée. Les variables de connexion (${varsHint}) sont enregistrées : relancez le déploiement quand la base est en ligne.`}${
        parsed.data.public
          ? ' Accès public activé : les connexions depuis Internet ne sont pas chiffrées (pas de TLS) et aucun filtrage IP n’est appliqué. Gardez la chaîne secrète et changez le mot de passe au moindre doute.'
          : ''
      }`,
    },
    { status: 201 },
  )
}
