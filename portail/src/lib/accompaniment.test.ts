import { describe, expect, it, vi } from 'vitest'

import {
  ACCOMPANIMENT_DEFAULT_DAYS,
  ACCOMPANIMENT_MAX_DAYS,
  ACCOMPANIMENT_MIN_DAYS,
  accompanimentExpiresAt,
  canGrantAccompaniment,
  isAccompanimentExpired,
  isAccompanimentMember,
  validateAccompanimentDays,
} from '@/lib/accompaniment-policy'
import {
  expireAccompaniment,
  runAccompanimentMaintenance,
  type ExpiredAccompaniment,
} from '@/lib/accompaniment'

// Tests purs (sans base) : règles de durée, garde propriétaire, et passe
// d'expiration avec dépendances factices. Le retrait réel des droits
// (suppression de la ligne `Member`) est vérifié par l'assertion sur `remove`.

const NOW = new Date('2026-12-08T10:00:00.000Z')

function expiredMember(overrides: Partial<ExpiredAccompaniment> = {}): ExpiredAccompaniment {
  return {
    memberId: 'member-1',
    organizationId: 'org-1',
    organizationName: 'Agence Exemple',
    userId: 'user-1',
    userName: 'Sam Accompagnant',
    userEmail: 'sam@eflex.app',
    expiresAt: new Date('2026-12-01T10:00:00.000Z'),
    ...overrides,
  }
}

describe('accompagnement : politique de durée', () => {
  it('propose 30 jours par défaut et refuse hors bornes', () => {
    expect(ACCOMPANIMENT_DEFAULT_DAYS).toBe(30)
    expect(ACCOMPANIMENT_MIN_DAYS).toBe(1)
    expect(ACCOMPANIMENT_MAX_DAYS).toBe(90)
    expect(validateAccompanimentDays(undefined)).toEqual({ ok: true, days: 30 })
    expect(validateAccompanimentDays(30)).toEqual({ ok: true, days: 30 })
    expect(validateAccompanimentDays(90)).toEqual({ ok: true, days: 90 })
    expect(validateAccompanimentDays(0).ok).toBe(false)
    expect(validateAccompanimentDays(91).ok).toBe(false)
    expect(validateAccompanimentDays(1.5).ok).toBe(false)
    expect(validateAccompanimentDays('30').ok).toBe(false)
  })

  it('formule les refus en français', () => {
    const tooLong = validateAccompanimentDays(120)
    expect(tooLong.ok).toBe(false)
    if (!tooLong.ok) expect(tooLong.error).toMatch(/jours/)
    const notInteger = validateAccompanimentDays(2.5)
    expect(notInteger.ok).toBe(false)
    if (!notInteger.ok) expect(notInteger.error).toMatch(/entier/)
  })

  it("calcule l'échéance à partir de la date d'octroi", () => {
    expect(accompanimentExpiresAt(30, NOW)).toEqual(new Date('2027-01-07T10:00:00.000Z'))
    expect(accompanimentExpiresAt(1, NOW)).toEqual(new Date('2026-12-09T10:00:00.000Z'))
  })

  it('détecte les appartenances expirées, jamais les permanentes', () => {
    expect(isAccompanimentExpired(new Date('2026-12-01T00:00:00Z'), NOW)).toBe(true)
    expect(isAccompanimentExpired(new Date('2026-12-08T10:00:00Z'), NOW)).toBe(true)
    expect(isAccompanimentExpired(new Date('2026-12-09T00:00:00Z'), NOW)).toBe(false)
    expect(isAccompanimentExpired(null, NOW)).toBe(false)
    expect(isAccompanimentExpired(undefined, NOW)).toBe(false)
    expect(isAccompanimentMember({ expiresAt: new Date() })).toBe(true)
    expect(isAccompanimentMember({ expiresAt: null })).toBe(false)
  })

  it('réserve l’octroi et la révocation au propriétaire', () => {
    expect(canGrantAccompaniment('owner')).toBe(true)
    expect(canGrantAccompaniment('admin')).toBe(false)
    expect(canGrantAccompaniment('billing')).toBe(false)
    expect(canGrantAccompaniment('member')).toBe(false)
  })
})

