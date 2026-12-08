import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { check, rateLimitedResponse } from '@/lib/rate-limit'
import { audit } from '@/lib/audit'
import { canManageMembers, resolveOrganization } from '@/lib/organizations'
import {
  ACCOMPANIMENT_DEFAULT_DAYS,
  accompanimentExpiresAt,
  canGrantAccompaniment,
  validateAccompanimentDays,
} from '@/lib/accompaniment'
import { assertMemberQuota } from '@/lib/billing'
import { memberIds, notify } from '@/lib/notifications'
import { publish } from '@/lib/event-bus'

export const dynamic = 'force-dynamic'

const grantSchema = z.object({
  email: z.string().trim().toLowerCase().min(3, 'L’adresse e-mail est requise.').max(254).email('L’adresse e-mail est invalide.'),
  days: z.number().int().optional(),
})

const expiryDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'Europe/Paris' })

/**
 * Liste les accès d'accompagnement à durée limitée de l'organisation.
 * Réservé aux gestionnaires de l'équipe (lecture seule, aucun secret).
 */
export async function GET() {
  const session = await getSession()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 })

  const org = await resolveOrganization(session)
  if (!org) return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 })
  if (!canManageMembers(org.role)) {
    return NextResponse.json({ error: 'Votre rôle dans cette organisation ne permet pas de voir l’équipe.' }, { status: 403 })
  }

  const members = await prisma.member.findMany({
    where: { organizationId: org.organizationId, expiresAt: { not: null } },
    orderBy: { expiresAt: 'asc' },
    select: {
      id: true,
      role: true,
      expiresAt: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  })

  return NextResponse.json({
    accompaniments: members.map((member) => ({
      memberId: member.id,
      userId: member.user.id,
      name: member.user.name,
      email: member.user.email,
      role: member.role,
      expiresAt: member.expiresAt?.toISOString() ?? null,
      createdAt: member.createdAt.toISOString(),
    })),
  })
}

/**
 * Accorde un accès d'accompagnement (#336) : un membre EFLEX existant rejoint
 * l'organisation avec le rôle `admin` pour une durée limitée (30 jours par
 * défaut, 90 au plus). Seul le propriétaire peut l'accorder : l'accompagnant
 * ne peut ni prolonger son propre accès, ni en accorder à d'autres.
 * L'agence reste propriétaire ; aucune usurpation de session n'est utilisée.
 */
export async function POST(request: Request) {
  const session = await getSession()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 })

  const limited = await check(`accompaniment:grant:${session.user.id}`, 10, 60 * 60_000, {
    action: 'accompaniment-grant',
    scope: 'user',
  })
  if (!limited.allowed) {
    return rateLimitedResponse(limited, 'Trop de demandes d’accompagnement. Réessayez dans une heure.')
  }

  const org = await resolveOrganization(session)
  if (!org) return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 })
  if (!canGrantAccompaniment(org.role)) {
    return NextResponse.json({ error: 'Seul le propriétaire de l’organisation peut accorder un accès d’accompagnement.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const parsed = grantSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Données invalides.' }, { status: 400 })
  }

  const validity = validateAccompanimentDays(parsed.data.days ?? ACCOMPANIMENT_DEFAULT_DAYS)
  if (!validity.ok) return NextResponse.json({ error: validity.error }, { status: 400 })
  const days = validity.days

  const target = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, name: true, email: true },
  })
  if (!target) {
    return NextResponse.json(
      { error: 'Aucun compte EFLEX n’utilise cette adresse. Demandez à la personne de créer son compte, puis recommencez.' },
      { status: 404 },
    )
  }
  if (target.id === session.user.id) {
    return NextResponse.json({ error: 'Vous ne pouvez pas vous accorder un accès d’accompagnement à vous-même.' }, { status: 400 })
  }

  const existing = await prisma.member.findUnique({
    where: { organizationId_userId: { organizationId: org.organizationId, userId: target.id } },
    select: { id: true, expiresAt: true },
  })
  if (existing) {
    return NextResponse.json(
      {
        error: existing.expiresAt
          ? 'Cette personne bénéficie déjà d’un accompagnement dans votre organisation.'
          : 'Cette personne est déjà membre de votre organisation.',
      },
      { status: 409 },
    )
  }

  const quota = await assertMemberQuota(org.organizationId, { includePendingInvitations: true })
  if ('error' in quota) return NextResponse.json({ error: quota.error }, { status: 403 })

  const expiresAt = accompanimentExpiresAt(days)
  const member = await prisma.member.create({
    data: { organizationId: org.organizationId, userId: target.id, role: 'admin', expiresAt },
    select: { id: true },
  })

  await publish({
    type: 'member.added',
    organizationId: org.organizationId,
    payload: { memberId: member.id, userId: target.id },
  })

  await audit({
    actor: session.user,
    action: 'organization.accompaniment.grant',
    target: { type: 'organization', id: org.organizationId },
    organizationId: org.organizationId,
    details: { memberId: member.id, userId: target.id, email: target.email, role: 'admin', days, expiresAt: expiresAt.toISOString() },
    request,
  }).catch(() => undefined)

  const organization = await prisma.organization.findUnique({ where: { id: org.organizationId }, select: { name: true } })
  const orgName = organization?.name ?? 'votre organisation'
  const until = expiryDate.format(expiresAt)

  const owners = (await memberIds(org.organizationId, ['owner'])).filter((id) => id !== session.user.id)
  if (owners.length > 0) {
    await notify({
      userIds: owners,
      organizationId: org.organizationId,
      type: 'accompaniment.granted',
      title: `Accompagnement accordé à ${target.name}`,
      body: `${target.name} accompagne ${orgName} avec le rôle administrateur jusqu’au ${until}.`,
      href: '/dashboard/organization',
      dedupeKey: `accompaniment-granted:${member.id}`,
    })
  }
  await notify({
    userIds: [target.id],
    organizationId: org.organizationId,
    type: 'accompaniment.granted',
    title: `Vous accompagnez ${orgName}`,
    body: `Vous disposez du rôle administrateur jusqu’au ${until}. L’agence reste propriétaire et peut retirer cet accès à tout moment.`,
    href: '/dashboard',
    dedupeKey: `accompaniment-granted-self:${member.id}`,
  })

  return NextResponse.json({ memberId: member.id, expiresAt: expiresAt.toISOString() }, { status: 201 })
}
