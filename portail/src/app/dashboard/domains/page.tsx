import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Globe } from 'lucide-react'
import { getSession } from '@/lib/session'
import { resolveOrganization } from '@/lib/organizations'
import { prisma } from '@/lib/prisma'
import { LiveRefresh } from '@/components/live-refresh'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { formatInteger } from '@/lib/table'

export const metadata = { title: 'Domaines' }
export const dynamic = 'force-dynamic'

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
const dateOnly = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })

/**
 * Domaines de l'organisation : état DNS (vérification CNAME/A déjà
 * enregistrée) et expiration du certificat (champs TLS déjà persistés).
 * Lecture seule, aucun nouvel agrégat, aucun secret.
 */
export default async function DomainsPage() {
  const session = await getSession()
  if (!session?.user) redirect('/login')
  const org = await resolveOrganization(session)
  if (!org) redirect('/dashboard/organization')

  const domains = await prisma.projectDomain.findMany({
    where: { project: { organizationId: org.organizationId } },
    orderBy: [{ hostname: 'asc' }],
    select: {
      id: true,
      hostname: true,
      verifiedAt: true,
      tlsValid: true,
      tlsValidAt: true,
      tlsExpiresAt: true,
      tlsCheckedAt: true,
      project: { select: { id: true, name: true } },
    },
  })

  const verified = domains.filter((d) => d.verifiedAt).length

  return (
    <div className="space-y-6">
      <LiveRefresh types={['project.created', 'project.deleted']} />

      <PageHeader
        title="Domaines"
        description="Domaines personnalisés de l’organisation : vérification DNS et état du certificat. Le détail et les actions restent sur la page du projet."
      />

      <p className="text-xs text-muted-foreground">
        {formatInteger(domains.length)} domaine{domains.length > 1 ? 's' : ''}
        {domains.length > 0 ? ` · ${formatInteger(verified)} vérifié${verified > 1 ? 's' : ''} (DNS)` : ''}
      </p>

      {domains.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card">
          <EmptyState
            icon={Globe}
            title="Aucun domaine personnalisé"
            description="Ajoutez un domaine depuis les paramètres d’un projet, section « Domaines » : le guide vérifie le DNS puis prépare le certificat."
          />
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {domains.map((domain) => (
            <li key={domain.id} className="p-4 transition-colors duration-200 ease-out-expo hover:bg-muted/50">
              <p className="truncate font-mono text-sm font-semibold tabular-nums">{domain.hostname}</p>
              <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 text-xs sm:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Projet</dt>
                  <dd className="mt-1 truncate">
                    <Link
                      href={`/dashboard/projects/${domain.project.id}/settings#domaines`}
                      className="font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {domain.project.name}
                    </Link>
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">DNS</dt>
                  <dd className="mt-1 text-foreground">
                    {domain.verifiedAt ? (
                      <time dateTime={domain.verifiedAt.toISOString()} title={dateTime.format(domain.verifiedAt)}>
                        Vérifié le {dateOnly.format(domain.verifiedAt)}
                      </time>
                    ) : (
                      <span className="text-muted-foreground">En attente de vérification</span>
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Certificat</dt>
                  <dd className="mt-1 text-foreground">
                    {domain.tlsExpiresAt ? (
                      <>
                        Expire le{' '}
                        <time dateTime={domain.tlsExpiresAt.toISOString()} title={dateTime.format(domain.tlsExpiresAt)}>
                          {dateOnly.format(domain.tlsExpiresAt)}
                        </time>
                        {domain.tlsCheckedAt ? (
                          <span className="block text-muted-foreground">
                            <time dateTime={domain.tlsCheckedAt.toISOString()} title={dateTime.format(domain.tlsCheckedAt)}>
                              Vérifié le {dateOnly.format(domain.tlsCheckedAt)}
                            </time>
                          </span>
                        ) : null}
                      </>
                    ) : domain.tlsValid ? (
                      'Valide (expiration non relevée)'
                    ) : (
                      <span className="text-muted-foreground">Non vérifié</span>
                    )}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