function fakeDeps(outcome: { removed: boolean } = { removed: true }) {
  return {
    remove: vi.fn(async () => outcome.removed),
    audit: vi.fn(async () => undefined),
    notifyOwners: vi.fn(async () => undefined),
    notifyMember: vi.fn(async () => undefined),
    publish: vi.fn(async () => undefined),
  }
}

describe('accompagnement : expiration retire réellement les droits', () => {
  it('supprime la ligne puis audite et notifie', async () => {
    const deps = fakeDeps()
    const done = await expireAccompaniment(expiredMember(), deps)
    expect(done).toBe(true)
    // Droits réellement retirés : la suppression est demandée en premier, avant tout effet de bord.
    expect(deps.remove).toHaveBeenCalledTimes(1)
    expect(deps.remove).toHaveBeenCalledWith(expiredMember())
    const removeOrder = deps.remove.mock.invocationCallOrder[0]!
    for (const side of [deps.publish, deps.notifyOwners, deps.notifyMember, deps.audit]) {
      expect(side).toHaveBeenCalledTimes(1)
      expect(side.mock.invocationCallOrder[0]!).toBeGreaterThan(removeOrder)
    }
  })

  it('ne fait rien quand la ligne a déjà disparu (concurrence)', async () => {
    const deps = fakeDeps({ removed: false })
    const done = await expireAccompaniment(expiredMember(), deps)
    expect(done).toBe(false)
    expect(deps.remove).toHaveBeenCalledTimes(1)
    expect(deps.publish).not.toHaveBeenCalled()
    expect(deps.notifyOwners).not.toHaveBeenCalled()
    expect(deps.notifyMember).not.toHaveBeenCalled()
    expect(deps.audit).not.toHaveBeenCalled()
  })

  it('la passe ne traite que les accompagnements échus', async () => {
    const gone = expiredMember({ memberId: 'gone' })
    const deps = fakeDeps()
    const result = await runAccompanimentMaintenance(async () => [gone], deps, NOW)
    expect(result).toEqual({ examined: 1, expired: 1 })
    expect(deps.remove).toHaveBeenCalledWith(gone)
  })

  it('la passe sans échu ne touche à rien', async () => {
    const deps = fakeDeps()
    const result = await runAccompanimentMaintenance(async () => [], deps, NOW)
    expect(result).toEqual({ examined: 0, expired: 0 })
    expect(deps.remove).not.toHaveBeenCalled()
    expect(deps.audit).not.toHaveBeenCalled()
  })

  it('un échec de suppression ignore ce membre sans interrompre la passe', async () => {
    const failing = fakeDeps()
    failing.remove = vi.fn(async () => {
      throw new Error('base indisponible')
    })
    const ok = fakeDeps()
    const result = await runAccompanimentMaintenance(
      async () => [expiredMember({ memberId: 'ko' }), expiredMember({ memberId: 'ok' })],
      {
        remove: async (member) => (member.memberId === 'ko' ? failing.remove(member) : ok.remove(member)),
        audit: ok.audit,
        notifyOwners: ok.notifyOwners,
        notifyMember: ok.notifyMember,
        publish: ok.publish,
      },
      NOW,
    )
    expect(result).toEqual({ examined: 2, expired: 1 })
    expect(ok.remove).toHaveBeenCalledTimes(1)
    expect(ok.audit).toHaveBeenCalledTimes(1)
  })

  it('un échec de la liste ne supprime personne', async () => {
    const deps = fakeDeps()
    await expect(
      runAccompanimentMaintenance(async () => {
        throw new Error('base indisponible')
      }, deps, NOW),
    ).rejects.toThrow('base indisponible')
    expect(deps.remove).not.toHaveBeenCalled()
  })
})

// Intégration : EFLEX_TEST_DB=1 + base PostgreSQL migrée (DATABASE_URL).
// Vérifie le cycle complet contre la vraie base : octroi visible au contrôle
// d'accès, expiration = ligne supprimée = droits réellement retirés.
const runDb = process.env.EFLEX_TEST_DB === '1' ? describe : describe.skip

