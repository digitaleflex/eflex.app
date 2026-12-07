import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/lib/session'
import { canManageProjects, resolveOrganization } from '@/lib/organizations'
import { rateLimitedResponse, check, checkOrg } from '@/lib/rate-limit'
import { publish } from '@/lib/event-bus'
import {
  fetchVercelProjectDomains,
  fetchVercelProjectRedirects,
  VercelMigrationError,
} from '@/lib/migrations/vercel'

const schema = z.object({
  token: z
    .string()
    .trim()
    .min(1, 'Indiquez un jeton d’accès Vercel.')
    .max(500, 'Le jeton fourni est trop long.'),
  projectId: z
    .string()
    .trim()
    .min(1, 'Indiquez le projet Vercel (identifiant ou nom).')
    .max(200, 'L’identifiant du projet est trop long.'),
})

/**
 * Domaines + redirections d'un projet Vercel (MIG-6, #337) : lecture seule pour
 * préparer une bascule sans coupure (liste des domaines à ajouter côté EFLEX,
 * redirections à reproduire, vérification que Vercel les conserve). Le jeton
 * n'est jamais persisté, ni renvoyé, ni consigné dans les journaux.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
  }

  const org = await resolveOrganization(session)
  if (!org) {
    return NextResponse.json({ error: 'Aucune organisation active.' }, { status: 403 })
  }
  if (!canManageProjects(org.role)) {
    return NextResponse.json(
      { error: 'Votre rôle dans cette organisation ne permet pas de préparer une migration.' },
      { status: 403 },
    )
  }

  const userLimit = await check(`vercel-domains:${session.user.id}`, 8, 60_000, {
    action: 'vercel-domains',
    scope: 'user',
  })
  if (!userLimit.allowed) {
    return rateLimitedResponse(userLimit, 'Trop de tentatives en peu de temps. Patientez une minute.')
  }
  const orgLimit = await checkOrg(org.organizationId, 'vercel-domains', 20, 60_000)
  if (!orgLimit.allowed) {
    return rateLimitedResponse(orgLimit, 'Trop de tentatives pour cette organisation. Patientez une minute.')
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Données invalides.' },
      { status: 400 },
    )
  }

  try {
    const [domains, redirects] = await Promise.all([
      fetchVercelProjectDomains(parsed.data.token, parsed.data.projectId),
      fetchVercelProjectRedirects(parsed.data.token, parsed.data.projectId),
    ])

    await publish({
      type: 'migration.vercel.domains',
      organizationId: org.organizationId,
      payload: {
        domainCount: domains.domains.length,
        redirectCount: redirects.length,
        truncated: domains.truncated,
      },
    })

    return NextResponse.json(
      { projectId: domains.projectId, domains: domains.domains, redirects, truncated: domains.truncated },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    )
  } catch (error) {
    if (error instanceof VercelMigrationError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
    }
    return NextResponse.json(
      { error: 'Impossible de lire les domaines Vercel pour le moment. Réessayez.' },
      { status: 500 },
    )
  }
}
