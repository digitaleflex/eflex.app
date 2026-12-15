/**
 * Revue trimestrielle des accès (issue #354).
 *
 * Script en LECTURE SEULE sur la base du portail : il ne modifie aucune donnée.
 * Il produit un rapport Markdown listant les administrateurs et leurs rôles,
 * l'état de la 2FA, les dernières sessions connues, les installations GitHub,
 * les PAT existants et les comptes suspendus.
 *
 * Aucun secret n'est lu ni affiché : jamais la valeur d'un jeton, d'un mot de
 * passe ou d'un code de secours.
 *
 * Usage (depuis `portail/`) :
 *   DATABASE_URL=… pnpm exec tsx scripts/access-review.ts
 *   DATABASE_URL=… pnpm exec tsx scripts/access-review.ts --out /tmp/revue-acces.md
 */
import { writeFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'
import { ADMIN_ROLE_LABELS, normalizeAdminRole } from '../src/lib/admin-rbac'

const prisma = new PrismaClient()

const ADMIN_ROLE_VALUES = ['admin', 'super_admin', 'exploitation', 'support', 'finance'] as const
const STALE_DAYS = 90
const MS_DAY = 86_400_000

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
const dateOnly = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })

function cell(value: string | null | undefined): string {
  return (value ?? '—').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function when(value: Date | null | undefined): string {
  return value ? dateTime.format(value) : '—'
}

function daysSince(value: Date | null | undefined): number | null {
  return value ? Math.floor((Date.now() - value.getTime()) / MS_DAY) : null
}

function roleLabel(role: string | null): string {
  const normalized = normalizeAdminRole(role)
  return normalized ? `${ADMIN_ROLE_LABELS[normalized]} (\`${role}\`)` : `Compte standard${role ? ` (\`${role}\`)` : ''}`
}

function table(headers: string[], rows: string[][]): string[] {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ]
}

async function main() {
  const outIndex = process.argv.indexOf('--out')
  const outPath = outIndex >= 0 ? process.argv[outIndex + 1] : undefined
  if (outIndex >= 0 && !outPath) {
    throw new Error('Indiquez un chemin après --out.')
  }

  const admins = await prisma.user.findMany({
    where: { role: { in: [...ADMIN_ROLE_VALUES] } },
    orderBy: [{ banned: 'asc' }, { email: 'asc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      banned: true,
      emailVerified: true,
      twoFactorEnabled: true,
      createdAt: true,
      _count: { select: { passkeys: true, sessions: true } },
    },
  })

  const adminIds = admins.map((admin) => admin.id)
  const sessions = adminIds.length
    ? await prisma.session.groupBy({
        by: ['userId'],
        where: { userId: { in: adminIds } },
        _max: { createdAt: true, updatedAt: true },
      })
    : []
  const lastSession = new Map<string, Date | null>()
  for (const row of sessions) {
    lastSession.set(row.userId, row._max.createdAt ?? row._max.updatedAt ?? null)
  }

  const installations = await prisma.gitInstallation.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      installationId: true,
      accountLogin: true,
      createdAt: true,
      user: { select: { email: true, name: true } },
    },
  })

  const pats = await prisma.gitPat.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      login: true,
      scopes: true,
      createdAt: true,
      updatedAt: true,
      user: { select: { email: true } },
    },
  })

  const banned = await prisma.user.findMany({
    where: { banned: true },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, name: true, email: true, role: true, banReason: true, banExpires: true, updatedAt: true },
  })

  const activeAdmins = admins.filter((admin) => !admin.banned)
  const superAdmins = activeAdmins.filter((admin) => normalizeAdminRole(admin.role) === 'super_admin')
  const withoutTwoFactor = activeAdmins.filter((admin) => !admin.twoFactorEnabled)
  const stale = activeAdmins.filter((admin) => {
    const last = lastSession.get(admin.id)
    const age = daysSince(last)
    return age === null || age > STALE_DAYS
  })
  const bannedWithRole = admins.filter((admin) => admin.banned && normalizeAdminRole(admin.role))

  const lines: string[] = [
    '# Revue trimestrielle des accès administrateur',
    '',
    `- Généré le : ${dateTime.format(new Date())}`,
    `- Source : base du portail (\`DATABASE_URL\` non affichée). Script en lecture seule.`,
    `- Seuil d’inactivité : ${STALE_DAYS} jours.`,
    '',
    '## Synthèse',
    '',
    ...table(
      ['Indicateur', 'Valeur'],
      [
        ['Administrateurs (tous statuts)', String(admins.length)],
        ['dont actifs', String(activeAdmins.length)],
        ['dont super administrateurs actifs', String(superAdmins.length)],
        ['dont sans 2FA', String(withoutTwoFactor.length)],
        [`dont sans session connue depuis ${STALE_DAYS} j`, String(stale.length)],
        ['dont suspendus avec un rôle admin', String(bannedWithRole.length)],
        ['Installations GitHub', String(installations.length)],
        ['PAT GitHub', String(pats.length)],
        ['Comptes suspendus', String(banned.length)],
      ],
    ),
    '',
    '## Points d’attention',
    '',
  ]

  const attention: string[] = []
  if (superAdmins.length === 0) attention.push('- **Aucun super administrateur actif** : vérifier qu’un accès de secours existe.')
  for (const admin of withoutTwoFactor) {
    attention.push(`- **2FA manquante** : ${admin.email} (${roleLabel(admin.role)}).`)
  }
  for (const admin of stale) {
    const last = lastSession.get(admin.id)
    attention.push(
      `- **Session ancienne ou inconnue** : ${admin.email} (${last ? `dernière session le ${when(last)}` : 'aucune session connue'}).`,
    )
  }
  for (const admin of bannedWithRole) {
    attention.push(`- **Rôle admin conservé sur un compte suspendu** : ${admin.email} (${roleLabel(admin.role)}).`)
  }
  for (const pat of pats) {
    const age = daysSince(pat.updatedAt)
    if (age !== null && age > STALE_DAYS) {
      attention.push(`- **PAT GitHub ancien (> ${STALE_DAYS} j)** : ${pat.login} (${pat.user.email}).`)
    }
  }
  for (const admin of admins.filter((admin) => !admin.banned && !admin.emailVerified)) {
    attention.push(`- **E-mail non vérifié** : ${admin.email}.`)
  }
  if (attention.length === 0) attention.push('Aucun écart détecté par les contrôles automatiques.')
  lines.push(...attention, '')

  lines.push('## Administrateurs', '')
  lines.push(
    ...table(
      ['Nom', 'E-mail', 'Rôle', 'Statut', '2FA', 'E-mail vérifié', 'Dernière session', 'Passkeys', 'Compte créé'],
      admins.map((admin) => [
        cell(admin.name),
        cell(admin.email),
        cell(roleLabel(admin.role)),
        admin.banned ? 'Suspendu' : 'Actif',
        admin.twoFactorEnabled ? 'Activée' : 'Manquante',
        admin.emailVerified ? 'Oui' : 'Non',
        when(lastSession.get(admin.id)),
        String(admin._count.passkeys),
        dateOnly.format(admin.createdAt),
      ]),
    ),
  )
  lines.push('')

  lines.push('## Installations GitHub', '')
  if (installations.length === 0) {
    lines.push('Aucune installation GitHub enregistrée.', '')
  } else {
    lines.push(
      ...table(
        ['Compte GitHub', 'Installation', 'Utilisateur EFLEX', 'E-mail', 'Créée le'],
        installations.map((installation) => [
          cell(installation.accountLogin),
          cell(installation.installationId),
          cell(installation.user.name),
          cell(installation.user.email),
          when(installation.createdAt),
        ]),
      ),
    )
    lines.push('')
  }

  lines.push('## PAT GitHub', '')
  if (pats.length === 0) {
    lines.push('Aucun PAT GitHub enregistré.', '')
  } else {
    lines.push(
      ...table(
        ['Login GitHub', 'Portées', 'Utilisateur EFLEX', 'Créé le', 'Modifié le'],
        pats.map((pat) => [
          cell(pat.login),
          cell(pat.scopes),
          cell(pat.user.email),
          when(pat.createdAt),
          when(pat.updatedAt),
        ]),
      ),
    )
    lines.push('')
  }

  lines.push('## Comptes suspendus', '')
  if (banned.length === 0) {
    lines.push('Aucun compte suspendu.', '')
  } else {
    lines.push(
      ...table(
        ['E-mail', 'Rôle', 'Motif', 'Fin de suspension', 'Dernière modification'],
        banned.map((account) => [
          cell(account.email),
          cell(roleLabel(account.role)),
          cell(account.banReason),
          when(account.banExpires),
          when(account.updatedAt),
        ]),
      ),
    )
    lines.push('')
  }

  const report = `${lines.join('\n')}\n`
  if (outPath) {
    await writeFile(outPath, report, 'utf8')
    console.log(`Rapport écrit dans ${outPath}`)
  } else {
    console.log(report)
  }
}

main()
  .catch((error) => {
    console.error('Revue des accès échouée :', error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
