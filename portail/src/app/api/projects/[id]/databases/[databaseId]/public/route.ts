import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/lib/session'
import { audit } from '@/lib/audit'
import { canManageProjects } from '@/lib/organizations'
import { setProjectDatabasePublic } from '@/lib/project-databases'
import { checkOrg, rateLimitedResponse } from '@/lib/rate-limit'
import { requireOrg, requireProjectDatabase, tenantNotFound } from '@/lib/tenant'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const schema = z.object({ action: z.enum(['enable', 'disable']) })

/**
 * Exposition publique (DBaaS) d'une base managée : ouvrir ou couper l'accès depuis Internet.
 * L'URL externe complète n'est renvoyée qu'ici, une fois, et jamais journalisée.
 * Limites de l'hébergement : pas de TLS ni de filtrage IP sur le port public ; la rotation
 * du mot de passe n'est pas prise en charge (le PATCH est accepté sans effet réel).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; databaseId: string }> },
) {
  const session = await getSession()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

  const org = await requireOrg(session)
  if (!org) return tenantNotFound('Projet introuvable')
  if (!canManageProjects(org.role)) {
    return NextResponse.json({ error: 'Votre rôle ne permet pas cette action.' }, { status: 403 })
  }

  const mutateLimit = await checkOrg(org.organizationId, 'database-mutate', 20, 60_000)
  if (!mutateLimit.allowed) {
    return rateLimitedResponse(
      mutateLimit,
      'Trop de modifications de bases pour cette organisation en peu de temps. Patientez une minute.',
    )
  }

  const { id, databaseId } = await params
  const databaseResult = await requireProjectDatabase(org, id, databaseId, {
    id: true,
    kind: true,
    coolifyId: true,
    publicPort: true,
    publicExposed: true,
  })
  if ('response' in databaseResult) return databaseResult.response
  const database = databaseResult.database as {
    id: string
    kind: string
    coolifyId: string
    publicPort: number | null
    publicExposed: boolean
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Action invalide.' }, { status: 400 })

  const enable = parsed.data.action === 'enable'
  const changed = await setProjectDatabasePublic(database, enable)
  if ('error' in changed) return NextResponse.json({ error: changed.error }, { status: 502 })
  await audit({
    actor: { id: session.user.id, email: session.user.email },
    action: 'project.database.public',
    target: { type: 'project_database', id: database.id },
    organizationId: org.organizationId,
    details: { projectId: id, kind: database.kind, enabled: enable },
    request,
  })
  return NextResponse.json({
    ok: true,
    exposed: enable,
    ...(enable && changed.externalUrl ? { connectionUrl: changed.externalUrl } : {}),
    ...(enable && changed.publicHost ? { host: changed.publicHost, port: changed.publicPort } : {}),
    message: enable
      ? 'Accès public activé. Copiez la chaîne de connexion maintenant : elle ne sera plus affichée. Connexions non chiffrées et sans filtrage IP.'
      : 'Accès public coupé : le port n’est plus ouvert.',
  })
}
