import { prisma } from '@/lib/prisma'
import { audit } from '@/lib/audit'
import { publish } from '@/lib/event-bus'
import { memberIds, notify, type NotificationType } from '@/lib/notifications'

export {
  ACCOMPANIMENT_DEFAULT_DAYS,
  ACCOMPANIMENT_DURATION_CHOICES,
  ACCOMPANIMENT_MAX_DAYS,
  ACCOMPANIMENT_MIN_DAYS,
  ACCOMPANIMENT_ROLE,
  accompanimentExpiresAt,
  activeMembershipClause,
  canGrantAccompaniment,
  isAccompanimentExpired,
  isAccompanimentMember,
  validateAccompanimentDays,
} from '@/lib/accompaniment-policy'

/**
 * Accompagnement d'agence (#336, MIG-5).
 *
 * Une agence cliente est propriétaire de son organisation dès le premier jour.
 * Pendant la migration, un membre EFLEX la rejoint avec le rôle `admin` pour
 * une durée limitée, puis son accès est retiré automatiquement. L'agence peut
 * aussi le révoquer à tout moment. L'usurpation de session (impersonation)
 * reste réservée au support et n'est jamais utilisée pour l'accompagnement.
 *
 * Robustesse de l'expiration (droits réellement retirés) : l'échéance est
 * appliquée par **suppression de la ligne `Member`**, pas par un simple
 * filtre. Les endpoints Better Auth (`/api/auth/organization/*`) lisent la
 * même table : une fois la ligne supprimée, plus aucun chemin ne reconnaît
 * l'ancien accompagnant. Trois couches :
 * 1. contrôle d'accès (`resolveOrganization`, passe paresseuse : voir
 *    `cleanupExpiredMemberships`) — effet immédiat dès la première requête ;
 * 2. passe planifiée (`startAccompanimentMaintenance`, toutes les 6 h dans le
 *    processus du worker, comme la maintenance des abonnements) — nettoie
 *    même sans requête et porte l'audit + les notifications ;
 * 3. exclusion des appartenances expirées du choix de l'organisation active
 *    par défaut à la connexion (voir `lib/auth.ts`).
 *
 * Fenêtre résiduelle documentée : un accompagnant expiré qui n'appellerait
 * que les endpoints Better Auth directs (jamais une route applicative, qui
 * déclenche la passe paresseuse) conserve ses droits jusqu'à la prochaine
 * passe planifiée (6 h au plus). En pratique le tableau de bord interroge
 * `/api/events` en continu, donc la passe paresseuse se déclenche vite.
 */

/** Identité d'audit des expirations automatiques (sans acteur humain). */
export const ACCOMPANIMENT_SYSTEM_ACTOR = { id: 'system:accompaniment', email: 'accompagnement@system.local' } as const

export type ExpiredAccompaniment = {
  memberId: string
  organizationId: string
  organizationName: string
  userId: string
  userName: string
  userEmail: string
  expiresAt: Date
}

export type AccompanimentRemoval = {
  remove: (member: ExpiredAccompaniment) => Promise<boolean>
  audit: (member: ExpiredAccompaniment) => Promise<void>
  notifyOwners: (member: ExpiredAccompaniment) => Promise<void>
  notifyMember: (member: ExpiredAccompaniment) => Promise<void>
  publish: (member: ExpiredAccompaniment) => Promise<void>
}

/**
 * Retire les droits d'un accompagnement expiré et constate le retrait (audit,
 * notifications, temps réel). `remove` doit supprimer la ligne de façon
 * conditionnelle (ne renvoyer vrai que si c'est elle qui a supprimé) pour que
 * deux passes concurrentes n'auditent qu'une fois. Les erreurs des effets de
 * bord (audit, notifications, temps réel) sont avalées ; un échec de la
 * suppression fait seulement ignorer ce membre, sans interrompre la passe.
 */
export async function expireAccompaniment(
  member: ExpiredAccompaniment,
  deps: AccompanimentRemoval,
): Promise<boolean> {
  let removed = false
  try {
    removed = await deps.remove(member)
  } catch {
    return false
  }
  if (!removed) return false
  await deps.publish(member).catch(() => undefined)
  await deps.notifyOwners(member).catch(() => undefined)
  await deps.notifyMember(member).catch(() => undefined)
  await deps.audit(member).catch(() => undefined)
  return true
}

const formatExpiry = (date: Date): string =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'Europe/Paris' }).format(date)