runDb('accompagnement : cycle de vie en base', () => {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  const email = (n: string) => `${n}-${stamp}@exemple.fr`

  it("l'octroi donne accès, l'expiration retire les droits", async () => {
    const { prisma } = await import('@/lib/prisma')
    const { resolveOrganization } = await import('@/lib/organizations')

    const owner = await prisma.user.create({ data: { name: 'Agence', email: email('agence') } })
    const support = await prisma.user.create({ data: { name: 'Sam EFLEX', email: email('sam') } })
    const organization = await prisma.organization.create({
      data: {
        name: 'Agence Exemple',
        slug: `agence-${stamp}`.toLowerCase(),
        members: { create: { userId: owner.id, role: 'owner' } },
      },
    })

    // Octroi : l'accompagnant est reconnu par le contrôle d'accès.
    const granted = await prisma.member.create({
      data: { organizationId: organization.id, userId: support.id, role: 'admin', expiresAt: new Date(Date.now() + 86_400_000) },
    })
    const before = await resolveOrganization({
      user: { id: support.id },
      session: { activeOrganizationId: organization.id },
    })
    expect(before).toEqual({ organizationId: organization.id, role: 'admin' })

    // Échéance dépassée : la passe paresseuse supprime la ligne…
    await prisma.member.update({ where: { id: granted.id }, data: { expiresAt: new Date(Date.now() - 1_000) } })
    const after = await resolveOrganization({
      user: { id: support.id },
      session: { activeOrganizationId: organization.id },
    })
    expect(after).toBeNull()
    // …donc les droits sont réellement retirés, partout (même table que Better Auth).
    expect(await prisma.member.findUnique({ where: { id: granted.id } })).toBeNull()

    // L'audit et le propriétaire sont informés.
    const auditEntry = await prisma.auditLog.findFirst({
      where: { action: 'organization.accompaniment.expire', targetId: organization.id },
    })
    expect(auditEntry).not.toBeNull()
    const ownerNotice = await prisma.notification.findFirst({
      where: { userId: owner.id, type: 'accompaniment.expired' },
    })
    expect(ownerNotice).not.toBeNull()
  })

  it('la passe planifiée supprime les accompagnements échus', async () => {
    const { prisma } = await import('@/lib/prisma')
    const { runAccompanimentMaintenance } = await import('@/lib/accompaniment')

    const owner = await prisma.user.create({ data: { name: 'Agence Bis', email: email('agence-bis') } })
    const support = await prisma.user.create({ data: { name: 'Alex EFLEX', email: email('alex') } })
    const organization = await prisma.organization.create({
      data: {
        name: 'Agence Bis',
        slug: `agence-bis-${stamp}`.toLowerCase(),
        members: { create: { userId: owner.id, role: 'owner' } },
      },
    })
    const member = await prisma.member.create({
      data: { organizationId: organization.id, userId: support.id, role: 'admin', expiresAt: new Date(Date.now() - 1_000) },
    })

    const result = await runAccompanimentMaintenance()
    expect(result.expired).toBeGreaterThanOrEqual(1)
    expect(await prisma.member.findUnique({ where: { id: member.id } })).toBeNull()
  })

  it("n'expire jamais un membre permanent", async () => {
    const { prisma } = await import('@/lib/prisma')
    const { runAccompanimentMaintenance, listExpiredAccompaniments } = await import('@/lib/accompaniment')

    const owner = await prisma.user.create({ data: { name: 'Agence Ter', email: email('agence-ter') } })
    const teammate = await prisma.user.create({ data: { name: 'Collègue', email: email('collegue') } })
    const organization = await prisma.organization.create({
      data: {
        name: 'Agence Ter',
        slug: `agence-ter-${stamp}`.toLowerCase(),
        members: { create: { userId: owner.id, role: 'owner' } },
      },
    })
    const permanent = await prisma.member.create({
      data: { organizationId: organization.id, userId: teammate.id, role: 'member' },
    })

    const expired = await listExpiredAccompaniments(new Date())
    expect(expired.some((row) => row.memberId === permanent.id)).toBe(false)
    await runAccompanimentMaintenance()
    expect(await prisma.member.findUnique({ where: { id: permanent.id } })).not.toBeNull()
  })
})
