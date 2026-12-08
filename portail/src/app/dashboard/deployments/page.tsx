import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Rocket } from 'lucide-react'
import { getSession } from '@/lib/session'
import { resolveOrganization } from '@/lib/organizations'
import { prisma } from '@/lib/prisma'
import { LiveRefresh } from '@/components/live-refresh'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { LinkButton } from '@/components/link-button'
import { StatusPill } from '@/components/dashboard/status-pill'
import { FrameworkTile } from '@/components/dashboard/project-card'
import { relativeTime } from '@/lib/relative-time'
import { formatInteger } from '@/lib/table'

export const metadata = { title: 'Déploiements' }
export const dynamic = 'force-dynamic'

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

/**
 * Déploiements de l'organisation : état courant du dernier déploiement de
 * chaque projet. Le journal complet (tous les déploiements, filtres,
 * pagination) reste sur la page « Activité » ; le suivi de migration par
 * projet reste sur la page « Équipe ».
 */
export default async function DeploymentsPage() {
  const session = await getSession()
  if (!session?.user) redirect('/login')
  const org = await resolveOrganization(session)
  if (!org) redirect('/dashboard/organization')

  const projects = await prisma.project.findMany({
    where: { organizationId: org.organizationId },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      framework: true,
      deployments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { id: true, status: true, commitSha: true, commitMessage: true, createdAt: true },
      },
    },
  })

  const failing = projects.filter((p) => p.deployments[0] && p.deployments[0].status === 'failed').length
  const ordered = [...projects].sort((a, b) => {
    const rank = (status: string | undefined) => (status === 'failed' ? 0 : status === undefined ? 2 : 1)
    return rank(a.deployments[0]?.status) - rank(b.deployments[0]?.status)
  })

  return (
    <div className="space-y-6">
      <LiveRefresh types={['project.created', 'project.deleted', 'deployment.created', 'deployment.status']} />

      <PageHeader
        title="Déploiements"
        description={
          <>
            Dernier déploiement de chaque projet, les échecs d’abord. Pour l’historique complet, ouvrez l’activité ;
            pour la migration depuis un autre hébergeur, le{' '}
            <Link
              href="/dashboard/organization#suivi-migration"
              className="font-medium text-primary underline underline-offset-4 hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              suivi par projet est sur la page Équipe
            </Link>
            .
          </>
        }
        actions={
          <LinkButton href="/dashboard/activity">Toute l’activité</LinkButton>
        }
      />

      <p className="text-xs text-muted-foreground">
        {formatInteger(projects.length)} projet{projects.length > 1 ? 's' : ''}
        {projects.length > 0 ? ` · ${formatInteger(failing)} en échec` : ''}
      </p>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card">
          <EmptyState
            icon={Rocket}
            title="Aucun projet"
            description="Importez un premier dépôt pour voir ici l’état de ses déploiements."
            action={<LinkButton href="/dashboard/new">Nouveau projet</LinkButton>}
          />
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {ordered.map((project) => {
            const last = project.deployments[0]
            const commit = last && last.commitSha !== 'pending' ? last.commitSha.slice(0, 7) : null
            const message = last?.commitMessage?.split('\n')[0]?.trim() || null
            return (
              <li key={project.id} className="p-4 transition-colors duration-200 ease-out-expo hover:bg-muted/50">
                <div className="flex min-w-0 items-start gap-3">
                  <FrameworkTile framework={project.framework} name={project.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/dashboard/projects/${project.id}?tab=deployments`}
                      className="block truncate text-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {project.name}
                    </Link>
                    {last ? (
                      <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground" title={last.commitSha}>
                        {commit ?? 'Pas encore de commit'}
                        {message ? <span className="font-sans"> · {message}</span> : null}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-muted-foreground">Aucun déploiement pour l’instant</p>
                    )}
                  </div>
                  {last ? <StatusPill status={last.status} /> : null}
                </div>
                {last ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    <time dateTime={last.createdAt.toISOString()} title={dateTime.format(last.createdAt)}>
                      {relativeTime(last.createdAt)}
                    </time>
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
