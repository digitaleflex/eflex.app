import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Database } from 'lucide-react'
import { getSession } from '@/lib/session'
import { canManageProjects, resolveOrganization } from '@/lib/organizations'
import { prisma } from '@/lib/prisma'
import { LiveRefresh } from '@/components/live-refresh'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { DatabaseQuickCreate } from '@/components/databases/database-quick-create'
import { DatabaseExposureControl } from '@/components/databases/database-exposure-control'
import { listManagedDatabaseCatalog } from '@/lib/project-databases'
import { formatInteger } from '@/lib/table'

export const metadata = { title: 'Données' }
export const dynamic = 'force-dynamic'

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

function kindLabel(kind: string): string {
  return kind === 'postgresql' ? 'PostgreSQL' : kind === 'redis' ? 'Redis' : kind
}

/**
 * Données de l'organisation : bases managées et sauvegardes, par projet.
 * N'affiche que des champs déjà stockés (planification et preuves de
 * restauration) : aucun nouvel agrégat, et jamais de secret (ni URL interne,
 * ni identifiant Coolify).
 */
export default async function DataPage() {
  const session = await getSession()
  if (!session?.user) redirect('/login')
  const org = await resolveOrganization(session)
  if (!org) redirect('/dashboard/organization')

  const [databases, projects, catalog] = await Promise.all([
    prisma.projectDatabase.findMany({
      where: { project: { organizationId: org.organizationId } },
      orderBy: [{ project: { name: 'asc' } }, { kind: 'asc' }],
      select: {
        id: true,
        kind: true,
        name: true,
        status: true,
        backupId: true,
        backupScheduledAt: true,
        lastRestoreStatus: true,
        lastSuccessfulRestoreAt: true,
        publicExposed: true,
        publicHost: true,
        publicPort: true,
        project: { select: { id: true, name: true } },
      },
    }),
    prisma.project.findMany({
      where: { organizationId: org.organizationId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, databases: { select: { kind: true } } },
    }),
    listManagedDatabaseCatalog().catch(() => null),
  ])

  const scheduled = databases.filter((db) => db.backupId ?? db.backupScheduledAt).length
  const canManage = canManageProjects(org.role)
  const engines = (catalog?.engines ?? []).map((engine) => ({
    kind: engine.kind,
    label: engine.label,
    description: engine.description ?? null,
    envKey: engine.envKey ?? null,
    provisionSupported: engine.provisionSupported && engine.lifecycleSupported,
    reason: engine.reason ?? null,
  }))
  // Repli sans appel hébergement : les deux moteurs stables restent proposés,
  // l'API refusera proprement si l'instance ne les supporte pas.
  const fallbackEngines =
    engines.length > 0
      ? engines
      : [
          {
            kind: 'postgresql',
            label: 'PostgreSQL',
            description: 'Base relationnelle privée pour votre application.',
            envKey: 'DATABASE_URL',
            provisionSupported: true,
            reason: null,
          },
          {
            kind: 'redis',
            label: 'Redis',
            description: 'Cache et files de travail privés pour votre application.',
            envKey: 'REDIS_URL',
            provisionSupported: true,
            reason: null,
          },
        ]

  return (
    <div className="space-y-6">
      <LiveRefresh types={['project.created', 'project.deleted']} />

      <PageHeader
        title="Données"
        description="Bases managées de l’organisation et état de leurs sauvegardes. Les valeurs affichées reprennent la planification et les preuves déjà enregistrées."
      />

      <DatabaseQuickCreate
        projects={projects.map((project) => ({
          id: project.id,
          name: project.name,
          existingKinds: project.databases.map((db) => db.kind),
        }))}
        engines={fallbackEngines}
        canManage={canManage}
      />

      <p className="text-xs text-muted-foreground">
        {formatInteger(databases.length)} base{databases.length > 1 ? 's' : ''}
        {databases.length > 0 ? ` · ${formatInteger(scheduled)} sauvegarde${scheduled > 1 ? 's' : ''} planifiée${scheduled > 1 ? 's' : ''}` : ''}
      </p>

      {databases.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card">
          <EmptyState
            icon={Database}
            title="Aucune base managée"
            description="Utilisez la création en 1 clic ci-dessus — un conteneur dédié est proposé automatiquement si vous n’avez aucun projet — ou ouvrez les paramètres d’un projet, section « Bases de données ». Les sauvegardes PostgreSQL sont planifiées à la création."
          />
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {databases.map((db) => (
            <li key={db.id} className="p-4 transition-colors duration-200 ease-out-expo hover:bg-muted/50">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="truncate text-sm font-semibold">{db.name}</span>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                  {kindLabel(db.kind)}
                </span>
                {db.status ? (
                  <span className="shrink-0 text-xs text-muted-foreground">{db.status}</span>
                ) : null}
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 text-xs sm:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Projet</dt>
                  <dd className="mt-1 truncate">
                    <Link
                      href={`/dashboard/projects/${db.project.id}/settings#bases`}
                      className="font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {db.project.name}
                    </Link>
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Sauvegarde</dt>
                  <dd className="mt-1 text-foreground">
                    {db.kind === 'redis' ? (
                      'Non sauvegardée (cache éphémère)'
                    ) : db.backupId ?? db.backupScheduledAt ? (
                      <>
                        Planifiée
                        {db.backupScheduledAt ? (
                          <span className="block text-muted-foreground">
                            <time dateTime={db.backupScheduledAt.toISOString()} title={dateTime.format(db.backupScheduledAt)}>
                              depuis le {dateTime.format(db.backupScheduledAt)}
                            </time>
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-muted-foreground">Pas encore planifiée</span>
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Restauration vérifiée</dt>
                  <dd className="mt-1 text-foreground">
                    {db.lastSuccessfulRestoreAt ? (
                      <time dateTime={db.lastSuccessfulRestoreAt.toISOString()} title={dateTime.format(db.lastSuccessfulRestoreAt)}>
                        {dateTime.format(db.lastSuccessfulRestoreAt)}
                      </time>
                    ) : (
                      <span className="text-muted-foreground">Jamais vérifiée</span>
                    )}
                    {db.lastRestoreStatus && db.lastRestoreStatus !== 'finished' ? (
                      <span className="block text-muted-foreground">Dernière tentative : {db.lastRestoreStatus}</span>
                    ) : null}
                  </dd>
                </div>
              </dl>
              <DatabaseExposureControl
                projectId={db.project.id}
                databaseId={db.id}
                label={db.name}
                exposed={db.publicExposed}
                host={db.publicHost}
                port={db.publicPort}
                canManage={canManage}
              />
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-muted-foreground">
        Pour restaurer ou lancer une sauvegarde immédiate, ouvrez la base dans son projet (lien « Projet » de chaque ligne).
      </p>
    </div>
  )
}
