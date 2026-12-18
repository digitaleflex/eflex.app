import { prisma } from '@/lib/prisma'
import { publish } from '@/lib/event-bus'
import { appUrl, isEmailConfigured, sendEmail } from '@/lib/email'
import { notificationEmail, notificationEmailSubject } from '@/lib/email-templates'

/** Types de notification connus, avec le libellé affiché dans les préférences. */
export const NOTIFICATION_TYPES = {
  'deployment.succeeded': { label: 'Déploiement réussi', description: 'Quand un déploiement de votre organisation est en ligne.' },
  'deployment.failed': { label: 'Déploiement en échec', description: 'Quand un déploiement échoue, avec un lien vers les journaux.' },
  'invitation.received': { label: 'Invitation reçue', description: "Quand quelqu'un vous invite à rejoindre une organisation." },
  'member.joined': { label: 'Nouveau membre', description: 'Quand une personne rejoint une de vos organisations (propriétaires et administrateurs).' },
  'membership.removed': { label: 'Retrait d’une organisation', description: 'Quand vous êtes retiré d’une organisation.' },
  'billing.grace_started': { label: 'Abonnement en retard', description: 'Quand le paiement d’un abonnement est en retard et qu’une période de grâce démarre.' },
  'billing.grace_ended': { label: 'Fin de période de grâce', description: 'Quand la période de grâce d’un abonnement impayé se termine ; les applications restent en ligne, les nouveaux déploiements sont bloqués.' },
  'support.ticket_created': { label: 'Nouveau ticket de support', description: 'Quand un membre de votre organisation soumet un ticket de support (administrateurs).' },
  'support.ticket_updated': { label: 'Mise à jour d’un ticket', description: 'Quand le statut ou le suivi de votre ticket de support change.' },
  'database.backup_failed': { label: 'Sauvegarde de base en défaut', description: 'Quand la sauvegarde d’une base managée échoue ou n’a pas réussi depuis trop longtemps (propriétaires et administrateurs).' },
  'analytics.traffic_spike': { label: 'Pic de trafic détecté', description: 'Quand le trafic mesuré d’une application dépasse le seuil configuré par rapport à la période précédente.' },
  'analytics.traffic_drop': { label: 'Chute de trafic détectée', description: 'Quand le trafic mesuré d’une application baisse sous le seuil configuré par rapport à la période précédente.' },
  'site_monitor.down': { label: 'Site indisponible', description: 'Quand un site client surveillé devient indisponible de façon persistante (propriétaires et administrateurs).' },
  'site_monitor.recovered': { label: 'Site rétabli', description: 'Quand un site client surveillé redevient disponible après un incident (propriétaires et administrateurs).' },
  'site_monitor.tls_expiring': { label: 'Certificat bientôt expiré', description: 'Quand le certificat TLS d’un site surveillé expire dans 14, 7, 3 ou 1 jour (propriétaires et administrateurs).' },
  'accompaniment.granted': { label: 'Accompagnement accordé', description: 'Quand un membre EFLEX rejoint votre organisation pour vous accompagner, avec une durée limitée (propriétaires et personne concernée).' },
  'accompaniment.revoked': { label: 'Accompagnement révoqué', description: 'Quand l’accès d’accompagnement EFLEX est révoqué avant son échéance (propriétaires et personne concernée).' },
  'accompaniment.expired': { label: 'Fin d’accompagnement', description: 'Quand un accès d’accompagnement EFLEX expire et est retiré automatiquement (propriétaires et personne concernée).' },
  'security.impersonation': { label: 'Accès support au compte', description: 'Quand un administrateur EFLEX ouvre une session d’assistance sur un compte de votre organisation (propriétaires).' },
  'infrastructure.capacity': { label: 'Capacité infrastructure', description: 'Quand le disque, les inodes ou la base atteignent un seuil d’alerte ou critique (administrateurs).' },
  'security.abuse_spike': { label: 'Pic d’activité bloqué', description: 'Quand un trafic anormalement élevé est détecté sur une application et temporairement limité (propriétaires et administrateurs).' },
  'quota.builds_warning': { label: 'Quota de déploiements', description: 'Quand l’organisation approche ou atteint son quota mensuel de déploiements (propriétaires et administrateurs).' },
} as const

export type NotificationType = keyof typeof NOTIFICATION_TYPES
export const isNotificationType = (value: string): value is NotificationType => value in NOTIFICATION_TYPES

