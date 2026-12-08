import { APIError, betterAuth } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { nextCookies } from 'better-auth/next-js'
import { hashPassword, verifyPassword } from '@/lib/password'
import { sanitizeOAuthRedirect } from '@/lib/auth-oauth'
import { PASSPHRASE_MAX_LENGTH, PASSPHRASE_MIN_LENGTH } from '@/lib/auth-validation'
import { prisma } from '@/lib/prisma'
import { isEmailConfigured, sendEmail } from '@/lib/email'
import { loginCodeEmail, resetPasswordEmail, verificationEmail } from '@/lib/email-templates'
import { githubCredentials, googleCredentials, nameFromEmail } from '@/lib/auth-methods'
import { admin, captcha, emailOTP, lastLoginMethod, organization, twoFactor } from 'better-auth/plugins'
import { adminAc, userAc } from 'better-auth/plugins/admin/access'
import { createAccessControl } from 'better-auth/plugins/access'
import { passkey } from '@better-auth/passkey'
import { personalOrganizationSlug } from '@/lib/organizations'
import { assertMemberQuota } from '@/lib/billing'
import { readPlatformSettings } from '@/lib/platform-settings'
import { publish } from '@/lib/event-bus'
import { memberIds, notify } from '@/lib/notifications'

const google = googleCredentials()
const github = githubCredentials()

/** Durée de validité du code de connexion envoyé par e-mail. */
const LOGIN_CODE_TTL_SECONDS = 600

/**
 * Origine et domaine des passkeys (WebAuthn). Le domaine doit correspondre à
 * celui du site : `eflex.app` en production, `localhost` en développement.
 */
const authURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'
let authOrigin = 'http://localhost:3000'
let passkeyRpID = 'localhost'
try {
  const parsed = new URL(authURL)
  authOrigin = parsed.origin
  passkeyRpID = parsed.hostname
} catch {
  // URL invalide : on garde les valeurs de développement.
}

/**
 * Captcha activé seulement quand la clé secrète ET la clé publique sont
 * fournies. Sinon le serveur exigerait un jeton qu'aucun widget ne peut produire.
 */
const captchaSecret = process.env.TURNSTILE_SECRET_KEY
const captchaSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const captchaConfigured = Boolean(captchaSecret && captchaSiteKey)

/**
 * La vérification d'e-mail n'est exigée que si Resend est configuré : sans
 * fournisseur, exiger un lien impossible à recevoir verrouillerait les comptes.
 * Dès que RESEND_API_KEY est renseignée, l'inscription envoie le lien et la
 * connexion refuse tout compte non vérifié (issue 05).
 */
const emailVerificationRequired = isEmailConfigured()

/** Adresses des administrateurs de la plateforme (ADMIN_EMAILS, séparées par des virgules). */
function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
}

/**
 * Rôles d'organisation. Better Auth ne fournit que owner/admin/member ; on
 * ajoute `billing` (lecture et gestion de la facturation, sans accès aux
 * projets, variables d'environnement ni journaux). Les rôles par défaut sont
 * redéclarés à l'identique : dès que `roles` est fourni, Better Auth n'utilise
 * plus ses rôles par défaut pour les contrôles de permission.
 */
const organizationAccess = createAccessControl({
  organization: ['update', 'delete'],
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
  team: ['create', 'update', 'delete'],
  ac: ['create', 'read', 'update', 'delete'],
  billing: ['read', 'manage'],
})

const organizationRoles = {
  owner: organizationAccess.newRole({
    organization: ['update', 'delete'],
    member: ['create', 'update', 'delete'],
    invitation: ['create', 'cancel'],
    team: ['create', 'update', 'delete'],
    ac: ['create', 'read', 'update', 'delete'],
    billing: ['read', 'manage'],
  }),
  admin: organizationAccess.newRole({
    organization: ['update'],
    member: ['create', 'update', 'delete'],
    invitation: ['create', 'cancel'],
    team: ['create', 'update', 'delete'],
    ac: ['create', 'read', 'update', 'delete'],
    billing: ['read', 'manage'],
  }),
  member: organizationAccess.newRole({
    organization: [],
    member: [],
    invitation: [],
    team: [],
    ac: ['read'],
    billing: [],
  }),
  billing: organizationAccess.newRole({
    organization: [],
    member: [],
    invitation: [],
    team: [],
    ac: ['read'],
    billing: ['read', 'manage'],
  }),
}