/** Dépendances Prisma de la passe d'expiration (temps réel, audit, notifications). */
export function createAccompanimentRemovalDeps(): AccompanimentRemoval {
  return {
    remove: async (member) =>
      (
        await prisma.member.deleteMany({
          where: { id: member.memberId, organizationId: member.organizationId, expiresAt: { lte: new Date() } },
        })
      ).count === 1,
    publish: async (member) => {
      await publish({
        type: 'member.removed',
        organizationId: member.organizationId,
        payload: { memberId: member.memberId, userId: member.userId },
      })
      await publish({
        type: 'membership.revoked',
        audience: 'user',
        userId: member.userId,
        payload: { organizationId: member.organizationId },
      })
    },
    notifyOwners: async (member) => {
      const owners = (await memberIds(member.organizationId, ['owner'])).filter((id) => id !== member.userId)
      if (owners.length === 0) return
      const type: NotificationType = 'accompaniment.expired'
      await notify({
        userIds: owners,
        organizationId: member.organizationId,
        type,
        title: `Fin de l’accompagnement de ${member.userName}`,
        body: `L’accès d’accompagnant de ${member.userName} a expiré le ${formatExpiry(member.expiresAt)} et a été retiré automatiquement.`,
        href: '/dashboard/organization',
        dedupeKey: `accompaniment-expired:${member.memberId}`,
      })
    },
    notifyMember: async (member) => {
      const type: NotificationType = 'accompaniment.expired'
      await notify({
        userIds: [member.userId],
        organizationId: member.organizationId,
        type,
        title: `Fin de votre accompagnement de ${member.organizationName}`,
        body: `Votre accès d’accompagnant a expiré le ${formatExpiry(member.expiresAt)}. L’agence peut vous réinviter si besoin.`,
        href: '/dashboard',
        dedupeKey: `accompaniment-expired-self:${member.memberId}`,
      })
    },
    audit: async (member) => {
      await audit({
        actor: { ...ACCOMPANIMENT_SYSTEM_ACTOR },
        action: 'organization.accompaniment.expire',
        target: { type: 'organization', id: member.organizationId },
        organizationId: member.organizationId,
        details: { memberId: member.memberId, userId: member.userId, email: member.userEmail, expiresAt: member.expiresAt.toISOString() },
      })
    },
  }
}

/** Liste les accompagnements échus (ligne encore présente, échéance dépassée). */
export async function listExpiredAccompaniments(now: Date = new Date()): Promise<ExpiredAccompaniment[]> {
  const rows = await prisma.member.findMany({
    where: { expiresAt: { lte: now } },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      expiresAt: true,
      organization: { select: { name: true } },
      user: { select: { name: true, email: true } },
    },
  })
  return rows.flatMap((row) => {
    if (!row.expiresAt) return []
    return [
      {
        memberId: row.id,
        organizationId: row.organizationId,
        organizationName: row.organization.name,
        userId: row.userId,
        userName: row.user.name,
        userEmail: row.user.email,
        expiresAt: row.expiresAt,
      },
    ]
  })
}

/**
 * Passe d'expiration : supprime chaque accompagnement échu et constate le
 * retrait. Idempotente (relançable, reprise après redémarrage) : une ligne
 * déjà supprimée n'est ni ré-auditée ni ré-notifiée.
 */
export async function runAccompanimentMaintenance(
  list: (now: Date) => Promise<ExpiredAccompaniment[]> = listExpiredAccompaniments,
  deps: AccompanimentRemoval = createAccompanimentRemovalDeps(),
  now: Date = new Date(),
): Promise<{ examined: number; expired: number }> {
  const expired = await list(now)
  let done = 0
  for (const member of expired) {
    if (await expireAccompaniment(member, deps)) done += 1
  }
  return { examined: expired.length, expired: done }
}

const ACCOMPANIMENT_MAINTENANCE_INTERVAL_MS = 6 * 60 * 60_000

let maintenanceTimer: ReturnType<typeof setInterval> | null = null

async function runScheduledAccompanimentMaintenance(): Promise<void> {
  try {
    const result = await runAccompanimentMaintenance()
    if (result.expired > 0) {
      console.info(`[eflex/accompagnement] maintenance : ${result.expired} accès expiré(s) retiré(s).`)
    }
  } catch (error) {
    console.error('[eflex/accompagnement] maintenance automatique impossible :', error instanceof Error ? error.message : String(error))
  }
}

/**
 * Démarre la maintenance dans le processus du worker : une passe immédiate
 * (rattrapage après redémarrage) puis toutes les 6 heures. `unref()` évite de
 * retenir le processus. Un seul minuteur par processus, même après HMR.
 */
export function startAccompanimentMaintenance(): void {
  if (maintenanceTimer) return
  maintenanceTimer = setInterval(() => {
    void runScheduledAccompanimentMaintenance()
  }, ACCOMPANIMENT_MAINTENANCE_INTERVAL_MS)
  maintenanceTimer.unref()
  void runScheduledAccompanimentMaintenance()
}

/**
 * Passe paresseuse du contrôle d'accès : supprime les accompagnements expirés
 * de l'utilisateur avant de résoudre son organisation. Appelée quand aucune
 * appartenance valide n'a été trouvée, pour ne pas ajouter de requête au
 * chemin nominal. Idempotente et silencieuse en cas d'échec.
 */
export async function cleanupExpiredMemberships(userId: string, now: Date = new Date()): Promise<number> {
  try {
    const rows = await prisma.member.findMany({
      where: { userId, expiresAt: { lte: now } },
      select: {
        id: true,
        organizationId: true,
        userId: true,
        expiresAt: true,
        organization: { select: { name: true } },
        user: { select: { name: true, email: true } },
      },
    })
    if (rows.length === 0) return 0
    const deps = createAccompanimentRemovalDeps()
    let done = 0
    for (const row of rows) {
      if (!row.expiresAt) continue
      const member: ExpiredAccompaniment = {
        memberId: row.id,
        organizationId: row.organizationId,
        organizationName: row.organization.name,
        userId: row.userId,
        userName: row.user.name,
        userEmail: row.user.email,
        expiresAt: row.expiresAt,
      }
      if (await expireAccompaniment(member, deps)) done += 1
    }
    return done
  } catch {
    return 0
  }
}
