import { NextResponse } from 'next/server'
import { z } from 'zod'
import { audit } from '@/lib/audit'
import { ADMIN_ROLE_VALUES, offboardBlock, requireAdminApi } from '@/lib/admin'
import { prisma } from '@/lib/prisma'

const bodySchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Indiquez un motif (5 caractères minimum).')
    .max(300, 'Le motif est trop long (300 caractères maximum).'),
})

/**
 * Offboarding d'un compte administrateur en une action auditée (issue #354) :
 * le rôle admin est retiré, le compte est suspendu et ses sessions sont
 * révoquées. Le compte et ses données ne sont jamais supprimés.
 *
 * Refusé pour soi-même et pour le dernier administrateur actif.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminApi('admin.roles.manage')
  if ('response' in guard) return guard.response
  const { session } = guard
  const { id } = await params

  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0]?.message ?? 'Données invalides.' }, { status: 400 })
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, name: true, role: true, banned: true },
  })
  if (!target) return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 })

  const activeAdminCount = await prisma.user.count({
    where: { role: { in: [...ADMIN_ROLE_VALUES] }, banned: false },
  })
  const blocked = offboardBlock({
    actorId: session.user.id,
    targetId: target.id,
    targetRole: target.role,
    targetBanned: target.banned,
    activeAdminCount,
  })
  if (blocked) {
    return NextResponse.json({ error: blocked.message }, { status: blocked.reason === 'last_admin' ? 409 : 400 })
  }

  // Retrait du rôle + suspension + révocation des sessions, sans suppression du compte.
  await prisma.$transaction([
    prisma.user.update({
      where: { id: target.id },
      data: { role: null, banned: true, banReason: body.data.reason, banExpires: null },
    }),
    prisma.session.deleteMany({ where: { userId: target.id } }),
  ])

  await audit({
    actor: { id: session.user.id, email: session.user.email },
    action: 'user.offboard',
    target: { type: 'user', id: target.id },
    details: {
      targetEmail: target.email,
      targetName: target.name,
      previousRole: target.role,
      reason: body.data.reason,
      sessionsRevoked: true,
    },
    request,
  })

  return NextResponse.json({ ok: true })
}