function memberLimitError(error: string): APIError {
  return new APIError('FORBIDDEN', { message: error, code: 'MEMBER_LIMIT_REACHED' })
}

/** Bootstrap : accorde `super_admin` au premier compte ADMIN_EMAILS vérifié, uniquement s'il n'existe aucun super_admin. */
async function promoteVerifiedAdmin(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true, role: true } })
  const adminRoles = new Set(['admin', 'super_admin', 'exploitation', 'support', 'finance'])
  if (!user || !user.emailVerified || adminRoles.has(user.role ?? '')) return
  if (!adminEmails().includes(user.email.toLowerCase())) return
  const existingSuperAdmin = await prisma.user.count({ where: { role: 'super_admin' } })
  if (existingSuperAdmin > 0) return
  await prisma.user.update({ where: { id: userId }, data: { role: 'super_admin' } })
}

// BETTER_AUTH_SECRET et BETTER_AUTH_URL sont lus automatiquement depuis l'environnement.
export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),

  emailAndPassword: {
    enabled: true,
    // Phrases secrètes : 12 caractères minimum, 256 maximum. L'interface
    // recommande 4 à 5 mots sans composition imposée (issue #55).
    minPasswordLength: PASSPHRASE_MIN_LENGTH,
    maxPasswordLength: PASSPHRASE_MAX_LENGTH,
    requireEmailVerification: emailVerificationRequired,
    // Hachage versionné : SHA-256 puis bcrypt (`v2$…`), pour qu'une phrase de
    // plus de 72 octets ne soit jamais tronquée. Les anciens hachages bcrypt
    // directs restent vérifiés (voir lib/password.ts).
    password: {
      hash: (password) => hashPassword(password),
      verify: ({ hash: stored, password }) => verifyPassword({ hash: stored, password }),
    },
    async sendResetPassword({ user, url }) {
      const template = resetPasswordEmail(url)
      await sendEmail({
        to: user.email,
        subject: 'Réinitialiser votre phrase secrète EFLEX',
        ...template,
      })
    },
    resetPasswordTokenExpiresIn: 3600,
    // Un changement de mot de passe invalide les autres sessions.
    revokeSessionsOnPasswordReset: true,
  },

  emailVerification: {
    async sendVerificationEmail({ user, url }) {
      const template = verificationEmail(url)
      await sendEmail({
        to: user.email,
        subject: 'Vérifiez votre adresse e-mail EFLEX',
        ...template,
      })
    },
    sendOnSignUp: emailVerificationRequired,
    sendOnSignIn: emailVerificationRequired,
    autoSignInAfterVerification: true,
    expiresIn: 3600,
  },

  // Google et GitHub ne sont proposés que si leurs identifiants OAuth sont configurés.
  socialProviders: {
    ...(google ? { google } : {}),
    ...(github ? { github } : {}),
  },

  // Un compte Google et un compte mot de passe qui partagent la même adresse
  // vérifiée sont liés automatiquement : une seule identité, deux méthodes.
  // GitHub n'est volontairement PAS de confiance : Better Auth ne le lie alors qu'à une adresse
  // que GitHub déclare vérifiée, jamais à une adresse non vérifiée.
  accountLinking: {
    enabled: true,
    trustedProviders: ['google'],
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    freshAge: 60 * 60,
  },

  // Limiteur partagé en base : fiable même avec plusieurs instances du portail.
  rateLimit: {
    enabled: true,
    storage: 'database',
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 10 },
      '/sign-up/email': { window: 60, max: 5 },
      '/forget-password': { window: 60, max: 5 },
      '/reset-password': { window: 60, max: 10 },
      // Renvoi de l'e-mail de vérification : limite serveur, en plus du délai
      // de 60 s affiché par l'interface (issue #57).
      '/send-verification-email': { window: 60, max: 3 },
      '/two-factor/verify-totp': { window: 60, max: 10 },
      '/two-factor/verify-backup-code': { window: 60, max: 10 },
      '/passkey/verify-authentication': { window: 60, max: 10 },
      '/passkey/verify-registration': { window: 60, max: 10 },
      '/link-social': { window: 60, max: 10 },
      // Code de connexion par e-mail : envoi limité (spam d'une boîte) et essais limités (devinette).
      '/email-otp/send-verification-otp': { window: 60, max: 5 },
      '/sign-in/email-otp': { window: 60, max: 10 },
    },
  },

  advanced: {
    ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Validation serveur des redirections OAuth : le client envoie déjà un
      // chemin validé, mais un appel direct à l'API ne doit pas transformer le
      // callback Google en redirection ouverte (issue #57).
      // Le plugin de double authentification ne surveille pas /sign-in/email-otp : sans cette garde, le
      // code envoyé par e-mail contournerait le TOTP d'un compte protégé. Il doit alors utiliser son mot de passe.
      if (ctx.path === '/sign-in/email-otp') {
        const email = (ctx.body as { email?: unknown } | undefined)?.email
        if (typeof email === 'string') {
          const account = await prisma.user.findUnique({
            where: { email: email.trim().toLowerCase() },
            select: { twoFactorEnabled: true },
          })
          if (account?.twoFactorEnabled) {
            throw new APIError('FORBIDDEN', {
              message: 'Ce compte est protégé par la double authentification : connectez-vous avec votre mot de passe.',
              code: 'TWO_FACTOR_REQUIRES_PASSWORD',
            })
          }
        }
        return
      }
      if (ctx.path !== '/sign-in/social' && ctx.path !== '/link-social') return
      const body = (ctx.body ?? {}) as Record<string, unknown>
      const sanitized: Record<string, string> = {}
      const callbackURL = sanitizeOAuthRedirect(body.callbackURL)
      if (callbackURL) sanitized.callbackURL = callbackURL
      const errorCallbackURL = sanitizeOAuthRedirect(body.errorCallbackURL, '/login')
      if (errorCallbackURL) sanitized.errorCallbackURL = errorCallbackURL
      if (Object.keys(sanitized).length === 0) return
      return { context: { body: { ...body, ...sanitized } } }
    }),
  },

  databaseHooks: {
    user: {
      create: {
        // Inscriptions fermées depuis /admin/infrastructure : refuse la création
        // de compte (le message est traduit côté client).
        before: async (user) => {
          const { settings } = await readPlatformSettings()
          if (!settings.signupsEnabled) {
            throw new APIError('FORBIDDEN', {
              message: 'Les inscriptions sont temporairement fermées. Réessayez plus tard.',
              code: 'SIGNUPS_DISABLED',
            })
          }
          // Création par code e-mail : aucun nom n'est demandé, on part de l'adresse (modifiable dans Paramètres).
          if (!user.name?.trim()) return { data: { ...user, name: nameFromEmail(user.email) } }
        },
        // Multi-tenant : chaque compte démarre avec son organisation personnelle.
        after: async (user) => {
          await prisma.organization.create({
            data: {
              name: user.name,
              slug: personalOrganizationSlug(user.id),
              members: { create: { userId: user.id, role: 'owner' } },
            },
          })
          // Terminal d'exploitation : les administrateurs voient les inscriptions arriver.
          await publish({
            type: 'user.registered',
            audience: 'admin',
            payload: { userId: user.id, name: user.name, email: user.email },
          })
        },
      },
    },
    session: {
      create: {
        // Organisation active par défaut : la première dont l'utilisateur est membre,
        // en excluant les accompagnements expirés (#336 : ils ne donnent plus accès).
        // Plateforme : les adresses de ADMIN_EMAILS deviennent administrateurs, mais seulement une fois
        // l'e-mail VÉRIFIÉ (Google, ou lien de vérification). Sinon, n'importe qui pourrait s'inscrire
        // avec l'adresse d'un administrateur avant lui et prendre la main sur /admin.
        before: async (session) => {
          await promoteVerifiedAdmin(session.userId)
          const member = await prisma.member.findFirst({
            where: {
              userId: session.userId,
              OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            },
            orderBy: { createdAt: 'asc' },
            select: { organizationId: true },
          })
          return { data: { ...session, activeOrganizationId: member?.organizationId ?? null } }
        },
      },
    },
  },

  plugins: [
    // Captcha sur les endpoints sensibles. Sans clés configurées, l'endpoint
    // surveillé est volontairement inexistant : le plugin reste inerte et
    // n'exige aucun jeton (une liste vide retomberait sur les valeurs par défaut).
    captcha({
      provider: 'cloudflare-turnstile',
      secretKey: captchaSecret || 'captcha-desactive',
      endpoints: captchaConfigured
        ? ['/sign-in/email', '/sign-up/email', '/request-password-reset', '/email-otp/send-verification-otp']
        : ['/captcha-desactive'],
    }),
    // Connexion sans mot de passe (WebAuthn / FIDO2) : empreinte, visage, clé de sécurité.
    passkey({
      rpName: 'EFLEX',
      rpID: passkeyRpID,
      origin: authOrigin,
    }),
    // Connexion et inscription sans mot de passe : code à 6 chiffres reçu par e-mail. Toujours enregistré (un
    // plugin conditionnel ferait perdre l'inférence de types des autres), mais sans fournisseur d'e-mails l'envoi
    // est refusé avant qu'un code existe ; `/api/auth/config` ne propose alors pas cette méthode.
    emailOTP({
      otpLength: 6,
      expiresIn: LOGIN_CODE_TTL_SECONDS,
      allowedAttempts: 5,
      // Le code n'est jamais stocké en clair.
      storeOTP: 'hashed',
      async sendVerificationOTP({ email, otp, type }) {
        if (type !== 'sign-in') return
        if (!isEmailConfigured()) {
          throw new APIError('SERVICE_UNAVAILABLE', {
            message: "La connexion par code n'est pas disponible pour le moment.",
            code: 'EMAIL_CODE_UNAVAILABLE',
          })
        }
        const template = loginCodeEmail(otp, LOGIN_CODE_TTL_SECONDS / 60)
        await sendEmail({ to: email, subject: `${otp} est votre code de connexion EFLEX`, ...template })
      },
    }),
    // Mémorise la dernière méthode utilisée (cookie seul, rien en base) pour l'afficher sur la page de connexion.
    lastLoginMethod(),
    // Organisations : membres, rôles (owner / admin / member) et invitations.
    organization({
      organizationLimit: 10,
      // Rôles owner / admin / member / billing (ce dernier réservé à la facturation).
      ac: organizationAccess,
      roles: organizationRoles,
      // Une invitation ne peut être acceptée que par une adresse vérifiée (dès que l'envoi d'e-mails est actif).
      requireEmailVerificationOnInvitation: emailVerificationRequired,
      organizationHooks: {
        // Quotas de membres (#18) : on refuse avant l'écriture, avec un message
        // qui invite à passer au plan supérieur. À l'invitation on compte les
        // invitations en attente ; à l'acceptation, seulement les membres réels.
        beforeCreateInvitation: async ({ invitation }) => {
          const quota = await assertMemberQuota(invitation.organizationId, { includePendingInvitations: true })
          if ('error' in quota) throw memberLimitError(quota.error)
        },
        beforeAcceptInvitation: async ({ invitation }) => {
          const quota = await assertMemberQuota(invitation.organizationId)
          if ('error' in quota) throw memberLimitError(quota.error)
        },
        beforeAddMember: async ({ member }) => {
          const quota = await assertMemberQuota(member.organizationId)
          if ('error' in quota) throw memberLimitError(quota.error)
        },
        // Temps réel : les listes ouvertes (équipe, invitations) se mettent à jour sans rechargement.
        afterAddMember: async ({ member, organization }) =>
          publish({ type: 'member.added', organizationId: organization.id, payload: { memberId: member.id, userId: member.userId } }),
        afterRemoveMember: async ({ member, organization }) => {
          await publish({ type: 'member.removed', organizationId: organization.id, payload: { memberId: member.id, userId: member.userId } })
          // La personne retirée est prévenue directement : son interface change d'organisation.
          await publish({ type: 'membership.revoked', audience: 'user', userId: member.userId, payload: { organizationId: organization.id } })
          await notify({
            userIds: [member.userId],
            type: 'membership.removed',
            title: `Vous avez été retiré de ${organization.name}`,
            body: "Vous n'avez plus accès à ses projets. Vos autres organisations ne sont pas touchées.",
            href: '/dashboard',
            dedupeKey: `removed:${member.id}`,
          })
        },
        afterUpdateMemberRole: async ({ member, organization }) =>
          publish({ type: 'member.updated', organizationId: organization.id, payload: { memberId: member.id, role: member.role } }),
        afterCreateInvitation: async ({ invitation, inviter, organization }) => {
          await publish({ type: 'invitation.created', organizationId: organization.id, payload: { invitationId: invitation.id } })
          // La personne invitée a déjà un compte : elle est prévenue dans l'application.
          const invited = await prisma.user.findUnique({ where: { email: invitation.email.toLowerCase() }, select: { id: true } })
          if (invited) {
            await notify({
              userIds: [invited.id],
              type: 'invitation.received',
              title: `Invitation à rejoindre ${organization.name}`,
              body: `${inviter.name} vous invite à rejoindre cette organisation. Ouvrez l'invitation pour l'accepter ou la refuser.`,
              href: `/invitations/${invitation.id}`,
              dedupeKey: `invitation:${invitation.id}`,
            })
          }
        },
        afterCancelInvitation: async ({ invitation, organization }) =>
          publish({ type: 'invitation.updated', organizationId: organization.id, payload: { invitationId: invitation.id, status: 'canceled' } }),
        afterRejectInvitation: async ({ invitation, organization }) =>
          publish({ type: 'invitation.updated', organizationId: organization.id, payload: { invitationId: invitation.id, status: 'rejected' } }),
        afterAcceptInvitation: async ({ invitation, member, organization }) => {
          await publish({ type: 'invitation.updated', organizationId: organization.id, payload: { invitationId: invitation.id, status: 'accepted' } })
          await publish({ type: 'member.added', organizationId: organization.id, payload: { memberId: member.id, userId: member.userId } })
          // Les propriétaires et administrateurs savent qui vient d'arriver.
          const joined = await prisma.user.findUnique({ where: { id: member.userId }, select: { name: true } })
          const staff = (await memberIds(organization.id, ['owner', 'admin'])).filter((id) => id !== member.userId)
          await notify({
            userIds: staff,
            organizationId: organization.id,
            type: 'member.joined',
            title: `${joined?.name ?? 'Une personne'} a rejoint ${organization.name}`,
            href: '/dashboard/organization',
            dedupeKey: `joined:${member.id}`,
          })
        },
        // Supprimer l'organisation effacerait ses projets en base sans retirer leurs applications
        // chez Coolify : on exige de supprimer d'abord les projets (qui nettoient l'infrastructure).
        beforeDeleteOrganization: async ({ organization }) => {
          const projects = await prisma.project.count({ where: { organizationId: organization.id } })
          if (projects > 0) {
            throw new APIError('BAD_REQUEST', {
              message: `Supprimez d'abord les ${projects} projet(s) de l'organisation.`,
              code: 'ORGANIZATION_HAS_PROJECTS',
            })
          }
        },
      },
    }),
    // Administration de la plateforme (utilisateurs, suspension, usurpation).
    admin({
      adminRoles: ['super_admin', 'exploitation', 'support', 'finance', 'admin'],
      roles: {
        super_admin: adminAc,
        exploitation: adminAc,
        support: adminAc,
        finance: adminAc,
        admin: adminAc,
        user: userAc,
      },
    }),
    // Double authentification TOTP + codes de secours.
    // allowPasswordless : un compte OAuth-only (sans phrase secrète) peut activer la 2FA sans mot de passe ;
    // si un mot de passe existe, il reste exigé.
    twoFactor({ issuer: 'EFLEX', allowPasswordless: true }),
    // Doit rester en dernier : permet de poser les cookies depuis les Server Actions.
    nextCookies(),
  ],

  user: {
    // Changement d'adresse : Better Auth envoie un lien de vérification à la
    // nouvelle adresse (sendVerificationEmail est configuré ci-dessus).
    changeEmail: {
      enabled: true,
    },
    // Suppression de compte depuis /dashboard/settings, avec mot de passe.
    deleteUser: {
      enabled: true,
      // Même garde que pour la suppression d'organisation : des applications
      // déployées resteraient orphelines chez Coolify si le compte disparaissait.
      // « Déployé » = au moins une application (ProjectApp) provisionnée.
      async beforeDelete(user) {
        const deployed = await prisma.project.count({
          where: { userId: user.id, apps: { some: { coolifyAppId: { not: null } } } },
        })
        if (deployed > 0) {
          throw new APIError('BAD_REQUEST', {
            message: `Supprimez d'abord vos ${deployed} projet(s) déployé(s) avant de supprimer votre compte.`,
            code: 'ACCOUNT_HAS_DEPLOYED_PROJECTS',
          })
        }
      },
    },
  },
})