export type NotifyInput = {
  userIds: readonly string[]
  type: NotificationType
  title: string
  body?: string
  /** Chemin interne (commence par « / »). */
  href?: string
  organizationId?: string | null
  /** Rend l'envoi idempotent par utilisateur. */
  dedupeKey?: string
}

/**
 * Crée une notification pour chaque destinataire qui ne l'a pas désactivée, puis la pousse en
 * direct. Jamais bloquant pour l'action métier : une erreur est journalisée, pas propagée.
 * Renvoie les identifiants des utilisateurs réellement notifiés.
 */
export async function notify(input: NotifyInput): Promise<string[]> {
  try {
    if (input.href && !input.href.startsWith('/')) throw new Error('href doit être un chemin interne')
    const userIds = [...new Set(input.userIds)]
    if (userIds.length === 0) return []

    const emailConfigured = isEmailConfigured()
    // Les deux canaux ont leurs propres préférences et l'absence de ligne signifie « activé ».
    // Une notification coupée dans l'application n'est pas créée : elle ne produit donc pas
    // non plus d'e-mail, et c'est cette ligne qui sert de garde anti-doublon.
    const [optedOut, emailOptedOut] = await Promise.all([
      prisma.notificationPreference.findMany({
        where: { userId: { in: userIds }, type: input.type, channel: 'app', enabled: false },
        select: { userId: true },
      }),
      emailConfigured
        ? prisma.notificationPreference.findMany({
            where: { userId: { in: userIds }, type: input.type, channel: 'email', enabled: false },
            select: { userId: true },
          })
        : Promise.resolve([] as { userId: string }[]),
    ])
    const muted = new Set(optedOut.map((p) => p.userId))
    const emailMuted = new Set(emailOptedOut.map((p) => p.userId))
    const notified: string[] = []

    for (const userId of userIds.filter((id) => !muted.has(id))) {
      try {
        const created = await prisma.notification.create({
          data: {
            userId,
            organizationId: input.organizationId ?? null,
            type: input.type,
            title: input.title,
            body: input.body ?? null,
            href: input.href ?? null,
            dedupeKey: input.dedupeKey ?? null,
          },
        })
        notified.push(userId)
        await publish({
          type: 'notification.created',
          audience: 'user',
          userId,
          payload: { notificationId: created.id, notificationType: input.type, title: input.title, body: input.body ?? null, href: input.href ?? null },
        })
      } catch (error) {
        // Contrainte d'unicité (userId, dedupeKey) : déjà notifié, c'est le comportement voulu.
        if ((error as { code?: string }).code !== 'P2002') throw error
      }
    }

    // Un e-mail par notification réellement créée : les doublons écartés par `dedupeKey`
    // n'atteignent jamais cette étape. L'échec d'un envoi ne remet pas en cause la notification.
    if (emailConfigured) {
      await sendNotificationEmails(input, notified.filter((userId) => !emailMuted.has(userId)))
    }

    return notified
  } catch (error) {
    console.error('[notifications] envoi impossible', input.type, error)
    return []
  }
}

/** Envoie l'e-mail d'une notification aux destinataires retenus, sans jamais lever d'erreur. */
async function sendNotificationEmails(input: NotifyInput, userIds: readonly string[]): Promise<void> {
  if (userIds.length === 0) return
  try {
    const recipients = await prisma.user.findMany({
      where: { id: { in: [...userIds] } },
      select: { id: true, email: true },
    })
    if (recipients.length === 0) return

    const template = notificationEmail({
      title: input.title,
      body: input.body,
      url: appUrl(input.href ?? '/dashboard/notifications'),
      preferencesUrl: appUrl('/dashboard/settings'),
    })
    const subject = notificationEmailSubject(input.title)

    const results = await Promise.allSettled(
      recipients.map((recipient) => sendEmail({ to: recipient.email, subject, html: template.html, text: template.text })),
    )
    const failed = results.filter((result) => result.status === 'rejected').length
    // Ni adresse ni contenu dans les journaux : uniquement le type et le nombre d'échecs.
    if (failed > 0) console.error('[notifications] e-mail non envoyé', input.type, `${failed}/${recipients.length}`)
  } catch (error) {
    console.error('[notifications] e-mail non envoyé', input.type, error instanceof Error ? error.message : 'erreur inconnue')
  }
}

/** Membres d'une organisation, éventuellement limités à certains rôles. */
export async function memberIds(organizationId: string, roles?: readonly string[]): Promise<string[]> {
  const members = await prisma.member.findMany({
    where: { organizationId, ...(roles ? { role: { in: [...roles] } } : {}) },
    select: { userId: true },
  })
  return members.map((m) => m.userId)
}
