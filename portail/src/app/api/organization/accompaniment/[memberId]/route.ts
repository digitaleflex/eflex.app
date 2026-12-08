import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { check, rateLimitedResponse } from '@/lib/rate-limit'
import { audit } from '@/lib/audit'
import { resolveOrganization } from '@/lib/organizations'
import { canGrantAccompaniment } from '@/lib/accompaniment'
import { memberIds, notify } from '@/lib/notifications'
import { publish } from '@/lib/event-bus'

export const dynamic = 'force-dynamic'

/**
 * Révoque un accès d'accompagnement (#336) avant son échéance. Seul le
 * propriétaire peut révoquer : l'accompagnant ne peut pas retirer l'accès
 * d'un autre accompagnant, ni le sien par ce chemin. La suppression de la
 * ligne retire réellement les droits, y compris sur les endpoints Better Auth.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ memberId: string }> },
) {
  const session = await getSession()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 })

  const limited = await check(`accompaniment:revoke:${session.user.id}`, 10, 60 * 60_000, {
    action: 'accompaniment-revoke',
    scope: 'user',
  })
  if (!limited.allowed) {
    return rateLimitedResponse(limited, 'Trop de révocations. Réessayez dans une heure.')
  }

  const org = await resolveOrganization(session)
  if (!org) return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 })
  if (!canGrantAccompaniment(org.role)) {
    return NextResponse.json({ error: 'Seul le propriétaire de l’organisation peut révoquer un accès d’accompagnement.' }, { status: 403 })
  }

  const { memberId } = await params
  const member = await prisma.member.findFirst({
    where: { id: memberId, organizationId: org.organizationId },
    select: {
      id: true,
      role: true,
      expiresAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  })
  if (!member) return NextResponse.json({ error: 'Accès d’accompagnement introuvable.' }, { status: 404 })
  if (!member.expiresAt) {
    return NextResponse.json(
      { error: 'Ce membre est permanent : retirez-le depuis la liste des membres, pas depuis l’accompagnement.' },
      { status: 400 },
    )
  }
  if (member.user.id === session.user.id) {
    return NextResponse.json({ error: 'Vous ne pouvez pas révoquer votre propre accès par ce chemin.' }, { status: 400 })
  }

  await prisma.member.delete({ where: { id: member.id } })

  await publish({
    type: 'member.removed',
    organizationId: org.organizationId,
    payload: { memberId: member.id, userId: member.user.id },
  })
  await publish({
    type: 'membership.revoked',
    audience: 'user',
    userId: member.user.id,
    payload: { organizationId: org.organizationId },
  })

  await audit({
    actor: session.user,
    action: 'organization.accompaniment.revoke',
    target: { type: 'organization', id: org.organizationId },
    organizationId: org.organizationId,
    details: { memberId: member.id, userId: member.user.id, email: member.user.email },
    request,
  }).catch(() => undefined)

  const organization = await prisma.organization.findUnique({ where: { id: org.organizationId }, select: { name: true } })
  const orgName = organization?.name ?? 'votre organisation'

  const owners = (await memberIds(org.organizationId, ['owner'])).filter((id) => id !== session.user.id)
  if (owners.length > 0) {
    await notify({
      userIds: owners,
      organizationId: org.organizationId,
      type: 'accompaniment.revoked',
      title: `Accompagnement de ${member.user.name} révoqué`,
      body: `L’accès d’accompagnant de ${member.user.name} a été retiré avant son échéance.`,
      href: '/dashboard/organization',
      dedupeKey: `accompaniment-revoked:${member.id}`,
    })
  }
  await notify({
    userIds: [member.user.id],
    organizationId: org.organizationId,
    type: 'accompaniment.revoked',
    title: `Fin de votre accompagnement de ${orgName}`,
    body: 'Votre accès d’accompagnant a été retiré par l’agence. Vos autres organisations ne sont pas touchées.',
    href: '/dashboard',
    dedupeKey: `accompaniment-revoked-self:${member.id}`,
  })

  return NextResponse.json({ revoked: true })
}
